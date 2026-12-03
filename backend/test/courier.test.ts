import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { settings, stores } from "../src/pathao.js";
import { fakePathao } from "./fake-pathao.js";
import { ADMIN, ALICE, DELIVERY, start, type Ctx } from "./helpers.js";

let t: Ctx;
let fake: Awaited<ReturnType<typeof fakePathao>>;
before(async () => {
  t = await start();
  fake = await fakePathao();
  Object.assign(process.env, fake.env);
  settings.timeoutMs = 500;
}, { timeout: 180_000 });
after(async () => { fake?.close(); await t?.stop(); });
beforeEach(async () => { await t.reset(); fake.reset(); fake.state.valid.clear(); Object.assign(process.env, fake.env); });

const PARCEL = { name: "Alice Rahman", phone: "+880 1712-345678", address: "House 1, Road 2, Khilgaon, Dhaka", weight: 0.5, quantity: 2, deliveryType: 48, note: "", paid: 0 };
/** An order of 2 x 428 (450 less 5%) + 80 delivery = 936. */
async function order() {
  const product = await t.addProduct({ price: 450, discount: 5 });
  await t.call("POST", `/singleOrder/${ALICE}`, ALICE, { ...DELIVERY, items: [{ productId: product, orderedQuantity: 2 }] });
  return (await t.db.find("orders"))[0]!._id;
}
const saved = async (id: string) => (await t.db.findById("orders", id))!;
const send = (id: string, over: object = {}, as: string | undefined = ADMIN) => t.call("POST", `/admin/orders/${id}/parcel`, as, { ...PARCEL, ...over });
const resolve = (id: string, body: object) => t.call("POST", `/admin/orders/${id}/parcel/resolve`, ADMIN, body);
const confirm = (id: string, extra: object = {}) => t.call("PATCH", `/updateorder/${id}`, ADMIN, { status: "confirmed", ...extra });

