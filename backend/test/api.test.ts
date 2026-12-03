import { Readable } from "node:stream";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, beforeEach, describe, it } from "node:test";
import sharp from "sharp";
import { orderTotals, unitPrice } from "../src/money.js";
import { ADMIN, ALICE, BOB, DELIVERY, start, type Ctx } from "./helpers.js";

let t: Ctx;
before(async () => { t = await start(); }, { timeout: 180_000 });
after(async () => { await t?.stop(); });
beforeEach(async () => { await t.reset(); });

const cartAdd = (email: string, productId: string, quantity = 1, extra = {}) => t.call("POST", "/cart", email, { email, productId, quantity, ...extra });
const cartOf = async (email: string) => (await t.call("GET", `/cart?email=${email}`, email)).data;
const checkout = (email: string, delivery: object = DELIVERY) => t.call("POST", `/cashOnDelivery/${email}`, email, delivery);
const buyNow = (email: string, items: object[], delivery: object = DELIVERY) => t.call("POST", `/singleOrder/${email}`, email, { ...delivery, items });
const orders = () => t.db.find("orders");
const setStatus = (id: string, status: string, as = ADMIN) => t.call("PATCH", `/updateorder/${id}`, as, { status });

describe("money", () => {
  it("rounds each unit to whole taka so lines and totals add up", () => {
    assert.equal(unitPrice(950, 5), 903);
    assert.equal(unitPrice(100, 0), 100);
    assert.equal(unitPrice(100, 100), 0);
    const items = [{ price: 950, discount: 5, orderedQuantity: 1 }, { price: 950, discount: 5, orderedQuantity: 3 }];
    assert.deepEqual(orderTotals(items, 150), { subtotal: 903 * 4, total: 903 * 4 + 150 });
  });

  it("matches the rules the website uses, for every price and discount", async () => {
    const file = path.resolve(__dirname, "../../../frontend/src/money.js");
    assert.ok(existsSync(file), "frontend/src/money.js is missing");
    const web = await import(pathToFileURL(file).href);
    assert.deepEqual(web.DELIVERY_AREAS.map((a: { fee: number }) => a.fee), [80, 150]);
    for (let price = 0; price <= 3000; price += 7)
      for (let discount = 0; discount <= 100; discount += 0.5)
        assert.equal(web.finalPrice({ price, discount }), unitPrice(price, discount), `${price} at ${discount}%`);
  });
});

describe("one card per product, with options", () => {
  const web = () => import(pathToFileURL(path.resolve(__dirname, "../../../frontend/src/groups.js")).href);
  const option = (id: string, name: string, over = {}) => ({ _id: id, name, productGroupId: "g1", productGroupName: "Mica Powder", price: 70, quantity: 5, ...over });

  it("shows each product once and opens on what was searched for", async () => {
    const { productCards, optionLabel } = await web();
    const list = [
      option("a", "Mica Powder White", { quantity: 0, isMainProduct: true }),
      option("b", "Mica Powder Golden", { price: 90 }),
      option("c", "Mica Color Purple"),
      { _id: "s", name: "UV Resin", price: 450, quantity: 1 },
    ];
    const [mica, uv] = productCards(list);
    assert.equal(productCards(list).length, 2);
    assert.deepEqual([mica.title, mica.variantCount, mica._id, mica.priceVaries, mica.lowest, mica.soldOut], ["Mica Powder", 3, "b", true, 70, false]);
    assert.equal(uv.options, undefined);
    const [found] = productCards(list, (p: { name: string }) => p.name.includes("Purple"));
    assert.deepEqual([found._id, found.matched, found.variantCount], ["c", 1, 3]);
    assert.equal(optionLabel("Mica Powder Golden", "Mica Powder"), "Golden");
    assert.equal(optionLabel("Alcoh Ink Blue", "Alcohol Ink"), "Blue");
    assert.equal(optionLabel("Dry flowers A5-06", "Dry Flowers Pack"), "A5-06");
    assert.equal(optionLabel("3:1 Resin ( 1 kg pack )", "3:1 Art Resin"), "1 kg pack");
    assert.equal(optionLabel("Red", "Inks & Pigments"), "Red");
  });

  it("names a group that has no name of its own", async () => {
    const { groupTitle } = await web();
    assert.equal(groupTitle([{ name: "Resin Materials - Blue" }, { name: "Resin Materials - White" }]), "Resin Materials");
    assert.equal(groupTitle([{ name: "A5-01", category: "Dry Flowers Pack" }, { name: "A5-02" }]), "Dry Flowers Pack");
  });

  it("opens the right product by id even when names repeat", async () => {
    const first = await t.addProduct({ name: "Red", price: 80 });
    const second = await t.addProduct({ name: "Red", price: 95 });
    assert.equal((await t.call("GET", `/products/${second}`)).data.price, 95);
    assert.equal((await t.call("GET", `/products/${first}`)).data.price, 80);
    assert.equal((await t.call("GET", "/products/Red")).data.name, "Red");
  });
});

