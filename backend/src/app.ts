import cors from "cors";
import express, { type ErrorRequestHandler, type Request, type RequestHandler } from "express";
import multer from "multer";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { courierRoutes, forShopper, unresolved } from "./courier";
import { httpError, parse } from "./http";
import * as db from "./db";
import * as storage from "./storage";
import { authenticate, isAdmin, requireUser, requireAdmin, requireSelf, type Verify } from "./auth";
import { orderTotals } from "./money";
import { orderAmount, PERIODS, shopStats, type Period } from "./stats";
import * as schema from "./schemas";
import { generateSKU, generateProductGroupId, generateSlug } from "./sku";
import type { CartRow, Order, OrderStatus, Product } from "./types";

const EMAIL = "lower(doc->>'email') = lower($1)";
const now = () => new Date().toISOString();
const withoutCost = ({ cost, ...rest }: Product) => rest;
// Product cost (purchase price) is only shown to admins.
const forViewer = async (req: Request<any, any, any, any>, products: Product[]) => ((await isAdmin(req)) ? products : products.map(withoutCost));
const IN_ORDER = "ORDER BY created_at, NULLIF(doc->>'displayOrder', '')::int, id";
const productsByIds = (ids: unknown[], c?: PoolClient) => db.find("products", "id = ANY($1)", [ids.map(String)], "", c);

export function createApp(verify: Verify) {
const app = express();
app.set("trust proxy", 1);
if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(",") }));
app.use(express.json({ limit: "2mb" }));
app.use(authenticate(verify));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 10 } });

// ---------------------------------------------------------------- users

app.post("/users", requireSelf((req) => req.body?.email), async (req, res) => {
  const user = { ...parse(schema.userCreate, req.body), role: "user" }; // nobody can choose their own role
  if (await db.findOne("users", EMAIL, [user.email])) return void res.send({ status: true });
  res.send(await db.insert("users", user));
});

app.get("/users", requireAdmin, async (req, res) => {
  res.send(await db.find("users", "true", [], "ORDER BY created_at"));
});

app.get("/users/:email", requireSelf((req) => req.params.email), async (req, res) => {
  res.send(await db.findOne("users", EMAIL, [req.params.email]));
});

app.patch("/updateUserRole/:email", requireAdmin, async (req, res) => {
  const { status } = parse(schema.roleUpdate, req.body);
  if (String(req.params.email).toLowerCase() === req.user!.email) throw httpError(400, "You cannot change your own role");
  res.send(await db.update("users", EMAIL, [req.params.email], { role: status }));
});

app.patch("/users/:id", requireUser, async (req, res) => {
  const user = await db.findById("users", req.params.id);
  if (!user) throw httpError(404, "User not found");
  if (user.email?.toLowerCase() !== req.user!.email && !(await isAdmin(req))) throw httpError(403, "Not allowed");
  res.send(await db.updateById("users", req.params.id, parse(schema.userUpdate, req.body)));
});

app.delete("/users/:id", requireAdmin, async (req, res) => {
  res.send(await db.removeById("users", req.params.id));
});

// ---------------------------------------------------------------- products

app.post("/products", requireAdmin, async (req, res) => {
  res.send(await db.insert("products", { ...parse(schema.productCreate, req.body), createdAt: now() }));
});

