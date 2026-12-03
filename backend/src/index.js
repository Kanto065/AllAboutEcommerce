require("dotenv").config();
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const db = require("./db");
const storage = require("./storage");
const { authenticate, isAdmin, requireUser, requireAdmin, requireSelf } = require("./auth");
const { generateSKU, generateProductGroupId, generateProductSlug } = require("./sku-generator");

const app = express();
app.set("trust proxy", 1);
if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(",") }));
app.use(express.json({ limit: "2mb" }));
app.use(authenticate);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 10 } });

const httpError = (status, message) => Object.assign(new Error(message), { status });
const EMAIL = "lower(doc->>'email') = lower($1)";
const now = () => new Date().toISOString();
const toQty = (v) => {
  const n = Math.trunc(Number(v));
  if (!(n > 0)) throw httpError(400, "Quantity must be a positive number");
  return n;
};
const withoutCost = ({ cost, ...rest }) => rest;
// Product cost (purchase price) is only shown to admins.
const forViewer = async (req, products) => ((await isAdmin(req)) ? products : products.map(withoutCost));
const productsByIds = (ids, c) => db.find("products", "id = ANY($1)", [ids.map(String)], "", c);

// ---------------------------------------------------------------- users

app.post("/users", requireSelf((req) => req.body?.email), async (req, res) => {
  const { role, ...user } = req.body || {};
  if (role && role !== "admin") user.role = role; // nobody can make themselves admin
  if (await db.findOne("users", EMAIL, [user.email])) return res.send({ status: true });
  res.send(await db.insert("users", user));
});

app.get("/users", requireAdmin, async (req, res) => {
  res.send(await db.find("users", "true", [], "ORDER BY created_at"));
});

app.get("/users/:email", requireSelf((req) => req.params.email), async (req, res) => {
  res.send(await db.findOne("users", EMAIL, [req.params.email]));
});

app.patch("/updateUserRole/:email", requireAdmin, async (req, res) => {
  res.send(await db.update("users", EMAIL, [req.params.email], { role: req.body?.status }));
});

app.patch("/users/:id", requireUser, async (req, res) => {
  const user = await db.findById("users", req.params.id);
  if (!user) throw httpError(404, "User not found");
  if (user.email?.toLowerCase() !== req.user.email && !(await isAdmin(req))) throw httpError(403, "Not allowed");
  const { name, phone, location, image } = req.body || {};
  res.send(await db.updateById("users", req.params.id, { name, phone, location, image }));
});

app.delete("/users/:id", requireAdmin, async (req, res) => {
  res.send(await db.removeById("users", req.params.id));
});

// ---------------------------------------------------------------- products

app.post("/products", requireAdmin, async (req, res) => {
  res.send(await db.insert("products", { ...req.body, createdAt: now() }));
});

// Products that are not in a group yet (admin product-group builder). Must stay above /products/:name.
app.get("/products/available-for-group", requireAdmin, async (req, res) => {
  const { mainCategory, category, search } = req.query;
  const where = ["NOT doc ? 'productGroupId'"];
  const params = [];
  if (mainCategory) where.push(`doc->>'mainCategory' = $${params.push(mainCategory)}`);
  if (category) where.push(`doc->>'category' = $${params.push(category)}`);
  if (search?.trim()) {
    const p = params.push(`%${search.trim()}%`);
    where.push(`(doc->>'name' ILIKE $${p} OR doc->>'description' ILIKE $${p})`);
  }
  const fields = ["name", "price", "cost", "quantity", "discount", "images", "mainCategory", "category", "subCategory"];
  const products = (await db.find("products", where.join(" AND "), params, "ORDER BY created_at LIMIT 50")).map(
    (p) => Object.fromEntries([["_id", p._id], ...fields.map((f) => [f, p[f]])])
  );
  res.json({ success: true, products, count: products.length });
});