describe("sign-in and permissions", () => {
  it("asks for sign-in and keeps customers out of each other's data", async () => {
    assert.equal((await t.call("GET", `/cart?email=${ALICE}`)).status, 401);
    assert.equal((await t.call("GET", `/cart?email=${ALICE}`, BOB)).status, 403);
    assert.equal((await t.call("GET", `/orders/${ALICE}`, BOB)).status, 403);
    assert.equal((await t.call("GET", "/users", ALICE)).status, 403);
    assert.equal((await t.call("GET", "/users", ADMIN)).data.length, 3);
    assert.equal((await t.call("GET", "/users", "not-a-token")).status, 401);
  });

  it("never lets a new account pick its own role", async () => {
    await t.call("POST", "/users", "new@shop.test", { email: "new@shop.test", role: "admin", name: "New" });
    assert.equal((await t.db.findOne("users", "doc->>'email' = $1", ["new@shop.test"]))!.role, "user");
    await t.call("POST", "/users", "new@shop.test", { email: "NEW@shop.test" });
    assert.equal((await t.db.find("users")).length, 4, "signing in again adds no second account");
  });

  it("lets only admins change roles, never their own, only to a known role", async () => {
    const role = (who: string, as: string, status: string) => t.call("PATCH", `/updateUserRole/${who}`, as, { status });
    assert.equal((await role(ALICE, ALICE, "admin")).status, 403);
    assert.equal((await role(ALICE, ADMIN, "owner")).status, 400);
    assert.equal((await role(ADMIN, ADMIN, "user")).status, 400);
    assert.equal((await role(ALICE, ADMIN, "admin")).status, 200);
    assert.equal((await t.call("GET", "/users", ALICE)).status, 200);
  });

  it("edits only your own profile and only profile fields", async () => {
    const alice = (await t.db.findOne("users", "doc->>'email' = $1", [ALICE]))!;
    assert.equal((await t.call("PATCH", `/users/${alice._id}`, BOB, { name: "x" })).status, 403);
    await t.call("PATCH", `/users/${alice._id}`, ALICE, { name: "A", phone: "017", role: "admin", email: BOB });
    const saved = (await t.db.findById("users", alice._id))!;
    assert.deepEqual([saved.name, saved.phone, saved.role, saved.email], ["A", "017", "user", ALICE]);
  });
});

