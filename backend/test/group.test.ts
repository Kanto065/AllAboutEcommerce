// Saving a product with options: the all-or-nothing endpoint, and the editor's own draft logic against it.
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { after, before, beforeEach, describe, it } from "node:test";
import { ADMIN, ALICE, DELIVERY, start, type Ctx } from "./helpers.js";

let t: Ctx;
before(async () => { t = await start(); }, { timeout: 180_000 });
after(async () => { await t?.stop(); });
beforeEach(async () => { await t.reset(); });

const web = (file: string) => import(pathToFileURL(path.resolve(__dirname, "../../../frontend/src", file)).href);
const SHARED = { productGroupName: "Alcohol Ink", mainCategory: "Ink & Pigment", category: "Alcohol Ink ", subCategory: "", description: "d", details: "", groupImages: ["/uploads/g.webp"] };
const option = (name: string, over: object = {}) => ({ name, price: 80, cost: 40, quantity: 5, images: [`/uploads/${name}.webp`], ...over });
const save = (body: object, as: string | undefined = ADMIN) => t.call("POST", "/products/group/save", as, { shared: SHARED, options: [], remove: [], ...body });
const members = async (groupId: string) => (await t.call("GET", `/products/group/${groupId}`, ADMIN)).data.variants as any[];
const byName = async (groupId: string) => Object.fromEntries((await members(groupId)).map((p) => [p.name, p]));
const create = async (...options: object[]) => {
  const res = await save({ options });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data.productGroupId as string;
};
const snapshot = async () => JSON.stringify([await t.db.find("products", "true", [], "ORDER BY id"), await t.db.find("topsells", "true", [], "ORDER BY id")]);