// One product per variant group: its main product, or its first variant if none is marked main,
// so a group never disappears from the shop.
const ONE_PER_GROUP = `id IN (
  SELECT DISTINCT ON (COALESCE(doc->>'productGroupId', id)) id FROM products
   ORDER BY COALESCE(doc->>'productGroupId', id), COALESCE(doc->>'isMainProduct' = 'true', false) DESC,
            NULLIF(doc->>'displayOrder', '')::int NULLS LAST, created_at, id)`;

app.get("/products", async (req, res) => {
  const page = parseInt(req.query.page);
  const limit = parseInt(req.query.limit);
  const where = req.query.mainOnly === "true" ? ONE_PER_GROUP : "true";
  let tail = "ORDER BY created_at, id";
  const params = [];
  if (page > 0 && limit > 0) tail += ` LIMIT $1 OFFSET $2`, params.push(limit, (page - 1) * limit);
  const products = await db.find("products", where, params, tail);
  if (req.query.mainOnly === "true") {
    const { rows } = await db.pool.query("SELECT doc->>'productGroupId' g, count(*)::int n FROM products WHERE doc ? 'productGroupId' GROUP BY 1");
    const sizes = new Map(rows.map((r) => [r.g, r.n]));
    products.forEach((p) => (p.variantCount = sizes.get(p.productGroupId) || 1));
  }
  res.send(await forViewer(req, products));
});

app.get("/products/:name", async (req, res) => {
  const product = await db.findOne("products", "doc->>'name' = $1", [req.params.name]);
  res.send(product && (await forViewer(req, [product]))[0]);
});

app.get("/products/:id/with-variants", async (req, res) => {
  const product = await db.findById("products", req.params.id);
  if (!product) return res.status(404).json({ success: false, message: "Product not found" });
  if (!product.productGroupId) {
    const [p] = await forViewer(req, [product]);
    return res.json({ success: true, product: p, variants: [p], hasVariants: false, variantCount: 1 });
  }
  const variants = await forViewer(
    req,
    await db.find("products", "doc->>'productGroupId' = $1", [product.productGroupId], "ORDER BY created_at")
  );
  res.json({
    success: true,
    product: variants.find((v) => v.isMainProduct) || variants[0],
    variants,
    hasVariants: true,
    variantCount: variants.length,
  });
});

app.get("/search/:text", async (req, res) => {
  const products = await db.find(
    "products",
    "doc->>'name' ILIKE $1 OR doc->>'category' ILIKE $1 OR doc->>'details' ILIKE $1 OR doc->>'origin' ILIKE $1",
    [`%${req.params.text}%`],
    "ORDER BY created_at LIMIT 50"
  );
  res.send(products.map(({ _id, name, images }) => ({ _id, name, images })));
});

app.patch("/updateProduct/:id", requireAdmin, async (req, res) => {
  const { name, price, quantity, category, description, details, variants, images, discount } = req.body || {};
  res.send(
    await db.updateById("products", req.params.id, {
      name, price, quantity, category, description, details, variants, images, discount, updatedAt: now(),
    })
  );
});

app.delete("/deleteProduct/:id", requireAdmin, async (req, res) => {
  res.send(await db.removeById("products", req.params.id));
});

// ---------------------------------------------------------------- product groups (variants)