describe("products", () => {
  const form = { name: "Mold", price: 250, cost: 100, quantity: 4, discount: null, mainCategory: "Resin Mold", images: [] };

  it("stores real numbers from the admin form", async () => {
    const { data } = await t.call("POST", "/products", ADMIN, { ...form, price: "250" });
    const p = (await t.db.findById("products", data.insertedId))!;
    assert.deepEqual([p.price, p.quantity, p.discount, p.cost], [250, 4, 0, 100]);
  });

  it("rejects blank, negative, fractional and impossible numbers", async () => {
    const bad = [{ price: null }, { price: "" }, { price: "abc" }, { price: -1 }, { price: 9.5 }, { quantity: -5 }, { quantity: 1.5 }, { quantity: null }, { discount: 101 }, { discount: -1 }, { name: " " }];
    for (const change of bad) {
      const res = await t.call("POST", "/products", ADMIN, { ...form, ...change });
      assert.equal(res.status, 400, JSON.stringify(change));
      assert.match(res.data.message, new RegExp(Object.keys(change)[0]!));
    }
    assert.equal((await t.db.find("products")).length, 0);
    assert.equal((await t.call("POST", "/products", ALICE, form)).status, 403);
  });

  it("changes only what an edit sends and refuses bad edits", async () => {
    const id = await t.addProduct();
    assert.equal((await t.call("PATCH", `/updateProduct/${id}`, ADMIN, { price: 120 })).data.modifiedCount, 1);
    assert.equal((await t.call("PATCH", `/updateProduct/${id}`, ADMIN, { quantity: -3 })).status, 400);
    const p = (await t.db.findById("products", id))!;
    assert.deepEqual([p.price, p.quantity, p.name, p.cost], [120, 10, "Resin", 60]);
  });

  it("hides the purchase cost from everyone but admins", async () => {
    const id = await t.addProduct();
    for (const url of ["/products", "/products/Resin", `/products/${id}/with-variants`]) {
      assert.doesNotMatch(JSON.stringify((await t.call("GET", url)).data), /"cost"/);
      assert.doesNotMatch(JSON.stringify((await t.call("GET", url, ALICE)).data), /"cost"/);
      assert.match(JSON.stringify((await t.call("GET", url, ADMIN)).data), /"cost":60/);
    }
  });

  it("returns numbers for old products that were saved as text", async () => {
    await t.addProduct({ price: "80", quantity: "5", discount: 10 });
    const [p] = (await t.call("GET", "/products")).data;
    assert.deepEqual([p.price, p.quantity], [80, 5]);
  });

  it("lists one card per option group, pages through all and searches", async () => {
    for (let i = 0; i < 13; i++) await t.addProduct({ name: `Item ${i}` });
    for (const name of ["Red", "Blue"]) await t.addProduct({ name, productGroupId: "g1", isMainProduct: name === "Blue" });
    const page = async (n: number) => (await t.call("GET", `/products?page=${n}&limit=10&mainOnly=true`)).data;
    const all = [...(await page(1)), ...(await page(2))];
    assert.equal(all.length, 14);
    assert.equal(new Set(all.map((p) => p._id)).size, 14);
    assert.equal(all.find((p) => p.name === "Blue").variantCount, 2);
    assert.equal((await t.call("GET", "/search/item%201")).data.length, 4);
  });

  it("creates, edits and removes an option group", async () => {
    const solo = await t.addProduct({ name: "Solo", images: ["/uploads/solo.webp"] });
    const created = await t.call("POST", "/products/group", ADMIN, {
      sharedInfo: { productGroupName: "Pigment", mainCategory: "Ink & Pigment", category: "Ink", description: "d" },
      variants: [{ name: "Red", price: "100", cost: "50", quantity: "3" }, { name: "Solo", price: 120, cost: 60, quantity: 9, discount: 10, existingProductId: solo }],
    });
    assert.equal(created.status, 201);
    const url = `/products/group/${created.data.productGroupId}`;
    let group = (await t.call("GET", url)).data;
    assert.deepEqual([group.variantCount, group.totalQuantity, group.priceRange], [2, 12, { min: 100, max: 120 }]);
    assert.equal(await t.db.findById("products", solo), null, "the merged product is not listed twice");
    const [red, merged] = group.variants;
    assert.deepEqual(merged.images, ["/uploads/solo.webp"]);

    assert.equal((await t.call("PATCH", `/products/variant/${red._id}`, ADMIN, { quantity: "abc" })).status, 400);
    await t.call("PATCH", `/products/variant/${red._id}`, ADMIN, { price: 110, discount: "", name: "Dark Red", existingImages: ["/uploads/r.webp"] });
    await t.call("PUT", url, ADMIN, { sharedInfo: { productGroupName: "Pigments", mainCategory: "Ink & Pigment" } });
    await t.call("POST", "/products/variant", ADMIN, { productGroupId: group.productGroupId, name: "Green", price: 90, quantity: 1, mainCategory: "Ink & Pigment" });
    await t.call("DELETE", `/products/variant/${red._id}`, ADMIN);
    group = (await t.call("GET", url)).data;
    assert.equal(group.variantCount, 2);
    assert.equal(group.variants.filter((v: any) => v.isMainProduct).length, 1, "a group always has exactly one main product");
    const other = group.variants.find((v: any) => !v.isMainProduct);
    await t.call("POST", `/products/variant/${other._id}/make-main`, ADMIN);
    assert.equal((await t.call("GET", url)).data.mainProduct._id, other._id);
    await t.call("POST", `/products/variant/${other._id}/convert-to-standalone`, ADMIN);
    assert.equal((await t.call("GET", url)).data.variantCount, 1);
    await t.call("DELETE", url, ADMIN);
    assert.equal((await t.call("GET", url)).status, 404);
  });
});

