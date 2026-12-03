import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { dhakaDay, periodStart } from "../src/stats.js";
import { ADMIN, ALICE, start, type Ctx } from "./helpers.js";

let t: Ctx;
before(async () => { t = await start(); }, { timeout: 180_000 });
after(async () => { await t?.stop(); });
beforeEach(async () => { await t.reset(); });

const stats = async (period: string, as = ADMIN) => t.call("GET", `/admin/stats?period=${period}`, as);
let n = 0;
async function order(at: number, status: string, over: Record<string, unknown>, lines: Record<string, unknown>[]) {
  const orderId = `o${++n}`;
  await t.db.insert("orders", { orderId, email: ALICE, status, deliveryFee: 80, createdAt: new Date(at).toISOString(), ...over });
  for (const l of lines) await t.db.insert("parsesproducts", { orderId, name: "Line", ...l });
}

describe("dashboard days are Dhaka days", () => {
  it("starts a day at Dhaka midnight, which is 18:00 UTC the evening before", () => {
    const now = Date.parse("2026-03-10T17:59:00Z"); // still the 10th in Dhaka (23:59)
    assert.equal(dhakaDay(now), "2026-03-10");
    assert.equal(dhakaDay(now + 60_000), "2026-03-11");
    assert.equal(new Date(periodStart("today", now)).toISOString(), "2026-03-09T18:00:00.000Z");
    assert.equal(new Date(periodStart("7d", now)).toISOString(), "2026-03-03T18:00:00.000Z");
    assert.equal(dhakaDay(periodStart("30d", now)), "2026-02-09");
  });
});

describe("GET /admin/stats", () => {
  it("is for managers only", async () => {
    assert.equal((await stats("today", "")).status, 401);
    assert.equal((await stats("today", ALICE)).status, 403);
    assert.equal((await stats("year")).status, 400);
    assert.equal((await stats("today")).status, 200);
  });

  it("adds up exact figures, leaves damaged data out and says how much", async () => {
    const midnight = periodStart("today", Date.now());
    const now = midnight + 1; // inside today whatever the time is
    const resin = await t.addProduct({ name: "Resin", cost: 300, quantity: 0 });
    const ink = await t.addProduct({ name: "Ink", cost: 0, quantity: 3, productGroupId: "g" });
    await t.addProduct({ name: "Ink 2", quantity: 0, productGroupId: "g" });
    await t.addProduct({ name: "Leaf", quantity: 50 });

    // delivered today: 2 x 428 (450 less 5%) + 1 x 77, stored subtotal
    await order(now, "delivered", { subtotal: 933, total: 1013 }, [
      { productId: resin, price: 450, discount: 5, orderedQuantity: 2 },
      { productId: ink, price: 85, discount: 10, orderedQuantity: 1 },
    ]);
    // pending today, old shape: no subtotal, price as text
    await order(now, "pending", { deliveryFee: 150 }, [{ productId: ink, price: "80", orderedQuantity: 3 }]);
    // confirmed today and damaged: a null quantity and no subtotal, so its value cannot be known
    await order(now, "confirmed", {}, [{ productId: resin, price: 450, orderedQuantity: null }, { productId: ink, price: 85, orderedQuantity: 1 }]);
    // delivered today with a stored total but a broken line
    await order(now, "delivered", { total: 580, deliveryFee: "80" }, [{ productId: resin, price: "abc", orderedQuantity: 1 }]);
    // one millisecond before Dhaka midnight: yesterday
    await order(midnight - 1, "delivered", { subtotal: 1000 }, [{ productId: resin, price: 500, orderedQuantity: 2 }]);
    // outside 7 days, inside 30
    await order(midnight - 6 * 86_400_000 - 1, "on the way", { subtotal: 70 }, []);

    const today = (await stats("today")).data;
    assert.deepEqual(today.placed, { orders: 4, value: 933 + 240 + 500, deliveryFees: 80 + 150 + 80 + 80, average: Math.round(1673 / 3) });
    assert.deepEqual(today.delivered, { orders: 2, value: 1433, deliveryFees: 160 });
    assert.deepEqual(today.skipped, { orders: 1, lines: 2 });
    // resin: (428 - 300) x 2; ink has no cost
    assert.deepEqual(today.profit, { estimate: 256, lines: 1, linesWithoutCost: 1 });
    assert.deepEqual(today.best, [{ name: "Ink", quantity: 5, value: 77 + 240 + 85 }, { name: "Resin", quantity: 2, value: 856 }]);
    assert.deepEqual(today.days, [{ day: dhakaDay(Date.now()), orders: 4, value: 1673, delivered: 1433 }]);
    assert.deepEqual(today.todo, { pending: 1, confirmed: 1, onTheWay: 1, attention: 0, soldOut: 2, lowStock: 1 });

    const week = (await stats("7d")).data;
    assert.equal(week.days.length, 7);
    assert.deepEqual([week.placed.orders, week.placed.value, week.delivered.value], [5, 2673, 2433]);
    assert.deepEqual(week.days[5], { day: dhakaDay(midnight - 1), orders: 1, value: 1000, delivered: 1000 });
    assert.deepEqual(week.profit, { estimate: 256 + 400, lines: 2, linesWithoutCost: 1 });

    const month = (await stats("30d")).data;
    assert.deepEqual([month.days.length, month.placed.orders, month.placed.value], [30, 6, 2743]);
  });

  it("counts a real order the way checkout priced it", async () => {
    const id = await t.addProduct({ name: "UV", price: 450, discount: 5, cost: 300, quantity: 10 });
    await t.call("POST", `/singleOrder/${ALICE}`, ALICE, { name: "A", phone: "01712345678", address: "Dhaka", deliveryFee: 150, items: [{ productId: id, orderedQuantity: 2 }] });
    const { data } = await stats("today");
    assert.deepEqual([data.placed.value, data.placed.deliveryFees, data.delivered.value, data.todo.pending], [856, 150, 0, 1]);
  });
});

describe("quick stock and price edit", () => {
  it("refuses a stock number typed over an old screen", async () => {
    const id = await t.addProduct({ quantity: 5 });
    await t.db.adjustStock(id, -2);
    const stale = await t.call("PATCH", `/updateProduct/${id}`, ADMIN, { price: 120, quantity: 40, stockSeen: 5 });
    assert.equal(stale.status, 409);
    assert.equal(await t.stockOf(id), 3);
    assert.equal((await t.db.findById("products", id))!.price, 100);
    assert.equal((await t.call("PATCH", `/updateProduct/${id}`, ADMIN, { price: 120, quantity: 40, stockSeen: 3 })).status, 200);
    assert.equal(await t.stockOf(id), 40);
    assert.equal((await t.call("PATCH", `/updateProduct/${id}`, ALICE, { quantity: 1, stockSeen: 40 })).status, 403);
  });
});