app.post("/products/group", requireAdmin, async (req, res) => {
  const { sharedInfo, variants } = req.body || {};
  if (!sharedInfo || !variants?.length) {
    return res.status(400).json({ success: false, message: "Shared info and at least one variant are required" });
  }
  const productGroupId = generateProductGroupId();
  const timestamp = Date.now();
  const existingIds = variants.filter((v) => v.existingProductId).map((v) => String(v.existingProductId));

  const result = await db.transaction(async (c) => {
    const existing = existingIds.length ? await productsByIds(existingIds, c) : [];
    const docs = variants.map((variant, index) => {
      const old = existing.find((p) => p._id === String(variant.existingProductId));
      return {
        productGroupId,
        productGroupName: sharedInfo.productGroupName,
        groupImages: sharedInfo.groupImages || [],
        displayOrder: index,
        isMainProduct: index === 0,
        sku: generateSKU(sharedInfo.mainCategory, timestamp, index + 1),
        slug: generateProductSlug(variant.name),
        name: variant.name,
        mainCategory: sharedInfo.mainCategory,
        category: sharedInfo.category,
        subCategory: sharedInfo.subCategory || "",
        description: sharedInfo.description,
        details: sharedInfo.details || "",
        price: parseInt(variant.price),
        cost: parseInt(variant.cost),
        quantity: parseInt(variant.quantity),
        discount: parseFloat(variant.discount || 0),
        variantAttributes: variant.variantAttributes || {},
        status: "active",
        images: old ? old.images || [] : variant.images || [],
        createdAt: old?.createdAt || now(),
        updatedAt: now(),
      };
    });
    const inserted = await db.insertMany("products", docs, c);
    // Standalone products that were merged into the group are replaced by their new group copy.
    if (existingIds.length) await db.remove("products", "id = ANY($1)", [existingIds], c);
    return inserted;
  });

  res.status(201).json({
    success: true,
    productGroupId,
    insertedCount: result.insertedCount,
    deletedCount: existingIds.length,
    insertedIds: result.insertedIds,
    message: "Product group created successfully",
  });
});

app.get("/products/group/:groupId", async (req, res) => {
  const products = await forViewer(
    req,
    await db.find("products", "doc->>'productGroupId' = $1", [req.params.groupId], "ORDER BY created_at")
  );
  if (!products.length) return res.status(404).json({ success: false, message: "Product group not found" });
  const totalQuantity = products.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);
  const prices = products.map((p) => Number(p.price));
  res.json({
    success: true,
    productGroupId: req.params.groupId,
    mainProduct: products.find((p) => p.isMainProduct) || products[0],
    variants: products,
    totalQuantity,
    priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
    variantCount: products.length,
    lowStockAlert: totalQuantity < 10,
  });
});

app.put("/products/group/:groupId", requireAdmin, async (req, res) => {
  const { sharedInfo } = req.body || {};
  if (!sharedInfo) return res.status(400).json({ success: false, message: "Shared info is required" });
  const result = await db.update("products", "doc->>'productGroupId' = $1", [req.params.groupId], {
    productGroupName: sharedInfo.productGroupName,
    groupImages: sharedInfo.groupImages || [],
    mainCategory: sharedInfo.mainCategory,
    category: sharedInfo.category,
    subCategory: sharedInfo.subCategory || "",
    description: sharedInfo.description,
    details: sharedInfo.details || "",
    updatedAt: now(),
  });
  res.json({ success: true, modifiedCount: result.modifiedCount, message: "Product group updated successfully" });
});

app.patch("/products/variant/:id", requireAdmin, async (req, res) => {
  const d = req.body || {};
  const patch = { updatedAt: now() };
  if (d.name) Object.assign(patch, { name: d.name, slug: generateProductSlug(d.name) });
  if (d.price !== undefined) patch.price = parseInt(d.price);
  if (d.cost !== undefined) patch.cost = parseInt(d.cost);
  if (d.quantity !== undefined) patch.quantity = parseInt(d.quantity);
  if (d.discount !== undefined) patch.discount = parseFloat(d.discount);
  if (d.images) patch.images = d.images;
  if (d.existingImages) patch.images = d.existingImages; // edit mode sends the kept images here
  if (d.variantAttributes) patch.variantAttributes = d.variantAttributes;
  if (d.status) patch.status = d.status;
  if (d.productGroupId) patch.productGroupId = d.productGroupId;
  if (d.isMainProduct !== undefined) patch.isMainProduct = d.isMainProduct;
  const result = await db.updateById("products", req.params.id, patch);
  res.json({ success: true, modifiedCount: result.modifiedCount, message: "Product variant updated successfully" });
});

app.post("/products/variant", requireAdmin, async (req, res) => {
  const v = req.body || {};
  if (!v.productGroupId) return res.status(400).json({ success: false, message: "Product Group ID is required" });
  const result = await db.insert("products", {
    ...v,
    sku: v.sku || generateSKU(v.mainCategory || v.category || "PRODUCT", Date.now(), 1),
    isMainProduct: false,
    createdAt: now(),
    updatedAt: now(),
  });
  res.status(201).json({ success: true, variantId: result.insertedId, message: "New variant created successfully" });
});