describe("cart and wishlist", () => {
  it("adds up repeat adds and never goes past stock", async () => {
    const id = await t.addProduct({ quantity: 5 });
    assert.equal((await cartAdd(ALICE, id, 2)).status, 201);
    assert.equal((await cartAdd(ALICE, id, 3)).status, 200);
    assert.equal((await cartAdd(ALICE, id, 1)).status, 400);
    assert.equal((await t.call("PATCH", "/cart", ALICE, { email: ALICE, productId: id, quantity: 6 })).status, 400);
    for (const quantity of [0, -2, 1.5, "x", null]) assert.equal((await cartAdd(ALICE, id, quantity as number)).status, 400, `quantity ${quantity}`);
    const [line] = await cartOf(ALICE);
    assert.equal(line.orderedQuantity, 5);
    assert.equal(line.cost, undefined);
  });

  it("keeps one row when the same item is added many times at once", async () => {
    const id = await t.addProduct({ quantity: 20 });
    await Promise.all(Array.from({ length: 8 }, () => cartAdd(ALICE, id)));
    assert.equal((await t.db.find("cart")).length, 1);
    assert.equal((await cartOf(ALICE))[0].orderedQuantity, 8);
  });

  it("treats old duplicate rows as one, without doubling the quantity", async () => {
    const id = await t.addProduct();
    for (const quantity of [1, 2]) await t.db.insert("cart", { email: ALICE, productId: id, quantity });
    assert.deepEqual((await cartOf(ALICE)).map((l: any) => l.orderedQuantity), [3]);
    await t.call("PATCH", "/cart", ALICE, { email: ALICE, productId: id, quantity: 4 });
    assert.deepEqual((await cartOf(ALICE)).map((l: any) => l.orderedQuantity), [4]);
    assert.equal((await t.db.find("cart")).length, 1);
  });

  it("removes only the item asked for", async () => {
    const [a, b] = [await t.addProduct(), await t.addProduct({ name: "B" })];
    await cartAdd(ALICE, a);
    await cartAdd(ALICE, b);
    assert.equal((await t.call("DELETE", `/cart?email=${ALICE}&productId=${a}`, ALICE)).status, 200);
    assert.deepEqual((await cartOf(ALICE)).map((l: any) => l.name), ["B"]);
  });

  it("saves a wishlist item once and removes it", async () => {
    const id = await t.addProduct();
    const body = { email: ALICE, productId: id };
    await t.call("POST", "/wishlist", ALICE, body);
    await t.call("POST", "/wishlist", ALICE, body);
    assert.equal((await t.call("GET", `/wishlist?email=${ALICE}`, ALICE)).data.length, 1);
    await t.call("DELETE", `/wishlist?email=${ALICE}&productId=${id}`, ALICE);
    assert.equal((await t.call("GET", `/wishlist?email=${ALICE}`, ALICE)).data.length, 0);
  });
});