// Products that are not in a group yet (admin product-group builder). Must stay above /products/:name.
app.get("/products/available-for-group", requireAdmin, async (req, res) => {
  const { mainCategory, category, search } = req.query;
  const where = ["NOT doc ? 'productGroupId'"];
  const params: unknown[] = [];
  if (mainCategory) where.push(`doc->>'mainCategory' = $${params.push(mainCategory)}`);
  if (category) where.push(`doc->>'category' = $${params.push(category)}`);
  if (typeof search === "string" && search.trim()) {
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
  const page = Number(req.query.page);
  const limit = Number(req.query.limit);
  const where = req.query.mainOnly === "true" ? ONE_PER_GROUP : "true";
  let tail = "ORDER BY created_at, id";
  const params: unknown[] = [];
  if (Number.isInteger(page) && Number.isInteger(limit) && page > 0 && limit > 0) tail += ` LIMIT $1 OFFSET $2`, params.push(limit, (page - 1) * limit);
  const products = await db.find("products", where, params, tail);
  if (req.query.mainOnly === "true") {
    const { rows } = await db.pool.query("SELECT doc->>'productGroupId' g, count(*)::int n FROM products WHERE doc ? 'productGroupId' GROUP BY 1");
    const sizes = new Map(rows.map((r) => [r.g, r.n]));
    products.forEach((p) => (p.variantCount = sizes.get(p.productGroupId) || 1));
  }
  res.send(await forViewer(req, products));
});

app.get("/products/:name", async (req, res) => {
  // by id; older links and shared posts use the name
  const product = (await db.findById("products", req.params.name)) || (await db.findOne("products", "doc->>'name' = $1", [req.params.name]));
  res.send(product ? (await forViewer(req, [product]))[0] : product);
});

app.get("/products/:id/with-variants", async (req, res) => {
  const product = await db.findById("products", req.params.id);
  if (!product) return void res.status(404).json({ success: false, message: "Product not found" });
  if (!product.productGroupId) {
    const [p] = await forViewer(req, [product]);
    return void res.json({ success: true, product: p, variants: [p], hasVariants: false, variantCount: 1 });
  }
  const variants = await forViewer(
    req,
    await db.find("products", "doc->>'productGroupId' = $1", [product.productGroupId], IN_ORDER)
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
  const { stockSeen, ...change } = parse(schema.productUpdate, req.body);
  res.send(await db.transaction(async (c) => {
    // a stock number typed over an old screen must not undo a sale made since
    if (stockSeen !== undefined && change.quantity !== undefined) {
      const product = await db.findById("products", req.params.id, c, "FOR UPDATE");
      if (product && (Number(product.quantity) || 0) !== stockSeen) throw httpError(409, `Stock changed while you were editing (now ${Number(product.quantity) || 0}). Nothing was saved.`);
    }
    return db.updateById("products", req.params.id, { ...change, updatedAt: now() }, c);
  }));
});

app.delete("/deleteProduct/:id", requireAdmin, async (req, res) => {
  res.send(await db.removeById("products", req.params.id));
});

// ---------------------------------------------------------------- product groups (variants)

const sameName = (name: string) => name.trim().toLowerCase();

/** Creates or updates a product with options. Runs inside one transaction: any refusal changes nothing. */
async function saveGroup(c: PoolClient, { groupId, shared, options, remove }: z.output<typeof schema.groupSave>) {
  // ponytail: one lock for all product saves, so two saves cannot both add the same name; fine for one shop's managers
  await c.query("SELECT pg_advisory_xact_lock(hashtext('product-groups'))");
  const ids = [...options.map((o) => o.id ?? o.moveIn), ...remove.map((r) => r.id)].filter((v) => v !== undefined);
  if (new Set(ids).size !== ids.length || options.some((o) => o.id && o.moveIn)) throw httpError(400, "The same option is listed twice");
  // rows are locked in id order, the order checkout takes stock in, so the two cannot deadlock
  const locked = await db.find("products", "doc->>'productGroupId' = $1 OR id = ANY($2)", [groupId ?? null, ids], "ORDER BY id FOR UPDATE", c);
  const members = locked.filter((p) => groupId && p.productGroupId === groupId);
  if (groupId && !members.length) throw httpError(404, "This product no longer exists");
  const member = (id: string) => {
    const found = members.find((p) => p._id === id);
    if (!found) throw httpError(409, "An option is no longer part of this product. Reload and try again.");
    return found;
  };

  const changes = options.map((o) => {
    let old: Product | undefined;
    if (o.id) old = member(o.id);
    if (o.moveIn) {
      old = locked.find((p) => p._id === o.moveIn);
      if (!old || old.productGroupId) throw httpError(409, "That product was deleted or already belongs to another product");
    }
    if (!old && (!o.name || o.price === undefined || o.quantity === undefined || !o.images)) throw httpError(400, "A new option needs a name, price, stock and a photo");
    if (old && o.quantity !== undefined) throw httpError(400, "Send stock changes together with the stock that was shown");
    // a sale (or another admin) changed the count since the screen loaded: never overwrite it
    if (old && o.stock && (Number(old.quantity) || 0) !== o.stock.seen) throw httpError(409, `Stock of "${old.name}" changed while you were editing (now ${old.quantity}). Nothing was saved.`);
    return { o, old };
  });
  const removed = remove.map((r) => ({ ...r, old: member(r.id) }));

  const kept = members.filter((p) => !remove.some((r) => r.id === p._id));
  const movedIn = changes.flatMap(({ o, old }) => (o.moveIn ? [old!] : []));
  const added = changes.filter((x) => !x.old);
  // Only names being introduced must be unique. Old duplicates (several "Red") never block other changes.
  const names = [
    ...[...kept, ...movedIn].map((p) => {
      const to = changes.find((x) => x.old?._id === p._id)?.o.name;
      return { name: to ?? p.name, introduced: movedIn.includes(p) || (!!to && sameName(to) !== sameName(p.name)) };
    }),
    ...added.map((x) => ({ name: x.o.name!, introduced: true })),
  ];
  if (!names.length) throw httpError(400, "A product needs at least one option. To remove it all, delete it from the product list.");
  const clash = names.find((n) => n.introduced && names.some((m) => m !== n && sameName(m.name) === sameName(n.name)));
  if (clash) throw httpError(409, `Two options would be called "${clash.name}". Give them different names or sizes.`);

  // Featured lists point at products by name. Follow a rename when the list was showing the renamed product.
  const featured: { ids: string[]; name: string }[] = [];
  for (const { o, old } of changes) {
    if (!old || !o.name || o.name === old.name) continue;
    const [shown] = await db.find("products", "doc->>'name' = $1", [old.name], "ORDER BY created_at, id LIMIT 1", c);
    if (shown?._id !== old._id) continue;
    featured.push({ ids: (await db.find("topsells", "doc->>'name' = $1", [old.name], "", c)).map((x) => x._id), name: o.name });
  }

  for (const { id, action, old } of removed) {
    if (action === "delete") await db.removeById("products", id, c);
    else {
      const { group: _size, ...attributes } = (old.variantAttributes ?? {}) as Record<string, unknown>;
      await c.query(
        `UPDATE products SET doc = (doc - 'productGroupId' - 'productGroupName' - 'groupImages' - 'displayOrder') || $2::jsonb WHERE id = $1`,
        [id, JSON.stringify({ isMainProduct: true, variantAttributes: attributes, updatedAt: now() })]
      );
    }
  }

  const productGroupId = groupId ?? generateProductGroupId();
  const info = { ...shared, productGroupId, updatedAt: now() };
  const timestamp = Date.now();
  let main = kept.find((p) => p.isMainProduct)?._id ?? kept[0]?._id ?? movedIn[0]?._id;
  let order = Math.max(members.length - 1, ...members.map((p) => Number(p.displayOrder) || 0));

  for (const [index, { o }] of added.entries()) {
    const { insertedId } = await db.insert("products", {
      ...info, name: o.name, slug: generateSlug(o.name!), price: o.price, cost: o.cost, quantity: o.quantity,
      discount: o.discount ?? 0, images: o.images, variantAttributes: o.size ? { group: o.size } : {},
      sku: generateSKU(shared.mainCategory, timestamp, index + 1), status: "active", displayOrder: ++order, createdAt: now(),
    }, c);
    main ??= insertedId;
    await db.updateById("products", insertedId, { isMainProduct: insertedId === main }, c);
  }

  for (const p of [...kept, ...movedIn]) {
    const o = changes.find((x) => x.old?._id === p._id)?.o;
    const attributes: Record<string, unknown> = { ...(p.variantAttributes as object) };
    if (o?.size) attributes.group = o.size;
    else if (o?.size === "") delete attributes.group;
    await db.updateById("products", p._id, {
      ...info, // every option, edited or not, carries the product's shared information
      isMainProduct: p._id === main,
      ...(movedIn.includes(p) && { displayOrder: ++order }),
      ...(o && {
        name: o.name, ...(o.name && { slug: generateSlug(o.name) }), price: o.price, cost: o.cost, discount: o.discount,
        images: o.images, quantity: o.stock?.set, ...(o.size !== undefined && { variantAttributes: attributes }),
      }),
    }, c);
  }

  for (const f of featured) await db.update("topsells", "id = ANY($1)", [f.ids], { name: f.name }, c);
  return productGroupId;
}

app.post("/products/group/save", requireAdmin, async (req, res) => {
  const body = parse(schema.groupSave, req.body);
  res.json({ success: true, productGroupId: await db.transaction((c) => saveGroup(c, body)) });
});

app.post("/products/group", requireAdmin, async (req, res) => {
  const { sharedInfo, variants } = parse(schema.groupCreate, req.body);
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
        slug: generateSlug(variant.name),
        name: variant.name,
        mainCategory: sharedInfo.mainCategory,
        category: sharedInfo.category,
        subCategory: sharedInfo.subCategory || "",
        description: sharedInfo.description,
        details: sharedInfo.details || "",
        price: variant.price,
        cost: variant.cost,
        quantity: variant.quantity,
        discount: variant.discount,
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
    await db.find("products", "doc->>'productGroupId' = $1", [req.params.groupId], IN_ORDER)
  );
  if (!products.length) return void res.status(404).json({ success: false, message: "Product group not found" });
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
  const { sharedInfo } = parse(schema.groupUpdate, req.body);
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
  const { existingImages, ...d } = parse(schema.variantUpdate, req.body);
  const patch = {
    ...d,
    ...(d.name && { slug: generateSlug(d.name) }),
    ...(existingImages && { images: existingImages }), // edit mode sends the kept images here
    updatedAt: now(),
  };
  const result = await db.updateById("products", req.params.id, patch);
  res.json({ success: true, modifiedCount: result.modifiedCount, message: "Product variant updated successfully" });
});

app.post("/products/variant", requireAdmin, async (req, res) => {
  const v = parse(schema.variantCreate, req.body) as z.output<typeof schema.variantCreate> & { sku?: string; mainCategory?: string; category?: string };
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
  if (!rowCount) return void res.status(404).json({ success: false, message: "Variant not found" });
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
  const files = req.files as Express.Multer.File[] | undefined;
  if (!files?.length) return void res.status(400).json({ success: false, message: "No images provided" });
  const variant = await db.findById("products", req.params.id);
  if (!variant) return void res.status(404).json({ success: false, message: "Variant not found" });
  const newImages: string[] = [];
  for (const file of files) newImages.push((await storage.saveImage(file)).url);
  const images = [...(variant.images || []), ...newImages];
  const result = await db.updateById("products", variant._id, { images, updatedAt: now() });
  res.json({
    success: true, modifiedCount: result.modifiedCount, newImages, totalImages: images.length,
    message: "Images uploaded successfully",
  });
});

// ---------------------------------------------------------------- home page sections

app.post("/topsells", requireAdmin, async (req, res) => {
  res.send(await db.insert("topsells", parse(schema.topSell, req.body)));
});

app.get("/topsells/:typ", async (req, res) => {
  const tops = await db.find("topsells", "doc->>'typ' = $1", [req.params.typ], "ORDER BY created_at");
  const products = await db.find("products", "doc->>'name' = ANY($1)", [tops.map((t) => t.name)], "ORDER BY created_at");
  const result = tops
    .map((t) => {
      const product = products.find((p) => p.name === t.name);
      return product ? [{ ...product, topId: t._id }] : [];
    })
    .flat();
  res.send(await forViewer(req, result));
});

app.delete("/topsells/:id", requireAdmin, async (req, res) => {
  res.send(await db.removeById("topsells", req.params.id));
});

app.post("/banners", requireAdmin, async (req, res) => res.send(await db.insert("banners", parse(schema.banner, req.body))));
app.get("/banners", async (req, res) => res.send(await db.find("banners", "true", [], "ORDER BY created_at")));
app.patch("/banners/:id", requireAdmin, async (req, res) =>
  res.send(await db.updateById("banners", req.params.id, parse(schema.bannerUpdate, req.body)))
);
app.delete("/banners/:id", requireAdmin, async (req, res) => res.send(await db.removeById("banners", req.params.id)));

app.get("/offertag", async (req, res) => res.send(await db.find("offertag", "true", [], "ORDER BY created_at")));
app.patch("/offertag/:id", requireAdmin, async (req, res) =>
  res.send(await db.updateById("offertag", req.params.id, { offer: parse(schema.offerUpdate, req.body).updateOffer }))
);

// ---------------------------------------------------------------- categories (3 levels, same CRUD)

for (const [table, fields] of [
  ["maincategories", ["name", "image"]],
  ["categories", ["name", "image", "mainCategory"]],
  ["subcategories", ["name", "image", "category"]],
] as const) {
  app.get(`/${table}`, async (_req, res) => void res.send(await db.find(table, "true", [], "ORDER BY created_at")));
  app.post(`/${table}`, requireAdmin, async (req, res) => void res.send(await db.insert(table, parse(schema.categoryCreate, req.body))));
  app.patch(`/${table}/:id`, requireAdmin, async (req, res) => {
    const body: Record<string, unknown> = parse(schema.categoryUpdate, req.body);
    res.send(await db.updateById(table, req.params.id, Object.fromEntries(fields.map((f) => [f, body[f]]))));
  });
  app.delete(`/${table}/:id`, requireAdmin, async (req, res) => void res.send(await db.removeById(table, req.params.id)));
}

// ---------------------------------------------------------------- cart & wishlist

const CART_ITEM = `${EMAIL} AND doc->>'productId' = $2 AND doc->>'variantName' IS NOT DISTINCT FROM $3`;

// The old database left some carts with two rows for the same item. Treat them as one row with the summed
// quantity, so what the customer sees is exactly what gets ordered.
function mergeCart(rows: CartRow[]): CartRow[] {
  const merged = new Map<string, CartRow>();
  for (const row of rows) {
    const key = JSON.stringify([row.productId, row.variantName ?? null]);
    const seen = merged.get(key);
    const quantity = Number(row.quantity) || 0;
    if (seen) seen.quantity += quantity;
    else merged.set(key, { ...row, quantity });
  }
  return [...merged.values()];
}

/** Locks the product (so two taps cannot race) and returns it with this customer's rows for the item. */
async function lockCartItem(c: PoolClient, email: string, productId: string, variantName: string | null) {
  const product = await db.findById("products", productId, c, "FOR UPDATE");
  if (!product) throw httpError(404, "Product not found");
  return { product, rows: await db.find("cart", CART_ITEM, [email, productId, variantName], "ORDER BY created_at FOR UPDATE", c) };
}

async function saveCartItem(c: PoolClient, rows: CartRow[], quantity: number) {
  const [first, ...extra] = rows;
  if (extra.length) await db.remove("cart", "id = ANY($1)", [extra.map((r) => r._id)], c);
  return db.updateById("cart", first!._id, { quantity }, c);
}

const stockLimit = (product: Product) => httpError(400, `Maximum quantity already added! Only ${product.quantity} available in stock.`);

app.get("/cart", requireSelf((req) => req.query.email), async (req, res) => {
  const items = mergeCart(await db.find("cart", EMAIL, [req.query.email], "ORDER BY created_at"));
  const products = await productsByIds(items.map((i) => i.productId));
  // One row per cart line, so a product with two variants in the cart shows up twice.
  const lines = items.flatMap((item) => {
    const product = products.find((p) => p._id === String(item.productId));
    if (!product) return [];
    const variant = item.variantName ? product.variants?.[item.variantName] : undefined;
    return [{ ...withoutCost(product), variant: variant ? { ...variant, name: item.variantName } : null, orderedQuantity: item.quantity, code: item.code }];
  });
  res.send(lines);
});

app.post("/cart", requireSelf((req) => req.body?.email), async (req, res) => {
  const { email, productId, variant, quantity, code } = parse(schema.cartWrite, req.body);
  const variantName = variant?.name ?? null;
  const result = await db.transaction(async (c) => {
    const { product, rows } = await lockCartItem(c, email, productId, variantName);
    const total = (mergeCart(rows)[0]?.quantity ?? 0) + quantity;
    if (total > product.quantity) throw stockLimit(product);
    if (rows.length) {
      await saveCartItem(c, rows, total);
      return { status: 200, body: { status: true, message: "Product quantity updated" } };
    }
    return { status: 201, body: await db.insert("cart", { email: email.toLowerCase(), productId, variantName: variantName ?? undefined, quantity, code }, c) };
  });
  res.status(result.status).send(result.body);
});

app.patch("/cart", requireSelf((req) => req.body?.email), async (req, res) => {
  const { email, productId, variant, quantity } = parse(schema.cartWrite, req.body);
  res.send(await db.transaction(async (c) => {
    const { product, rows } = await lockCartItem(c, email, productId, variant?.name ?? null);
    if (!rows.length) throw httpError(404, "Cart item not found");
    if (quantity > product.quantity) throw stockLimit(product);
    return saveCartItem(c, rows, quantity);
  }));
});

app.delete("/cart", requireSelf((req) => req.query.email), async (req, res) => {
  const { email, productId, variant } = req.query;
  const result = await db.remove("cart", CART_ITEM, [email, String(productId), variant ?? null]);
  if (!result.deletedCount) return void res.status(404).send({ error: "Cart item not found" });
  res.send(result);
});

app.post("/wishlist", requireSelf((req) => req.body?.email), async (req, res) => {
  const wish = parse(schema.wishWrite, req.body);
  if (await db.findOne("wish", `${EMAIL} AND doc->>'productId' = $2`, [wish.email, wish.productId])) {
    return void res.send({ status: true });
  }
  res.send(await db.insert("wish", { ...wish, email: wish.email.toLowerCase() }));
});

app.get("/wishlist", requireSelf((req) => req.query.email), async (req, res) => {
  const wishes = await db.find("wish", EMAIL, [req.query.email]);
  res.send((await productsByIds(wishes.map((w) => w.productId))).map(withoutCost));
});

app.delete("/wishlist", requireSelf((req) => req.query.email), async (req, res) => {
  res.send(await db.remove("wish", `${EMAIL} AND doc->>'productId' = $2`, [req.query.email, String(req.query.productId)]));
});

// ---------------------------------------------------------------- orders

// The manager's dashboard. ponytail: reads every order each time; filter by date in SQL once there are many thousands.
app.get("/admin/stats", requireAdmin, async (req, res) => {
  const period = String(req.query.period || "today");
  if (!Object.hasOwn(PERIODS, period)) throw httpError(400, "period must be today, 7d or 30d");
  const { rows } = await db.pool.query<{ id: string; doc: Order; created_at: Date }>("SELECT id, doc, created_at FROM orders");
  const orders = rows.map((r) => ({ order: { ...r.doc, _id: r.id }, at: Date.parse(r.doc.createdAt) || r.created_at.getTime() }));
  const [items, products] = await Promise.all([db.find("parsesproducts"), db.find("products")]);
  res.send(shopStats(period as Period, Date.now(), orders, items, products));
});

const NEWEST = "ORDER BY doc->>'createdAt' DESC";

app.get("/soldItems/:email", requireSelf((req) => req.params.email), async (req, res) => {
  res.send(
    (await isAdmin(req))
      ? await db.find("orders", "doc->>'status' NOT IN ('pending', 'confirmed')", [], NEWEST)
      : (await db.find("orders", `${EMAIL} AND doc->>'status' = 'delivered'`, [req.params.email], NEWEST)).map(forShopper)
  );
});

app.get("/orders/:email", requireSelf((req) => req.params.email), async (req, res) => {
  res.send(
    (await isAdmin(req))
      ? await db.find("orders", "doc->>'status' NOT IN ('on the way', 'delivered')", [], NEWEST)
      : (await db.find("orders", EMAIL, [req.params.email], NEWEST)).map(forShopper)
  );
});

const CLOSED = "This order was returned and its items are back in stock";

// Orders only move forward, one step at a time.
const NEXT: Record<OrderStatus, OrderStatus | null> = { pending: "confirmed", confirmed: "on the way", "on the way": "delivered", delivered: null };

app.patch("/updateorder/:id", requireUser, async (req, res) => {
  const { status, paid } = parse(schema.statusUpdate, req.body);
  const admin = await isAdmin(req);
  res.send(await db.transaction(async (c) => {
    const order = await db.findById("orders", req.params.id, c, "FOR UPDATE");
    const received = order?.email?.toLowerCase() === req.user!.email && order.status === "on the way" && status === "delivered" && order.courier?.event !== "returned";
    if (!admin && !received) throw httpError(403, "Not allowed");
    if (!order) throw httpError(404, "Order not found");
    if (order.returnedAt) throw httpError(409, CLOSED);
    if (NEXT[order.status] !== status) throw httpError(409, `An order that is "${order.status}" cannot become "${status}"`);
    if (unresolved(order)) throw httpError(409, "Sort out the Pathao parcel of this order first");
    // an advance taken while confirming without the courier
    const advance = admin && status === "confirmed" && !order.courier ? paid : undefined;
    if (advance) {
      const total = orderAmount(order, await db.find("parsesproducts", "doc->>'orderId' = $1", [order.orderId], "", c));
      if (!(advance <= total)) throw httpError(400, "paid: cannot be more than the order total");
    }
    return db.updateById("orders", order._id, { status, paid: advance }, c);
  }));
});

// A manager's undo: one step back. "from" is what the screen showed, so a double tap cannot go back twice.
const PREVIOUS: Record<OrderStatus, OrderStatus | null> = { pending: null, confirmed: "pending", "on the way": "confirmed", delivered: "on the way" };

app.post("/admin/orders/:id/back", requireAdmin, async (req, res) => {
  const { from, parcelCancelled } = parse(schema.statusBack, req.body);
  res.send(await db.transaction(async (c) => {
    const order = await db.findById("orders", req.params.id, c, "FOR UPDATE");
    if (!order) throw httpError(404, "Order not found");
    if (order.returnedAt) throw httpError(409, CLOSED);
    if (order.status !== from) throw httpError(409, `This order is now "${order.status}". Reload and try again.`);
    const status = PREVIOUS[from];
    if (!status) throw httpError(409, "This order is already at the first step");
    if (unresolved(order)) throw httpError(409, "Sort out the Pathao parcel of this order first");
    // back to "not confirmed" lets the order be sent again or deleted, so an existing parcel must be dealt with
    const parcel = status === "pending" ? order.courier?.consignmentId : undefined;
    if (parcel && !parcelCancelled) throw httpError(409, `Cancel parcel ${parcel} in the Pathao panel first`);
    if (parcel) await c.query("UPDATE orders SET doc = doc - 'courier' WHERE id = $1", [order._id]);
    return db.updateById("orders", order._id, { status, ...(parcel && { oldParcels: [...(order.oldParcels ?? []), parcel] }) }, c);
  }));
});

app.delete("/deleteorder/:id", requireAdmin, async (req, res) => {
  const result = await db.transaction(async (c) => {
    const order = await db.findById("orders", req.params.id, c, "FOR UPDATE"); // a double click restocks only once
    if (!order) throw httpError(404, "Order not found");
    if (order.status !== "pending") throw httpError(409, "Only orders that are not yet confirmed can be deleted");
    if (order.courier) throw httpError(409, "Sort out the Pathao parcel of this order first");
    const items = await db.find("parsesproducts", "doc->>'orderId' = $1", [order.orderId], "ORDER BY doc->>'productId'", c);
    for (const item of items) await db.adjustStock(item.productId, Number(item.orderedQuantity) || 0, c); // put stock back
    await db.remove("parsesproducts", "doc->>'orderId' = $1", [order.orderId], c);
    return db.removeById("orders", order._id, c);
  });
  res.send(result);
});

app.get("/purchasedItems/:orderId", requireUser, async (req, res) => {
  const order = await db.findOne("orders", "doc->>'orderId' = $1", [req.params.orderId]);
  if (!order) return void res.send([]);
  if (order.email?.toLowerCase() !== req.user!.email && !(await isAdmin(req))) throw httpError(403, "Not allowed");
  res.send(await db.find("parsesproducts", "doc->>'orderId' = $1", [req.params.orderId], "ORDER BY created_at"));
});

interface Line { productId: string; orderedQuantity: number; code?: string; variantName?: string }
type Delivery = z.output<typeof schema.cashOrder>;

// Creates the order, its line items and the stock decrements in one transaction: either all of it happens or none.
// Prices always come from the database, never from the browser.
async function placeOrder(c: PoolClient, email: string, { name, phone, address, deliveryFee }: Delivery, lines: Line[]) {
  const orderId = db.newId().slice(0, 10);
  const products = await productsByIds(lines.map((l) => l.productId), c);
  const items = [];
  // always take stock in the same order, so two large orders cannot deadlock each other
  for (const line of [...lines].sort((a, b) => a.productId.localeCompare(b.productId))) {
    const product = products.find((p) => p._id === line.productId);
    if (!product) throw httpError(404, "A product in this order no longer exists");
    if (!(await db.adjustStock(product._id, -line.orderedQuantity, c))) throw httpError(400, `"${product.name}" does not have enough stock`);
    items.push({
      orderedQuantity: line.orderedQuantity,
      productId: product._id,
      code: line.code,
      name: product.name,
      discount: product.discount ?? 0,
      price: product.price,
      images: product.images,
      orderId,
      variantName: line.variantName,
    });
  }
  const at = new Date();
  const dhaka = { timeZone: "Asia/Dhaka" };
  const order: Omit<Order, "_id"> & Record<string, unknown> = {
    email: email.toLowerCase(),
    orderId,
    deliveryFee,
    ...orderTotals(items, deliveryFee),
    phone,
    name,
    address,
    status: "pending",
    createdAt: at.toISOString(),
    orderDate: at.toLocaleDateString("en-GB", { ...dhaka, day: "numeric", month: "long", year: "numeric" }),
    orderTime: at.toLocaleTimeString("en-US", { ...dhaka, hour12: true, hour: "numeric", minute: "numeric" }),
    orderDay: at.toLocaleDateString("en-US", { ...dhaka, weekday: "long" }),
  };
  const orderResult = await db.insert("orders", order, c);
  const parsedProductsResult = await db.insertMany("parsesproducts", items, c);
  return { message: "Order placed successfully!", orderId, orderResult, parsedProductsResult };
}

app.post("/cashOnDelivery/:email", requireSelf((req) => req.params.email), async (req, res) => {
  const email = String(req.params.email);
  const delivery = parse(schema.cashOrder, req.body);
  const result = await db.transaction(async (c) => {
    // FOR UPDATE: a second "Place order" waits here, then finds the cart already empty
    const cart = mergeCart(await db.find("cart", EMAIL, [email], "ORDER BY created_at FOR UPDATE", c));
    if (!cart.length) throw httpError(404, "No items found in the cart for this user.");
    const lines = cart.map((i) => ({ productId: String(i.productId), orderedQuantity: i.quantity, code: i.code, variantName: i.variantName }));
    const placed = await placeOrder(c, email, delivery, lines);
    return { ...placed, deleteResult: await db.remove("cart", EMAIL, [email], c) };
  });
  res.json(result);
});

app.post("/singleOrder/:email", requireSelf((req) => req.params.email), async (req, res) => {
  const body = parse(schema.singleOrder, req.body);
  const { productId, orderedQuantity, code, items } = body;
  const lines = items?.length ? items : productId && orderedQuantity ? [{ productId, orderedQuantity, code }] : [];
  if (!lines.length) return void res.status(400).json({ message: "No items provided for order" });
  res.json(await db.transaction((c) => placeOrder(c, String(req.params.email), body, lines)));
});

courierRoutes(app);

// ---------------------------------------------------------------- reviews

app.get("/reviews/:productId", async (req, res) => {
  res.send(await db.find("reviews", "doc->>'productId' = $1", [req.params.productId], "ORDER BY created_at DESC"));
});

app.post("/reviews/:id", requireUser, async (req, res) => {
  res.send(await db.insert("reviews", { ...parse(schema.review, req.body), productId: req.params.id, email: req.user!.email, timestamp: now() }));
});

const requireReviewOwner: RequestHandler<{ id: string }> = async (req, res, next) => {
  const review = await db.findById("reviews", req.params.id);
  if (!review) return void res.status(404).send({ error: "Review not found" });
  if (review.email === req.user!.email || (await isAdmin(req))) return next();
  res.status(403).send({ error: "Not allowed" });
};

app.patch("/reviews/:id", requireUser, requireReviewOwner, async (req, res) => {
  res.send(await db.updateById("reviews", req.params.id, { ...parse(schema.review, req.body), timestamp: now() }));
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

app.get("/uploads/:name", (req, res) => storage.streamImage(String(req.params.name), res, Number(req.query.w) || undefined));

app.get("/", (req, res) => res.send("All About Craft BD is open..."));

// Express 5 forwards rejected async handlers here.
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  const status: number = err.status || (err instanceof multer.MulterError ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Internal Server Error" : err.message, message: status >= 500 ? "Something went wrong" : err.message });
};
app.use(onError);
return app;
}