app.delete("/products/group/:groupId", requireAdmin, async (req, res) => {
  const result = await db.remove("products", "doc->>'productGroupId' = $1", [req.params.groupId]);
  res.json({ success: true, deletedCount: result.deletedCount, message: "Product group deleted successfully" });
});

app.delete("/products/variant/:id", requireAdmin, async (req, res) => {
  const result = await db.transaction(async (c) => {
    const product = await db.findById("products", req.params.id, c);
    if (!product) throw httpError(404, "Product not found");
    if (product.isMainProduct && product.productGroupId) {
      // hand "main" over to another variant of the same group
      await c.query(
        `UPDATE products SET doc = doc || '{"isMainProduct": true}'
          WHERE id = (SELECT id FROM products WHERE doc->>'productGroupId' = $1 AND id <> $2 ORDER BY created_at LIMIT 1)`,
        [product.productGroupId, product._id]
      );
    }
    return db.removeById("products", product._id, c);
  });
  res.json({ success: true, deletedCount: result.deletedCount, message: "Product variant deleted successfully" });
});

app.post("/products/variant/:id/convert-to-standalone", requireAdmin, async (req, res) => {
  const { rowCount } = await db.pool.query(
    `UPDATE products SET doc = (doc - 'productGroupId') || $2::jsonb WHERE id = $1`,
    [req.params.id, JSON.stringify({ isMainProduct: true, updatedAt: now() })]
  );
  if (!rowCount) return res.status(404).json({ success: false, message: "Variant not found" });
  res.json({ success: true, modifiedCount: rowCount, message: "Variant converted to standalone product successfully" });
});

app.post("/products/variant/:id/make-main", requireAdmin, async (req, res) => {
  const result = await db.transaction(async (c) => {
    const variant = await db.findById("products", req.params.id, c);
    if (!variant) throw httpError(404, "Variant not found");
    if (!variant.productGroupId) throw httpError(400, "Product is not part of a group");
    await db.update("products", "doc->>'productGroupId' = $1", [variant.productGroupId], { isMainProduct: false, updatedAt: now() }, c);
    return db.updateById("products", variant._id, { isMainProduct: true, updatedAt: now() }, c);
  });
  res.json({ success: true, modifiedCount: result.modifiedCount, message: "Main product changed successfully" });
});

app.post("/products/variant/:id/images", requireAdmin, upload.array("images", 10), async (req, res) => {
  if (!req.files?.length) return res.status(400).json({ success: false, message: "No images provided" });
  const variant = await db.findById("products", req.params.id);
  if (!variant) return res.status(404).json({ success: false, message: "Variant not found" });
  const newImages = [];
  for (const file of req.files) newImages.push((await storage.saveImage(file)).url);
  const images = [...(variant.images || []), ...newImages];
  const result = await db.updateById("products", variant._id, { images, updatedAt: now() });
  res.json({
    success: true, modifiedCount: result.modifiedCount, newImages, totalImages: images.length,
    message: "Images uploaded successfully",
  });
});

// ---------------------------------------------------------------- home page sections

app.post("/topsells", requireAdmin, async (req, res) => {
  res.send(await db.insert("topsells", req.body));
});

app.get("/topsells/:typ", async (req, res) => {
  const tops = await db.find("topsells", "doc->>'typ' = $1", [req.params.typ], "ORDER BY created_at");
  const products = await db.find("products", "doc->>'name' = ANY($1)", [tops.map((t) => t.name)], "ORDER BY created_at");
  const result = tops
    .map((t) => {
      const product = products.find((p) => p.name === t.name);
      return product && { ...product, topId: t._id };
    })
    .filter(Boolean);
  res.send(await forViewer(req, result));
});

app.delete("/topsells/:id", requireAdmin, async (req, res) => {
  res.send(await db.removeById("topsells", req.params.id));
});