describe("courier parcels", () => {
  it("books the parcel, confirms the order and collects total less advance", async () => {
    const id = await order();
    const stats = (await t.call("GET", "/admin/stats", ADMIN)).data;
    const res = await send(id, { paid: 200 });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    const o = await saved(id);
    assert.equal(o.status, "confirmed");
    assert.deepEqual([o.total, o.deliveryFee, o.paid, o.courier!.collect, o.courier!.fee, o.courier!.status, o.courier!.consignmentId, o.courier!.sandbox], [936, 80, 200, 736, 70, "Pending", "DL04120001", true]);
    const p = fake.state.parcels[0];
    assert.deepEqual([p.store_id, p.merchant_order_id, p.recipient_phone, p.amount_to_collect, p.item_type, p.delivery_type, p.item_quantity, p.item_weight], [42, o.orderId, "01712345678", 736, 2, 48, 2, 0.5]);
    assert.ok(!("recipient_city" in p) && !("special_instruction" in p) && Object.values(p).every((v) => v !== null));
    const after = (await t.call("GET", "/admin/stats", ADMIN)).data;
    assert.deepEqual([after.placed, after.delivered], [stats.placed, stats.delivered]);

    fake.state.status = "Pickup Requested";
    assert.equal((await t.call("POST", `/admin/orders/${id}/parcel/refresh`, ADMIN)).data.courier.status, "Pickup Requested");

    const mine = (await t.call("GET", `/orders/${ALICE}`, ALICE)).data[0];
    assert.deepEqual(mine.courier, { consignmentId: "DL04120001", status: "Pickup Requested" });
  });

  it("collects nothing when all is paid, and refuses more than the total", async () => {
    const id = await order();
    const over = await send(id, { paid: 937 });
    assert.equal(over.status, 400);
    assert.equal(fake.state.parcels.length, 0);
    assert.equal((await send(id, { paid: 936 })).status, 200);
    assert.equal(fake.state.parcels[0].amount_to_collect, 0);
  });

  it("checks Pathao's limits before sending", async () => {
    const id = await order();
    for (const bad of [{ name: "Al" }, { phone: "0171234567" }, { phone: "02-9999999" }, { address: "Dhaka" }, { address: "x".repeat(221) }, { weight: 0.4 }, { weight: 10.5 }, { quantity: 0 }, { deliveryType: 24 }, { paid: -1 }, { paid: 1.5 }]) {
      const res = await send(id, bad);
      assert.equal(res.status, 400, JSON.stringify(bad));
    }
    assert.equal(fake.state.parcels.length + fake.state.signIns.length, 0);
    assert.equal((await saved(id)).courier, undefined);
  });

  it("is for managers only", async () => {
    const id = await order();
    assert.equal((await send(id, {}, ALICE)).status, 403);
    assert.equal((await send(id)).status, 200);
    assert.equal((await t.call("POST", `/admin/orders/${id}/parcel`, undefined, PARCEL)).status, 401);
    for (const path of ["resolve", "refresh"]) assert.equal((await t.call("POST", `/admin/orders/${id}/parcel/${path}`, ALICE, { none: true })).status, 403);
    assert.equal((await t.call("GET", "/admin/courier", ALICE)).status, 403);
  });

  it("makes one parcel for a double click", async () => {
    const id = await order();
    fake.state.delayMs = 200;
    const both = await Promise.all([send(id), send(id)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
    assert.equal(fake.state.parcels.length, 1);
    assert.equal((await send(id)).status, 409);
  });

  it("shows Pathao's reason on a refusal and lets the manager try again", async () => {
    const id = await order();
    fake.state.mode = "reject";
    const res = await send(id, { paid: 100 });
    assert.equal(res.status, 422);
    assert.match(res.data.error, /phone number is blocked/);
    const o = await saved(id);
    assert.deepEqual([o.status, o.courier], ["pending", undefined]);
    fake.state.mode = "ok";
    assert.equal((await send(id)).status, 200);
  });

  for (const mode of ["hang", "error"] as const)
    it(`holds the order when the outcome is unknown (${mode})`, async () => {
      const id = await order();
      fake.state.mode = mode;
      const res = await send(id);
      assert.equal(res.status, 409);
      assert.match(res.data.error, /check the Pathao panel/);
      assert.equal((await saved(id)).courier!.state, "check");
      fake.state.mode = "ok";
      assert.equal((await send(id)).status, 409);
      assert.equal((await confirm(id)).status, 409);
      assert.equal((await t.call("DELETE", `/deleteorder/${id}`, ADMIN)).status, 409);
      assert.equal((await t.call("GET", `/orders/${ALICE}`, ALICE)).data[0].courier, undefined);
      assert.equal((await resolve(id, {})).status, 400);

      if (mode === "hang") {
        assert.equal((await resolve(id, { consignmentId: "NOPE999" })).status, 422);
        assert.equal((await resolve(id, { consignmentId: "DL04120001" })).status, 200);
        const o = await saved(id);
        assert.deepEqual([o.status, o.courier!.state, o.courier!.consignmentId, o.courier!.collect], ["confirmed", "sent", "DL04120001", 936]);
        assert.equal(fake.state.parcels.length, 1);
      } else {
        assert.equal((await resolve(id, { none: true })).status, 200);
        assert.equal((await saved(id)).courier, undefined);
        assert.equal((await send(id)).status, 200);
      }
    });

  it("treats a send the server never finished as one to check", async () => {
    const id = await order();
    await t.db.updateById("orders", id, { courier: { state: "sending", attempt: "x", at: new Date().toISOString(), collect: 936, sandbox: true } });
    assert.equal((await resolve(id, { none: true })).status, 409, "still in flight");
    await t.db.updateById("orders", id, { courier: { state: "sending", attempt: "x", at: "2020-01-01T00:00:00Z", collect: 936, sandbox: true } });
    assert.match((await send(id)).data.error, /Check the Pathao panel/);
    assert.equal((await resolve(id, { none: true })).status, 200);
  });

  it("lets a manager step back, never twice and never forgetting a parcel", async () => {
    const id = await order();
    const back = (from: string, extra: object = {}, as = ADMIN) => t.call("POST", `/admin/orders/${id}/back`, as, { from, ...extra });
    assert.equal((await back("pending")).status, 409);
    await send(id, { paid: 100 });
    assert.equal((await back("confirmed", { parcelCancelled: true }, ALICE)).status, 403);
    await t.call("PATCH", `/updateorder/${id}`, ADMIN, { status: "on the way" });
    assert.equal((await back("on the way")).status, 200);
    assert.equal((await back("on the way")).status, 409); // the second tap
    assert.ok((await saved(id)).courier);
    assert.equal((await back("confirmed")).status, 409); // the parcel is still there
    assert.equal((await back("confirmed", { parcelCancelled: true })).status, 200);
    const o = await saved(id);
    assert.deepEqual([o.status, o.courier, o.oldParcels, o.paid, o.total], ["pending", undefined, ["DL04120001"], 100, 936]);
    assert.equal((await send(id)).status, 200);
  });

  it("reuses the token, and renews one Pathao no longer accepts", async () => {
    await send(await order());
    await t.db.pool.query("TRUNCATE orders, parsesproducts");
    await send(await order());
    assert.equal(fake.state.signIns.length, 1);
    fake.state.valid.clear();
    await t.db.pool.query("TRUNCATE orders, parsesproducts");
    assert.equal((await send(await order())).status, 200);
    assert.deepEqual(fake.state.signIns.slice(1), ["refresh_token"]);
    assert.equal(fake.state.parcels.length, 3);
  });

  it("does not hold the order when sign-in fails, and never answers with a secret", async () => {
    const id = await order();
    process.env.PATHAO_CLIENT_ID = "other"; // forget the cached token
    process.env.PATHAO_CLIENT_SECRET = "wrong-secret";
    const res = await send(id);
    assert.equal(res.status, 422);
    assert.doesNotMatch(JSON.stringify(res.data), /wrong-secret|fake-password/);
    assert.equal((await saved(id)).courier, undefined);
  });

  it("lists the pickup stores, even before one is chosen", async () => {
    delete process.env.PATHAO_STORE_ID;
    assert.deepEqual(await stores(), [{ id: 42, name: "Fake Store", active: true }]);
  });

  it("is off, with the missing names only, when not configured", async () => {
    delete process.env.PATHAO_STORE_ID;
    assert.deepEqual((await t.call("GET", "/admin/courier", ADMIN)).data, { enabled: false, sandbox: true, missing: ["PATHAO_STORE_ID"] });
    const id = await order();
    assert.equal((await send(id)).status, 409);
    assert.equal((await confirm(id, { paid: 2000 })).status, 400);
    assert.equal((await confirm(id, { paid: 300 })).status, 200);
    const o = await saved(id);
    assert.deepEqual([o.status, o.paid, o.total], ["confirmed", 300, 936]);
  });
});