describe("saving a product with options", () => {
  it("is for admins only", async () => {
    const body = { options: [option("Red")] };
    assert.equal((await t.call("POST", "/products/group/save", undefined, { shared: SHARED, remove: [], ...body })).status, 401);
    assert.equal((await save(body, ALICE)).status, 403);
    assert.equal((await t.db.find("products")).length, 0);
  });

  it("creates the product with shared information, sizes and one main option", async () => {
    const id = await create(option("Red 100g", { size: "100g" }), option("Red 200g", { size: "200g", price: "150" }), option("Blue", { discount: 10, quantity: 0 }));
    const list = await members(id);
    assert.deepEqual(list.map((p) => p.name), ["Red 100g", "Red 200g", "Blue"], "kept in the order they were added");
    assert.deepEqual(list.map((p) => p.isMainProduct), [true, false, false]);
    assert.deepEqual(list.map((p) => p.variantAttributes), [{ group: "100g" }, { group: "200g" }, {}]);
    for (const p of list) assert.deepEqual([p.productGroupName, p.category, p.groupImages, p.description], ["Alcohol Ink", "Alcohol Ink ", ["/uploads/g.webp"], "d"]);
    assert.deepEqual([list[1].price, list[2].discount, list[2].quantity, list[0].cost, list[0].slug], [150, 10, 0, 40, "red-100g"]);
    assert.equal(new Set(list.map((p) => p.sku)).size, 3);
  });

  it("refuses incomplete options, bad money and repeated names, saving nothing", async () => {
    const bad: object[] = [
      option("Red", { images: [] }), option("Red", { images: undefined }), option("Red", { quantity: undefined }), option("Red", { quantity: -1 }),
      option("Red", { price: 9.5 }), option("Red", { price: -1 }), option("Red", { price: undefined }), option("Red", { cost: 1.5 }), option("Red", { discount: 101 }), option(" "),
    ];
    for (const o of bad) assert.equal((await save({ options: [option("Fine"), o] })).status, 400, JSON.stringify(o));
    assert.equal((await save({ options: [option("Red"), option(" red ")] })).status, 409);
    assert.equal((await save({ options: [] })).status, 400);
    assert.equal((await save({ options: [option("Red")], shared: { ...SHARED, productGroupName: " " } })).status, 400);
    assert.equal((await save({ options: [option("Red")], shared: { productGroupName: "x", mainCategory: "y" } })).status, 400, "shared fields cannot be wiped by leaving them out");
    assert.equal((await t.db.find("products")).length, 0);
  });

  it("changes only what is sent and gives untouched options the shared information", async () => {
    const id = await create(option("Red"), option("Blue"));
    const { Red, Blue } = await byName(id);
    const res = await save({ groupId: id, shared: { ...SHARED, description: "new text" }, options: [{ id: Red._id, price: 95, stock: { seen: 5, set: 12 } }] });
    assert.equal(res.status, 200);
    const after = await byName(id);
    assert.deepEqual([after.Red.price, after.Red.quantity, after.Red.cost, after.Red.images], [95, 12, 40, ["/uploads/Red.webp"]]);
    assert.deepEqual([after.Blue.price, after.Blue.quantity, after.Blue.description, after.Red.description], [80, 5, "new text", "new text"]);
    assert.equal(after.Blue.sku, Blue.sku);
  });

  it("never overwrites a sale: stale stock refuses the whole save", async () => {
    const id = await create(option("Red"), option("Blue"));
    const { Red, Blue } = await byName(id);
    await t.call("POST", `/singleOrder/${ALICE}`, ALICE, { ...DELIVERY, items: [{ productId: Red._id, orderedQuantity: 2 }] });
    const before = await snapshot();
    const res = await save({ groupId: id, shared: { ...SHARED, description: "changed" }, options: [{ id: Blue._id, price: 1 }, { id: Red._id, stock: { seen: 5, set: 20 } }, option("Green")] });
    assert.equal(res.status, 409);
    assert.match(res.data.message, /Red.*now 3/);
    assert.equal(await snapshot(), before);
    // other edits do not touch stock at all
    assert.equal((await save({ groupId: id, options: [{ id: Red._id, price: 99 }] })).status, 200);
    assert.equal(await t.stockOf(Red._id), 3);
    // a plain quantity on an existing option is not accepted: it would carry no proof of what was seen
    assert.equal((await save({ groupId: id, options: [{ id: Red._id, quantity: 50 }] })).status, 400);
    assert.equal((await save({ groupId: id, options: [{ id: Red._id, stock: { seen: 3, set: 20 } }] })).status, 200);
    assert.equal(await t.stockOf(Red._id), 20);
  });

  it("holds up when a sale and a stock change arrive together", async () => {
    const id = await create(option("Red"), option("Blue"));
    const { Red, Blue } = await byName(id);
    const [saved, sold] = await Promise.all([
      save({ groupId: id, options: [{ id: Red._id, stock: { seen: 5, set: 10 } }] }),
      t.call("POST", `/singleOrder/${ALICE}`, ALICE, { ...DELIVERY, items: [{ productId: Red._id, orderedQuantity: 1 }, { productId: Blue._id, orderedQuantity: 1 }] }),
    ]);
    assert.equal(sold.status, 200);
    assert.equal(await t.stockOf(Red._id), saved.status === 200 ? 9 : 4);
    assert.ok([200, 409].includes(saved.status));
  });

  it("lets old duplicates and negative stock stay while other things change", async () => {
    const old = (name: string, over = {}) => t.addProduct({ name, productGroupId: "g1", ...over });
    const [a, b, c] = [await old("Red"), await old("Red"), await old("Light blue", { quantity: -5 })];
    assert.equal((await save({ groupId: "g1", options: [{ id: a, price: 90 }] })).status, 200);
    assert.equal(await t.stockOf(c), -5);
    assert.equal((await save({ groupId: "g1", options: [{ id: a, name: "RED" }] })).status, 200, "a change of capitals introduces no name");
    assert.equal((await save({ groupId: "g1", options: [option("red")] })).status, 409);
    assert.equal((await save({ groupId: "g1", options: [{ id: c, name: "Red" }] })).status, 409);
    assert.equal((await save({ groupId: "g1", options: [{ id: b, name: "Maroon" }] })).status, 200);
    assert.equal((await save({ groupId: "g1", options: [{ id: c, stock: { seen: -5, set: -1 } }] })).status, 400);
    assert.equal((await save({ groupId: "g1", options: [{ id: c, stock: { seen: -5, set: 4 } }] })).status, 200);
    assert.equal(await t.stockOf(c), 4);
    assert.equal((await members("g1")).filter((p) => p.isMainProduct).length, 1);
  });

  it("deletes and separates options, always leaving one main option", async () => {
    const id = await create(option("Red 100g", { size: "100g" }), option("Blue"), option("Green"));
    const list = await byName(id);
    const res = await save({ groupId: id, remove: [{ id: list["Red 100g"]._id, action: "detach" }, { id: list.Blue._id, action: "delete" }] });
    assert.equal(res.status, 200);
    assert.deepEqual((await members(id)).map((p) => [p.name, p.isMainProduct]), [["Green", true]]);
    assert.equal(await t.db.findById("products", list.Blue._id), null);
    const alone = (await t.db.findById("products", list["Red 100g"]._id))!;
    assert.deepEqual([alone.productGroupId, alone.productGroupName, alone.groupImages, alone.variantAttributes, alone.isMainProduct], [undefined, undefined, undefined, {}, true]);
    assert.deepEqual([alone.quantity, alone.price, alone.images], [5, 80, ["/uploads/Red 100g.webp"]]);
    assert.equal((await save({ groupId: id, remove: [{ id: list.Green._id, action: "delete" }] })).status, 400, "removing everything is done from the product list");
    assert.equal((await members(id)).length, 1);
  });

  it("moves a separate product in, keeping its id, stock and photos", async () => {
    const solo = await t.addProduct({ name: "Solo", images: ["/uploads/solo.webp"], quantity: 7, price: 120, sku: "OLD-1", mainCategory: "Other" });
    const id = await create(option("Red"));
    const res = await save({ groupId: id, options: [{ moveIn: solo, price: 110 }] });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const moved = (await t.db.findById("products", solo))!;
    assert.deepEqual([moved.productGroupId, moved.isMainProduct, moved.price, moved.quantity, moved.images, moved.sku, moved.mainCategory], [id, false, 110, 7, ["/uploads/solo.webp"], "OLD-1", "Ink & Pigment"]);
    assert.equal((await save({ options: [{ moveIn: solo }] })).status, 409, "it already belongs to a product");
    const twin = await t.addProduct({ name: "red" });
    assert.equal((await save({ groupId: id, options: [{ moveIn: twin }] })).status, 409, "its name is new to this product");
    assert.equal((await save({ groupId: id, options: [{ moveIn: twin, name: "Dark red" }] })).status, 200);
    // a new product can be built from one that exists
    const lone = await t.addProduct({ name: "Lone" });
    const made = await create({ moveIn: lone }, option("Second"));
    assert.deepEqual((await members(made)).map((p) => [p.name, p.isMainProduct]), [["Lone", true], ["Second", false]]);
  });

  it("refuses everything when any one part is wrong", async () => {
    const id = await create(option("Red"), option("Blue"));
    const other = await create(option("Elsewhere"));
    const { Red, Blue } = await byName(id);
    const [foreign] = await members(other);
    const before = await snapshot();
    const good = { id: Red._id, price: 999, name: "Crimson" };
    for (const [status, body] of [
      [409, { options: [good, { id: foreign._id, price: 1 }] }],
      [409, { options: [good], remove: [{ id: foreign._id, action: "delete" }] }],
      [409, { options: [good, { moveIn: "missing" }] }],
      [409, { options: [good, option("Blue")] }],
      [400, { options: [good, { id: Blue._id, price: -2 }] }],
      [400, { options: [good], remove: [{ id: Red._id, action: "delete" }] }],
      [400, { options: [good], remove: [{ id: Blue._id, action: "vanish" }] }],
    ] as const) assert.equal((await save({ groupId: id, ...body })).status, status, JSON.stringify(body));
    assert.equal((await save({ groupId: "gone", options: [option("x")] })).status, 404);
    assert.equal(await snapshot(), before);
  });

  it("keeps featured lists pointing at a renamed product", async () => {
    const id = await create(option("Red"), option("Blue"));
    const { Red, Blue } = await byName(id);
    for (const [name, typ] of [["Red", "Featured"], ["Blue", "Flash Sale"]]) await t.call("POST", "/topsells", ADMIN, { name, typ });
    // swapping two names moves each list entry with its own product
    assert.equal((await save({ groupId: id, options: [{ id: Red._id, name: "Blue" }, { id: Blue._id, name: "Red" }] })).status, 200);
    assert.equal((await t.call("GET", "/topsells/Featured")).data[0]._id, Red._id);
    assert.equal((await t.call("GET", "/topsells/Flash%20Sale")).data[0]._id, Blue._id);
    // renaming a later namesake leaves the entry with the product it was showing
    const namesake = await t.addProduct({ name: "Blue", productGroupId: "g9" });
    await save({ groupId: "g9", options: [{ id: namesake, name: "Navy" }] });
    assert.equal((await t.call("GET", "/topsells/Featured")).data[0]._id, Red._id);
  });

  it("works with the requests the editor builds", async () => {
    const draft = await web("groupDraft.js");
    const { withSize, withoutSize, optionLabel } = await web("groups.js");
    assert.deepEqual([withSize("Red", "100g"), withSize("Resin 1 kg pack", "1 kg"), withSize("Red 100", "10"), withSize("Red", "")], ["Red 100g", "Resin 1 kg pack", "Red 100 10", "Red"]);
    assert.deepEqual([withoutSize("Red 100g", "100g"), withoutSize("Red (100g", "100g"), withoutSize("Red100g", "100g"), withoutSize("100g", "100g")], ["Red", "Red", "Red100g", "100g"]);
    assert.equal(optionLabel(withoutSize("Alcohol Ink Red 200g", "200g"), "Alcohol Ink"), "Red");

    const first = draft.newRow({ label: "Red", size: "100g", price: "80", quantity: "5", images: ["/uploads/r.webp"] });
    const blank = draft.sharedFrom();
    let res = await t.call("POST", "/products/group/save", ADMIN, draft.saveRequest(undefined, { ...blank, ...SHARED }, [first]));
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const id = res.data.productGroupId;

    const loaded = async () => {
      const { data } = await t.call("GET", `/products/group/${id}`, ADMIN);
      return { shared: draft.sharedFrom(data.mainProduct, data.variants), rows: data.variants.map(draft.savedRow) };
    };
    let { shared, rows } = await loaded();
    assert.deepEqual([rows[0].label, rows[0].size, rows[0].quantity], ["Red", "100g", "5"]);
    assert.deepEqual(draft.saveRequest(id, shared, rows).options, [], "opening and saving changes no option");

    const copy = draft.newRow({ label: "Red", price: "150", images: ["/uploads/r.webp"] });
    assert.match(draft.rowProblem(copy), /Stock/);
    Object.assign(copy, { size: "200g", quantity: "2" });
    assert.equal(draft.rowProblem(copy), "");
    res = await t.call("POST", "/products/group/save", ADMIN, draft.saveRequest(id, shared, [{ ...rows[0], quantity: "9" }, copy]));
    assert.equal(res.status, 200, JSON.stringify(res.data));
    ({ shared, rows } = await loaded());
    assert.deepEqual(rows.map((r: any) => [r.orig.name, r.quantity, r.price]), [["Red 100g", "9", "80"], ["Red 200g", "2", "150"]]);

    // a sale while the screen is open: refused, then the editor takes the new number and keeps other edits
    await t.call("POST", `/singleOrder/${ALICE}`, ALICE, { ...DELIVERY, items: [{ productId: rows[0].id, orderedQuantity: 4 }] });
    const edited = [{ ...rows[0], quantity: "30", price: "85" }, rows[1]];
    assert.equal((await t.call("POST", "/products/group/save", ADMIN, draft.saveRequest(id, shared, edited))).status, 409);
    const rebased = draft.rebase(edited, await members(id));
    assert.deepEqual([rebased[0].quantity, rebased[0].price, rebased[1].quantity], ["5", "85", "2"]);
    assert.match(rebased[0].note, /now 5/);
    assert.equal((await t.call("POST", "/products/group/save", ADMIN, draft.saveRequest(id, shared, rebased))).status, 200);
    assert.deepEqual((await members(id)).map((p) => [p.price, p.quantity]), [[85, 5], [150, 2]]);
  });
});