app.post("/banners", requireAdmin, async (req, res) => res.send(await db.insert("banners", req.body)));
app.get("/banners", async (req, res) => res.send(await db.find("banners", "true", [], "ORDER BY created_at")));
app.patch("/banners/:id", requireAdmin, async (req, res) =>
  res.send(await db.updateById("banners", req.params.id, { image: req.body?.image }))
);
app.delete("/banners/:id", requireAdmin, async (req, res) => res.send(await db.removeById("banners", req.params.id)));

app.get("/offertag", async (req, res) => res.send(await db.find("offertag", "true", [], "ORDER BY created_at")));
app.patch("/offertag/:id", requireAdmin, async (req, res) =>
  res.send(await db.updateById("offertag", req.params.id, { offer: req.body?.updateOffer }))
);

// ---------------------------------------------------------------- categories (3 levels, same CRUD)

for (const [table, fields] of [
  ["maincategories", ["name", "image"]],
  ["categories", ["name", "image", "mainCategory"]],
  ["subcategories", ["name", "image", "category"]],
]) {
  app.get(`/${table}`, async (req, res) => res.send(await db.find(table, "true", [], "ORDER BY created_at")));
  app.post(`/${table}`, requireAdmin, async (req, res) => res.send(await db.insert(table, req.body)));
  app.patch(`/${table}/:id`, requireAdmin, async (req, res) =>
    res.send(await db.updateById(table, req.params.id, Object.fromEntries(fields.map((f) => [f, req.body?.[f]]))))
  );
  app.delete(`/${table}/:id`, requireAdmin, async (req, res) => res.send(await db.removeById(table, req.params.id)));
}

// ---------------------------------------------------------------- cart & wishlist

const CART_ITEM = `${EMAIL} AND doc->>'productId' = $2 AND doc->>'variantName' IS NOT DISTINCT FROM $3`;

app.get("/cart", requireSelf((req) => req.query.email), async (req, res) => {
  const items = await db.find("cart", EMAIL, [req.query.email], "ORDER BY created_at");
  const products = await productsByIds(items.map((i) => i.productId));
  // One row per cart line, so a product with two variants in the cart shows up twice.
  const lines = items
    .map((item) => {
      const product = products.find((p) => p._id === String(item.productId));
      if (!product) return null;
      const variant = item.variantName && product.variants?.[item.variantName];
      return {
        ...withoutCost(product),
        variant: variant ? { ...variant, name: item.variantName } : null,
        orderedQuantity: item.quantity || 0,
        code: item.code,
      };
    })
    .filter(Boolean);
  res.send(lines);
});

app.post("/cart", requireSelf((req) => req.body?.email), async (req, res) => {
  const { email, productId, variant } = req.body;
  const quantity = toQty(req.body.quantity);
  const product = await db.findById("products", productId);
  if (!product) return res.status(404).send({ error: "Product not found" });
  const params = [email, String(productId), variant?.name ?? null];
  const existing = await db.findOne("cart", CART_ITEM, params);
  const total = (existing?.quantity || 0) + quantity;
  if (total > Number(product.quantity)) {
    return res.status(400).send({ error: `Maximum quantity already added! Only ${product.quantity} available in stock.` });
  }
  if (existing) {
    await db.updateById("cart", existing._id, { quantity: total });
    return res.status(200).send({ status: true, message: "Product quantity updated" });
  }
  res.status(201).send(
    await db.insert("cart", { email: email.toLowerCase(), productId: String(productId), variantName: variant?.name, quantity })
  );
});

app.patch("/cart", requireSelf((req) => req.body?.email), async (req, res) => {
  const { email, productId, variant } = req.body;
  res.send(await db.update("cart", CART_ITEM, [email, String(productId), variant?.name ?? null], { quantity: toQty(req.body.quantity) }));
});

app.delete("/cart", requireSelf((req) => req.query.email), async (req, res) => {
  const { email, productId, variant } = req.query;
  const result = await db.remove("cart", CART_ITEM, [email, String(productId), variant ?? null]);
  if (!result.deletedCount) return res.status(404).send({ error: "Cart item not found" });
  res.send(result);
});