describe("checkout", () => {
  it("turns the cart into an order with the database's prices and correct totals", async () => {
    const a = await t.addProduct({ price: 950, discount: 5 });
    const b = await t.addProduct({ name: "Glitter", price: "80", quantity: "7" });
    await cartAdd(ALICE, a, 2);
    await cartAdd(ALICE, b, 3);
    const res = await checkout(ALICE, { ...DELIVERY, price: 1, total: 1, status: "delivered", deliveryFee: 150 });
    assert.equal(res.status, 200);
    const [order] = await orders();
    assert.deepEqual([order!.subtotal, order!.total, order!.status, order!.deliveryFee], [903 * 2 + 240, 903 * 2 + 240 + 150, "pending", 150]);
    const items = (await t.call("GET", `/purchasedItems/${order!.orderId}`, ALICE)).data;
    assert.equal(items.reduce((s: number, i: any) => s + unitPrice(i.price, i.discount) * i.orderedQuantity, 0), order!.subtotal);
    assert.deepEqual([await t.stockOf(a), await t.stockOf(b)], [8, 4]);
    assert.equal((await cartOf(ALICE)).length, 0);
  });

  it("keeps the price paid even if the product changes later", async () => {
    const id = await t.addProduct();
    await buyNow(ALICE, [{ productId: id, orderedQuantity: 1 }]);
    await t.call("PATCH", `/updateProduct/${id}`, ADMIN, { price: 999 });
    assert.equal((await t.db.find("parsesproducts"))[0]!.price, 100);
  });

  it("refuses made-up delivery fees and bad delivery details", async () => {
    const id = await t.addProduct();
    await cartAdd(ALICE, id);
    for (const change of [{ deliveryFee: 0 }, { deliveryFee: -500 }, { deliveryFee: null }, { phone: "123" }, { name: "" }, { address: "  " }]) {
      assert.equal((await checkout(ALICE, { ...DELIVERY, ...change })).status, 400, JSON.stringify(change));
    }
    assert.equal((await orders()).length, 0);
    assert.equal(await t.stockOf(id), 10);
    assert.equal((await checkout(ALICE, { ...DELIVERY, phone: "+880 1712-345678" })).status, 200);
  });

  it("changes nothing when any one item is short", async () => {
    const [a, b] = [await t.addProduct(), await t.addProduct({ name: "B", quantity: 1 })];
    const res = await buyNow(ALICE, [{ productId: a, orderedQuantity: 2 }, { productId: b, orderedQuantity: 2 }]);
    assert.equal(res.status, 400);
    assert.deepEqual([await t.stockOf(a), await t.stockOf(b), (await orders()).length, (await t.db.find("parsesproducts")).length], [10, 1, 0, 0]);
  });

  it("refuses empty carts, empty orders and bad quantities", async () => {
    const id = await t.addProduct();
    assert.equal((await checkout(ALICE)).status, 404);
    assert.equal((await buyNow(ALICE, [])).status, 400);
    for (const orderedQuantity of [0, -3, 2.5]) assert.equal((await buyNow(ALICE, [{ productId: id, orderedQuantity }])).status, 400);
    assert.equal((await buyNow(ALICE, [{ productId: "missing", orderedQuantity: 1 }])).status, 404);
    assert.equal(await t.stockOf(id), 10);
  });

  it("sells the last item to only one of two buyers", async () => {
    const id = await t.addProduct({ quantity: 1 });
    const results = await Promise.all([ALICE, BOB].map((who) => buyNow(who, [{ productId: id, orderedQuantity: 1 }])));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
    assert.deepEqual([await t.stockOf(id), (await orders()).length], [0, 1]);
  });

  it("makes one order when Place order is sent twice", async () => {
    const id = await t.addProduct();
    await cartAdd(ALICE, id, 2);
    const results = await Promise.all([checkout(ALICE), checkout(ALICE)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 404]);
    assert.deepEqual([await t.stockOf(id), (await orders()).length], [8, 1]);
  });

  it("does not deadlock on two orders with the same items in opposite order", async () => {
    const [a, b] = [await t.addProduct({ quantity: 50 }), await t.addProduct({ name: "B", quantity: 50 })];
    const line = (productId: string) => ({ productId, orderedQuantity: 1 });
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => buyNow(ALICE, i % 2 ? [line(a), line(b)] : [line(b), line(a)])));
    assert.ok(results.every((r) => r.status === 200));
    assert.deepEqual([await t.stockOf(a), await t.stockOf(b)], [38, 38]);
  });
});

