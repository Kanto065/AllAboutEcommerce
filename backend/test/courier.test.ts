import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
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

describe("what the courier reports", () => {
  const simulate = (id: string, event: string, as = ADMIN) => t.call("POST", `/admin/orders/${id}/parcel/simulate`, as, { event: `order.${event.replace(/_/g, "-")}` });
  const restock = (id: string, as = ADMIN) => t.call("POST", `/admin/orders/${id}/parcel/restock`, as);
  const refresh = (id: string) => t.call("POST", `/admin/orders/${id}/parcel/refresh`, ADMIN);
  const events = async (id: string) => (await saved(id)).courier!.timeline?.map((e) => e.event) ?? [];
  const money = async (id: string) => { const o = await saved(id); return [o.total, o.subtotal, o.deliveryFee, o.paid, o.courier!.collect]; };
  const stats = async () => (await t.call("GET", "/admin/stats", ADMIN)).data;
  const stock = async () => (await t.db.find("products"))[0]!.quantity;
  const sentOrder = async () => { const id = await order(); assert.equal((await send(id, { paid: 100 })).status, 200); return id; };
  afterEach(() => { delete process.env.PATHAO_WEBHOOK_SECRET; delete process.env.PATHAO_WEBHOOK_HANDSHAKE; });

  it("translates Pathao's words in one place", async () => {
    const { fromPathao } = await import("../src/courier.js"); // not at the top: it opens the database pool
    const names = ["picked", "at-the-sorting-hub", "in-transit", "received-at-last-mile-hub", "assigned-for-delivery", "delivered", "partial-delivery", "returned", "paid-return", "returned-to-merchant", "delivery-failed", "on-hold"];
    assert.deepEqual(names.map((n) => fromPathao(`order.${n}`)),
      ["picked_up", "in_transit", "in_transit", "out_for_delivery", "out_for_delivery", "delivered", "partial_delivery", "returned", "returned", "returned", "delivery_failed", "on_hold"]);
    assert.deepEqual(["In Transit", "At the Sorting HUB", "Return", "Pending", "order.paid", "order.pickup-requested", "constructor"].map(fromPathao), ["in_transit", "in_transit", "returned", undefined, undefined, undefined, undefined]);
  });

  it("moves the order forward only, ignores repeats and stale news, and leaves money and stock alone", async () => {
    const id = await sentOrder();
    const [before, left] = [await money(id), await stock()];
    const applied = async (event: string) => (await simulate(id, event)).data.applied;
    assert.equal(await applied("picked"), true);
    assert.equal((await saved(id)).status, "on the way");
    assert.equal(await applied("picked"), false);
    assert.equal(await applied("assigned_for_delivery"), true);
    assert.equal(await applied("in_transit"), false, "older");
    assert.equal(await applied("delivery_failed"), true);
    assert.equal((await stats()).todo.attention, 1);
    assert.equal(await applied("picked"), false, "nothing is picked up twice");
    assert.equal(await applied("in_transit"), true, "another attempt");
    assert.equal((await stats()).todo.attention, 0);
    assert.equal(await applied("delivered"), true);
    for (const late of ["returned", "in_transit", "on_hold", "delivered"] as const) assert.equal(await applied(late), false, late);
    assert.equal((await saved(id)).status, "delivered");
    assert.deepEqual(await events(id), ["picked_up", "out_for_delivery", "delivery_failed", "in_transit", "delivered"]);
    assert.deepEqual([await money(id), await stock()], [before, left]);

    // the manager's undo stands: the repeat of an old event does not take it back
    assert.equal((await t.call("POST", `/admin/orders/${id}/back`, ADMIN, { from: "delivered" })).status, 200);
    assert.equal(await applied("delivered"), false);
    assert.equal((await saved(id)).status, "on the way");

    const mine = (await t.call("GET", `/orders/${ALICE}`, ALICE)).data[0].courier;
    assert.deepEqual(Object.keys(mine).sort(), ["consignmentId", "event", "status", "timeline"]);
    assert.deepEqual(Object.keys(mine.timeline[0]).sort(), ["at", "event"]);
  });

  it("puts a returned parcel back in stock exactly once and never counts it as delivered", async () => {
    const id = await sentOrder();
    assert.equal((await restock(id)).status, 409, "not returned");
    await t.call("PATCH", `/updateorder/${id}`, ADMIN, { status: "on the way" });
    await t.call("PATCH", `/updateorder/${id}`, ADMIN, { status: "delivered" });
    assert.equal((await stats()).delivered.value, 856);
    await simulate(id, "returned");
    const [before, left] = [await money(id), await stock()];
    assert.equal((await saved(id)).status, "delivered", "the courier never changes this by itself");
    assert.equal((await stats()).todo.attention, 1);
    assert.deepEqual((await Promise.all([restock(id), restock(id)])).map((r) => r.status).sort(), [200, 409]);
    assert.equal(await stock(), left + 2);
    assert.deepEqual(await money(id), before);
    const s = await stats();
    assert.deepEqual([s.delivered.orders, s.delivered.value, s.profit.estimate, s.best, s.todo.attention, s.todo.onTheWay, s.placed.orders, s.placed.value], [0, 0, 0, [], 0, 0, 1, 856]);
    for (const res of [await t.call("POST", `/admin/orders/${id}/back`, ADMIN, { from: "delivered" }), await t.call("DELETE", `/deleteorder/${id}`, ADMIN), await send(id), await restock(id)]) assert.equal(res.status, 409);
    assert.equal(await stock(), left + 2);
    assert.equal((await t.db.find("parsesproducts")).length, 1);
  });

  it("does not let a shopper receive a returned parcel, or anyone but a manager simulate or restock", async () => {
    const id = await sentOrder();
    for (const [who, status] of [[ALICE, 403], [undefined, 401]] as const) {
      assert.equal((await t.call("POST", `/admin/orders/${id}/parcel/simulate`, who, { event: "delivered" })).status, status);
      assert.equal((await t.call("POST", `/admin/orders/${id}/parcel/restock`, who)).status, status);
    }
    assert.equal((await simulate(id, "teleported")).status, 400);
    await simulate(id, "in_transit");
    await simulate(id, "returned");
    assert.equal((await t.call("PATCH", `/updateorder/${id}`, ALICE, { status: "delivered" })).status, 403);
  });

  it("refuses to simulate on live settings, for a live parcel, or without a parcel", async () => {
    const bare = await order();
    assert.equal((await simulate(bare, "delivered")).status, 409);
    await t.db.pool.query("TRUNCATE orders, parsesproducts");
    const id = await sentOrder();
    process.env.PATHAO_BASE_URL = "https://api-hermes.pathao.com";
    assert.equal((await simulate(id, "delivered")).status, 403);
    delete process.env.PATHAO_BASE_URL;
    assert.equal((await simulate(id, "delivered")).status, 403);
    process.env.PATHAO_BASE_URL = fake.url;
    await t.db.updateById("orders", id, { courier: { ...(await saved(id)).courier, sandbox: false } });
    assert.equal((await simulate(id, "delivered")).status, 409);
    assert.deepEqual([(await saved(id)).status, await events(id)], ["confirmed", []]);
  });

  it("applies what Pathao says on refresh, and says so when it keeps a simulated state", async () => {
    const id = await sentOrder();
    await simulate(id, "in_transit");
    const kept = (await refresh(id)).data;
    assert.match(kept.note, /"Pending".*SIMULATION.*kept/);
    assert.deepEqual([kept.courier.status, kept.courier.event], ["In transit", "in_transit"]);
    fake.state.status = "Delivered";
    assert.equal((await refresh(id)).data.note, undefined);
    assert.deepEqual([(await saved(id)).status, (await saved(id)).courier!.timeline!.at(-1)!.source], ["delivered", "pathao"]);
    fake.state.status = "Pending";
    assert.match((await refresh(id)).data.note, /older/);
    assert.equal((await saved(id)).courier!.status, "Delivered");
  });

  describe("webhook", () => {
    const HELLO = "X-Pathao-Merchant-Webhook-Integration-Secret";
    const LIVE = () => (process.env.PATHAO_BASE_URL = fake.url.replace("courier-api-sandbox", "courier-api-live"));
    const hook = (body: object, headers: Record<string, string> = { "X-PATHAO-Signature": "hook-secret" }) =>
      fetch(`${t.base}/webhooks/pathao`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
    const settled = () => new Promise((r) => setTimeout(r, 300));
    const on = () => { process.env.PATHAO_WEBHOOK_SECRET = "hook-secret"; process.env.PATHAO_WEBHOOK_HANDSHAKE = "panel-value"; };
    const BODY = { consignment_id: "DL04120001", event: "order.delivered", updated_at: "2024-12-27 23:49:43", store_id: 42, collected_amount: 700 };

    it("does not exist without a secret", async () => {
      assert.equal((await hook({ event: "webhook_integration" })).status, 404);
    });

    it("wants the right signature and answers the handshake with the panel's value", async () => {
      on();
      for (const headers of [{}, { "X-PATHAO-Signature": "hook-secreT" }, { [HELLO]: "panel-value" }] as Record<string, string>[]) {
        const res = await hook({ event: "webhook_integration" }, headers);
        assert.deepEqual([res.status, res.headers.get(HELLO)], [401, null]);
      }
      const hello = await hook({ event: "webhook_integration" });
      assert.deepEqual([hello.status, hello.headers.get(HELLO)], [202, "panel-value"]);
      assert.equal((await hook({ event: "store.created" })).headers.get(HELLO), "panel-value");
    });

    it("on live settings only takes it as a signal and applies Pathao's own answer", async () => {
      on();
      const id = await sentOrder();
      const before = await money(id);
      const { orderId } = await saved(id);
      LIVE();
      assert.equal((await hook(BODY)).status, 202);
      await settled();
      assert.deepEqual([await events(id), (await saved(id)).courier!.collected], [[], 700], "Pathao still says Pending");
      fake.state.status = "In Transit";
      await hook(BODY, {});
      await hook({ ...BODY, consignment_id: "NOPE999", merchant_order_id: orderId });
      await settled();
      assert.deepEqual(await events(id), []);
      await hook(BODY);
      await hook(BODY);
      await settled();
      assert.deepEqual([(await saved(id)).status, await events(id), (await saved(id)).courier!.timeline![0]!.source], ["on the way", ["in_transit"], "pathao"]);
      assert.deepEqual(await money(id), before);
    });

    it("on a sandbox server applies the body of a TEST sample, to sandbox parcels only", async () => {
      on();
      const id = await sentOrder();
      const before = await money(id);
      const sample = { consignment_id: "FAKE123", merchant_order_id: (await saved(id)).orderId, event: "order.partial-delivery", collected_amount: "500", reason: "Customer kept one" };
      await hook(sample);
      await settled();
      const c = (await saved(id)).courier!;
      assert.deepEqual([c.event, c.timeline![0]!.source, c.collected, c.courierReason, c.consignmentId], ["partial_delivery", "test", 500, "Customer kept one", "DL04120001"]);
      await hook({ consignment_id: "DL04120001", event: "order.paid", invoice_id: "INV9" });
      await settled();
      assert.equal((await saved(id)).courier!.invoiceId, "INV9");
      assert.deepEqual(await money(id), before);
      const mine = (await t.call("GET", `/orders/${ALICE}`, ALICE)).data[0].courier;
      assert.doesNotMatch(JSON.stringify(mine), /Customer kept|INV9|500|test/);

      await t.db.updateById("orders", id, { courier: { ...c, event: undefined, timeline: [], sandbox: false } });
      await hook(sample);
      await hook({ ...sample, consignment_id: "DL04120001" });
      await settled();
      assert.deepEqual(await events(id), []);
    });
  });
});