app.post("/wishlist", requireSelf((req) => req.body?.email), async (req, res) => {
  const { email, productId } = req.body;
  if (await db.findOne("wish", `${EMAIL} AND doc->>'productId' = $2`, [email, String(productId)])) {
    return res.send({ status: true });
  }
  res.send(await db.insert("wish", { ...req.body, email: email.toLowerCase(), productId: String(productId) }));
});

app.get("/wishlist", requireSelf((req) => req.query.email), async (req, res) => {
  const wishes = await db.find("wish", EMAIL, [req.query.email]);
  res.send((await productsByIds(wishes.map((w) => w.productId))).map(withoutCost));
});

app.delete("/wishlist", requireSelf((req) => req.query.email), async (req, res) => {
  res.send(await db.remove("wish", `${EMAIL} AND doc->>'productId' = $2`, [req.query.email, String(req.query.productId)]));
});

// ---------------------------------------------------------------- orders

const NEWEST = "ORDER BY doc->>'createdAt' DESC";

app.get("/soldItems/:email", requireSelf((req) => req.params.email), async (req, res) => {
  res.send(
    (await isAdmin(req))
      ? await db.find("orders", "doc->>'status' NOT IN ('pending', 'confirmed')", [], NEWEST)
      : await db.find("orders", `${EMAIL} AND doc->>'status' = 'delivered'`, [req.params.email], NEWEST)
  );
});

app.get("/orders/:email", requireSelf((req) => req.params.email), async (req, res) => {
  res.send(
    (await isAdmin(req))
      ? await db.find("orders", "doc->>'status' NOT IN ('on the way', 'delivered')", [], NEWEST)
      : await db.find("orders", EMAIL, [req.params.email], NEWEST)
  );
});

app.patch("/updateorder/:id", requireUser, async (req, res) => {
  if (!(await isAdmin(req))) {
    const order = await db.findById("orders", req.params.id);
    const received = order?.email?.toLowerCase() === req.user.email && order.status === "on the way" && req.body?.status === "delivered";
    if (!received) throw httpError(403, "Not allowed");
  }
  res.send(await db.updateById("orders", req.params.id, { status: req.body?.status }));
});

app.delete("/deleteorder/:id", requireAdmin, async (req, res) => {
  const result = await db.transaction(async (c) => {
    const order = await db.findById("orders", req.params.id, c);
    if (!order) throw httpError(404, "Order not found");
    const items = await db.find("parsesproducts", "doc->>'orderId' = $1", [order.orderId], "", c);
    for (const item of items) await db.adjustStock(item.productId, Number(item.orderedQuantity) || 0, c); // put stock back
    await db.remove("parsesproducts", "doc->>'orderId' = $1", [order.orderId], c);
    return db.removeById("orders", order._id, c);
  });
  res.send(result);
});

app.get("/purchasedItems/:orderId", requireUser, async (req, res) => {
  const order = await db.findOne("orders", "doc->>'orderId' = $1", [req.params.orderId]);
  if (!order) return res.send([]);
  if (order.email?.toLowerCase() !== req.user.email && !(await isAdmin(req))) throw httpError(403, "Not allowed");
  res.send(await db.find("parsesproducts", "doc->>'orderId' = $1", [req.params.orderId], "ORDER BY created_at"));
});