describe("order handling", () => {
  const place = async () => {
    const id = await t.addProduct();
    await buyNow(ALICE, [{ productId: id, orderedQuantity: 3 }]);
    return { productId: id, order: (await orders())[0]! };
  };

  it("moves forward one step at a time", async () => {
    const { order } = await place();
    assert.equal((await setStatus(order._id, "delivered")).status, 409);
    assert.equal((await setStatus(order._id, "shipped")).status, 400);
    for (const status of ["confirmed", "on the way", "delivered"]) assert.equal((await setStatus(order._id, status)).status, 200);
    assert.equal((await setStatus(order._id, "pending")).status, 409);
  });

  it("lets a customer only confirm that their own parcel arrived", async () => {
    const { order } = await place();
    assert.equal((await setStatus(order._id, "delivered", ALICE)).status, 403);
    await setStatus(order._id, "confirmed");
    await setStatus(order._id, "on the way");
    assert.equal((await setStatus(order._id, "delivered", BOB)).status, 403);
    assert.equal((await setStatus(order._id, "confirmed", ALICE)).status, 403);
    assert.equal((await setStatus(order._id, "delivered", ALICE)).status, 200);
  });

  it("shows each order in the right list", async () => {
    const { order } = await place();
    const list = async (url: string, as: string) => (await t.call("GET", `${url}/${as}`, as)).data.length;
    assert.deepEqual([await list("/orders", ADMIN), await list("/soldItems", ADMIN), await list("/orders", ALICE), await list("/orders", BOB)], [1, 0, 1, 0]);
    await setStatus(order._id, "confirmed");
    await setStatus(order._id, "on the way");
    assert.deepEqual([await list("/orders", ADMIN), await list("/soldItems", ADMIN), await list("/soldItems", ALICE)], [0, 1, 0]);
    assert.equal((await t.call("GET", `/purchasedItems/${order.orderId}`, BOB)).status, 403);
  });

  it("puts stock back exactly once when a new order is deleted", async () => {
    const { productId, order } = await place();
    const del = () => t.call("DELETE", `/deleteorder/${order._id}`, ADMIN);
    assert.equal((await t.call("DELETE", `/deleteorder/${order._id}`, ALICE)).status, 403);
    const results = await Promise.all([del(), del()]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 404]);
    assert.deepEqual([await t.stockOf(productId), (await t.db.find("parsesproducts")).length], [10, 0]);
  });

  it("will not delete an order that is already being handled", async () => {
    const { productId, order } = await place();
    await setStatus(order._id, "confirmed");
    assert.equal((await t.call("DELETE", `/deleteorder/${order._id}`, ADMIN)).status, 409);
    assert.equal(await t.stockOf(productId), 7);
  });
});

describe("reviews", () => {
  it("accepts 1 to 5 stars and only the owner or an admin may change one", async () => {
    const id = await t.addProduct();
    for (const rating of [0, 6, 2.5, "x"]) assert.equal((await t.call("POST", `/reviews/${id}`, ALICE, { rating })).status, 400);
    assert.equal((await t.call("POST", `/reviews/${id}`, undefined, { rating: 5 })).status, 401);
    const { data } = await t.call("POST", `/reviews/${id}`, ALICE, { rating: "4", comment: "good", email: BOB });
    assert.equal((await t.call("PATCH", `/reviews/${data.insertedId}`, BOB, { rating: 1 })).status, 403);
    assert.equal((await t.call("PATCH", `/reviews/${data.insertedId}`, ALICE, { rating: 5 })).status, 200);
    const [r] = (await t.call("GET", `/reviews/${id}`)).data;
    assert.deepEqual([r.rating, r.email, r.comment], [5, ALICE, "good"]);
    assert.equal((await t.call("DELETE", `/reviews/${data.insertedId}`, ADMIN)).status, 200);
  });
});