// Creates the order, its line items and the stock decrements in one transaction: either all of it happens or none.
async function placeOrder(c, email, { name, phone, address, deliveryFee }, lines) {
  const orderId = db.newId().slice(0, 10);
  const products = await productsByIds(lines.map((l) => l.productId), c);
  const items = [];
  for (const line of lines) {
    const product = products.find((p) => p._id === String(line.productId));
    if (!product) throw httpError(404, "A product in this order no longer exists");
    const qty = toQty(line.orderedQuantity);
    if (!(await db.adjustStock(product._id, -qty, c))) throw httpError(400, `"${product.name}" does not have enough stock`);
    items.push({
      orderedQuantity: qty,
      productId: product._id,
      code: line.code,
      name: product.name,
      discount: product.discount,
      price: product.price,
      images: product.images,
      orderId,
      variantName: line.variantName,
    });
  }
  const at = new Date();
  const dhaka = { timeZone: "Asia/Dhaka" };
  const orderResult = await db.insert(
    "orders",
    {
      email: email.toLowerCase(),
      orderId,
      deliveryFee,
      phone,
      name,
      address,
      status: "pending",
      createdAt: at.toISOString(),
      orderDate: at.toLocaleDateString("en-GB", { ...dhaka, day: "numeric", month: "long", year: "numeric" }),
      orderTime: at.toLocaleTimeString("en-US", { ...dhaka, hour12: true, hour: "numeric", minute: "numeric" }),
      orderDay: at.toLocaleDateString("en-US", { ...dhaka, weekday: "long" }),
    },
    c
  );
  const parsedProductsResult = await db.insertMany("parsesproducts", items, c);
  return { message: "Order placed successfully!", orderId, orderResult, parsedProductsResult };
}

app.post("/cashOnDelivery/:email", requireSelf((req) => req.params.email), async (req, res) => {
  const email = req.params.email;
  const result = await db.transaction(async (c) => {
    const cart = await db.find("cart", EMAIL, [email], "ORDER BY created_at", c);
    if (!cart.length) throw httpError(404, "No items found in the cart for this user.");
    const lines = cart.map((i) => ({ productId: i.productId, orderedQuantity: i.quantity, code: i.code, variantName: i.variantName }));
    const placed = await placeOrder(c, email, req.body || {}, lines);
    placed.deleteResult = await db.remove("cart", EMAIL, [email], c);
    return placed;
  });
  res.json(result);
});

app.post("/singleOrder/:email", requireSelf((req) => req.params.email), async (req, res) => {
  const { productId, orderedQuantity, code, items } = req.body || {};
  const lines = Array.isArray(items) && items.length ? items : productId ? [{ productId, orderedQuantity, code }] : [];
  if (!lines.length) return res.status(400).json({ message: "No items provided for order" });
  res.json(await db.transaction((c) => placeOrder(c, req.params.email, req.body, lines)));
});

// ---------------------------------------------------------------- reviews

app.get("/reviews/:productId", async (req, res) => {
  res.send(await db.find("reviews", "doc->>'productId' = $1", [req.params.productId], "ORDER BY created_at DESC"));
});

app.post("/reviews/:id", requireUser, async (req, res) => {
  const { rating, comment, image } = req.body || {};
  res.send(
    await db.insert("reviews", {
      productId: req.params.id, rating: parseInt(rating), comment, image, email: req.user.email, timestamp: now(),
    })
  );
});

async function requireReviewOwner(req, res, next) {
  const review = await db.findById("reviews", req.params.id);
  if (!review) return res.status(404).send({ error: "Review not found" });
  if (review.email === req.user.email || (await isAdmin(req))) return next();
  res.status(403).send({ error: "Not allowed" });
}

app.patch("/reviews/:id", requireUser, requireReviewOwner, async (req, res) => {
  const { rating, comment, image } = req.body || {};
  res.send(await db.updateById("reviews", req.params.id, { rating: parseInt(rating), comment, image, timestamp: now() }));
});

app.delete("/reviews/:id", requireUser, requireReviewOwner, async (req, res) => {
  res.send(await db.removeById("reviews", req.params.id));
});

// ---------------------------------------------------------------- images

app.post("/upload", requireUser, upload.single("file"), async (req, res) => {
  if (!req.file) throw httpError(400, "No file uploaded");
  const saved = await storage.saveImage(req.file);
  res.json({ file: { filename: saved.filename }, url: saved.url });
});

app.get("/uploads/:name", (req, res) => storage.streamImage(req.params.name, res));

app.get("/", (req, res) => res.send("All About Craft BD is open..."));

// Express 5 forwards rejected async handlers here.
app.use((err, req, res, next) => {
  const status = err.status || (err instanceof multer.MulterError ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Internal Server Error" : err.message, message: status >= 500 ? "Something went wrong" : err.message });
});

(async () => {
  await db.init();
  await storage.init();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`All About Craft BD API on port ${port}`));
})();