describe("shop content (admin)", () => {
  for (const table of ["maincategories", "categories", "subcategories"]) {
    it(`creates, edits and removes ${table}`, async () => {
      assert.equal((await t.call("POST", `/${table}`, ALICE, { name: "x" })).status, 403);
      assert.equal((await t.call("POST", `/${table}`, ADMIN, { name: "" })).status, 400);
      const { data } = await t.call("POST", `/${table}`, ADMIN, { name: "Molds", image: "/uploads/m.webp" });
      await t.call("PATCH", `/${table}/${data.insertedId}`, ADMIN, { name: "Resin molds" });
      const [row] = (await t.call("GET", `/${table}`)).data;
      assert.deepEqual([row.name, row.image], ["Resin molds", "/uploads/m.webp"]);
      await t.call("DELETE", `/${table}/${data.insertedId}`, ADMIN);
      assert.equal((await t.call("GET", `/${table}`)).data.length, 0);
    });
  }

  it("manages banners, the running notice and featured products", async () => {
    const banner = (await t.call("POST", "/banners", ADMIN, { image: "/uploads/b.webp" })).data.insertedId;
    await t.call("PATCH", `/banners/${banner}`, ADMIN, { image: "/uploads/c.webp" });
    assert.equal((await t.call("GET", "/banners")).data[0].image, "/uploads/c.webp");
    await t.call("DELETE", `/banners/${banner}`, ADMIN);

    const notice = (await t.db.insert("offertag", { offer: "old" })).insertedId;
    assert.equal((await t.call("PATCH", `/offertag/${notice}`, ALICE, { updateOffer: "x" })).status, 403);
    await t.call("PATCH", `/offertag/${notice}`, ADMIN, { updateOffer: "নতুন নোটিশ" });
    assert.equal((await t.call("GET", "/offertag")).data[0].offer, "নতুন নোটিশ");

    await t.addProduct();
    const top = (await t.call("POST", "/topsells", ADMIN, { name: "Resin", typ: "Featured" })).data.insertedId;
    assert.equal((await t.call("GET", "/topsells/Featured")).data[0].topId, top);
    await t.call("DELETE", `/topsells/${top}`, ADMIN);
    assert.equal((await t.call("GET", "/topsells/Featured")).data.length, 0);
  });
});

describe("image upload", () => {
  it("compresses to WebP, needs sign-in and refuses non-images", async () => {
    const stored: { name: string; size: number }[] = [];
    t.storage.minio.putObject = (async (_b: string, name: string, buffer: Buffer) => { stored.push({ name, size: buffer.length }); }) as never;
    const upload = (bytes: Uint8Array<ArrayBuffer>, type: string, as?: string) => {
      const body = new FormData();
      body.append("file", new Blob([bytes], { type }), "f");
      return t.call("POST", "/upload", as, body);
    };
    const png = new Uint8Array(await sharp({ create: { width: 3000, height: 100, channels: 3, background: "red" } }).png().toBuffer());
    assert.equal((await upload(png, "image/png")).status, 401);
    const ok = await upload(png, "image/png", ALICE);
    assert.equal(ok.status, 200);
    assert.match(ok.data.url, /^\/uploads\/[\w-]+\.webp$/);
    assert.equal((await upload(new Uint8Array([1, 2, 3]), "image/png", ALICE)).status, 400);
    assert.equal((await upload(png, "text/html", ALICE)).status, 400);
    assert.equal(stored.length, 1);
  });

  it("serves a small copy once, only in the allowed sizes", async () => {
    const original = await sharp({ create: { width: 1600, height: 800, channels: 3, background: "red" } }).webp().toBuffer();
    const bucket = new Map<string, Buffer>([["photo.webp", original]]);
    const missing = () => Object.assign(new Error("missing"), { code: "NoSuchKey" });
    const get = (name: string) => { const b = bucket.get(name); if (!b) throw missing(); return b; };
    t.storage.minio.getObject = (async (_b: string, name: string) => Readable.from([get(name)])) as never;
    t.storage.minio.statObject = (async (_b: string, name: string) => ({ size: get(name).length, metaData: { "content-type": "image/webp" } })) as never;
    t.storage.minio.putObject = (async (_b: string, name: string, buffer: Buffer) => { bucket.set(name, buffer); }) as never;

    assert.equal((await t.call("GET", "/uploads/photo.webp?w=400")).status, 200);
    assert.equal((await sharp(bucket.get("w400-photo.webp")!).metadata()).width, 400);
    assert.equal((await t.call("GET", "/uploads/photo.webp?w=400")).status, 200);
    assert.equal((await t.call("GET", "/uploads/photo.webp?w=123")).status, 200);
    assert.equal((await t.call("GET", "/uploads/photo.webp")).status, 200);
    assert.deepEqual([...bucket.keys()], ["photo.webp", "w400-photo.webp"]);
    assert.equal((await t.call("GET", "/uploads/gone.webp?w=400")).status, 404);
  });
});
