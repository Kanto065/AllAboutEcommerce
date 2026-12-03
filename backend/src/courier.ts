// Courier parcels for orders. The one rule: an order never gets a second parcel by accident. "sending" is
// saved under a row lock before Pathao is called; if the outcome cannot be known the order stays held as
// "check" until a manager says what the Pathao panel shows.
import { createHash, timingSafeEqual } from "node:crypto";
import type { Express } from "express";
import type { PoolClient } from "pg";
import type { z } from "zod";
import { requireAdmin } from "./auth";
import * as db from "./db";
import * as pathao from "./pathao";
import * as schema from "./schemas";
import { orderAmount } from "./stats";
import { httpError, parse } from "./http";
import type { Courier, CourierEvent, CourierSource, Order } from "./types";

const now = () => new Date().toISOString();

/** Still "sending" long after any call would have ended: the server stopped in the middle. */
const abandoned = (c: Courier) => c.state === "sending" && Date.now() - Date.parse(c.at) > 3 * pathao.settings.timeoutMs + 60_000;
export const unresolved = (order: Order) => order.courier?.state === "sending" || order.courier?.state === "check";

/** What a shopper may see about the courier: no fees, notes, sources or internal state. */
export const forShopper = ({ courier, ...order }: Order) =>
  ({ ...order, oldParcels: undefined, ...(courier?.state === "sent" && { courier: { consignmentId: courier.consignmentId, status: courier.status, event: courier.event, timeline: courier.timeline?.map(({ event, at }) => ({ event, at })) } }) });

const save = (id: string, patch: object, c?: PoolClient) => db.updateById("orders", id, patch, c);
const dropCourier = (id: string, c?: PoolClient) => (c ?? db.pool).query("UPDATE orders SET doc = doc - 'courier' WHERE id = $1", [id]);

async function locked(c: PoolClient, id: unknown) {
  const order = await db.findById("orders", id, c, "FOR UPDATE");
  if (!order) throw httpError(404, "Order not found");
  return order;
}

/** Runs `change` only while the order still holds this very attempt. */
const whileAttempt = (id: string, attempt: string, change: (order: Order, c: PoolClient) => Promise<unknown>) =>
  db.transaction(async (c) => {
    const order = await locked(c, id);
    if (order.courier?.attempt === attempt) await change(order, c);
  });

const sent = (order: Order, courier: Courier) => ({ courier, ...(order.status === "pending" && { status: "confirmed" }) });

// ---------------------------------------------------------------- what the courier reports

// The one place that translates Pathao's words, as letters only. The webhook event names ("order.in-transit")
// are from Pathao's merchant panel docs; that the status endpoint's order_status texts read the same way is
// UNVERIFIED. Events not listed (created, pickup requested, paid, return on its way...) move nothing.
const PATHAO_WORDS: Record<string, CourierEvent> = {
  picked: "picked_up", pickedup: "picked_up",
  atthesortinghub: "in_transit", intransit: "in_transit",
  receivedatlastmilehub: "out_for_delivery", assignedfordelivery: "out_for_delivery",
  delivered: "delivered",
  partialdelivery: "partial_delivery",
  onhold: "on_hold",
  deliveryfailed: "delivery_failed",
  return: "returned", returned: "returned", paidreturn: "returned", returnedtomerchant: "returned",
};
export const fromPathao = (words: string): CourierEvent | undefined => {
  const key = words.toLowerCase().replace(/^order\./, "").replace(/[^a-z]/g, "");
  return Object.hasOwn(PATHAO_WORDS, key) ? PATHAO_WORDS[key] : undefined;
};

const LABEL: Record<CourierEvent, string> = {
  picked_up: "Picked up", in_transit: "In transit", out_for_delivery: "At hub / out for delivery", delivered: "Delivered",
  partial_delivery: "Partial delivery", on_hold: "On hold", delivery_failed: "Delivery failed", returned: "Returned",
};
const FINAL: CourierEvent[] = ["delivered", "partial_delivery", "returned"];
const PROGRESS: CourierEvent[] = ["picked_up", "in_transit", "out_for_delivery"];
const isFinal = (c: Courier) => !!c.event && FINAL.includes(c.event);
/** The latest news is pretend: from the simulator or Pathao's TEST button. */
const isPretend = (c: Courier) => (c.timeline?.at(-1)?.source ?? "pathao") !== "pathao";

/**
 * The one way a courier event reaches an order; call it with the order row locked. null means nothing new: a
 * repeat, an update older than what is recorded, or anything after a final state. Money and stock are never touched.
 */
export function courierEvent(order: Order, event: CourierEvent, source: CourierSource, status = LABEL[event]): Pick<Order, "courier" | "status"> | null {
  const courier = order.courier;
  if (courier?.state !== "sent" || courier.event === event || isFinal(courier)) return null;
  const rank = PROGRESS.indexOf(event);
  if (rank >= 0) {
    const furthest = Math.max(-1, ...(courier.timeline ?? []).map((e) => PROGRESS.indexOf(e.event)));
    // going back is only believable as another attempt after a hold or a failure, and nothing is picked up twice
    const retry = rank > 0 && (courier.event === "on_hold" || courier.event === "delivery_failed");
    if (rank < furthest && !retry) return null;
  }
  const at = now();
  return {
    courier: { ...courier, event, status, statusAt: at, timeline: [...(courier.timeline ?? []), { event, at, source }] },
    status: event === "delivered" ? "delivered" : rank >= 0 && order.status === "confirmed" ? "on the way" : order.status,
  };
}

type Extras = Pick<Courier, "invoiceId" | "collected" | "courierReason">;
const extrasOf = (body: z.output<typeof schema.webhook>): Extras => ({
  ...(body.invoice_id && { invoiceId: body.invoice_id }),
  ...(body.collected_amount !== undefined && { collected: body.collected_amount }),
  ...(body.reason && { courierReason: body.reason }),
});

/**
 * Records what Pathao answered ("pathao") or, on a sandbox server, what a webhook body said ("test").
 * `words` is its status text or event name. `note` says why it changed no state.
 */
const record = (id: string, consignmentId: string, source: "pathao" | "test", words: string, extras: Extras) =>
  db.transaction(async (c) => {
    const order = await locked(c, id);
    const courier = order.courier;
    if (courier?.consignmentId !== consignmentId) throw httpError(409, "The parcel of this order changed. Reload and try again.");
    const seen = { ...extras, statusAt: now() };
    const event = fromPathao(words);
    const change = event && courierEvent(order, event, source, source === "pathao" ? words : undefined);
    if (change) {
      const next: Courier = { ...change.courier!, ...seen };
      await save(id, { ...change, courier: next }, c);
      return { courier: next, note: undefined };
    }
    // words we have no event for are shown as they are, but never over a final or a pretend state
    const take = source === "pathao" && !event && !isFinal(courier) && !isPretend(courier);
    const next: Courier = { ...courier, ...seen, ...(take && { status: words }) };
    await save(id, { courier: next }, c);
    const note = take || (event && event === courier.event) ? undefined
      : isPretend(courier) ? `Pathao answers "${words}". The SIMULATION on this parcel is kept.`
      : `Pathao answers "${words}", which is older than what is recorded. Nothing was changed.`;
    return { courier: next, note };
  });

const ask = async (id: string, consignmentId: string, extras: Extras = {}, merchantOrderId?: string) => {
  const info = await pathao.parcelInfo(consignmentId);
  if (merchantOrderId && info.merchantOrderId && info.merchantOrderId !== merchantOrderId) return null;
  return record(id, consignmentId, "pathao", info.status, { ...extras, ...(info.invoiceId && { invoiceId: info.invoiceId }) });
};

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
const HANDSHAKE = "X-Pathao-Merchant-Webhook-Integration-Secret";

/**
 * A correctly signed webhook about an order. On live settings it is only a signal: Pathao is asked again and
 * only its answer moves the order. A sandbox server believes the body, for sandbox parcels only.
 */
async function signalled(body: z.output<typeof schema.webhook>) {
  const config = pathao.status();
  if (!config.enabled || !body.event?.startsWith("order.")) return;
  const find = (where: string, value: string) =>
    db.findOne("orders", `doc->'courier'->>'state' = 'sent' AND ${where} = $1${config.sandbox ? " AND doc->'courier'->>'sandbox' = 'true'" : ""}`, [value]);
  let order = body.consignment_id ? await find("doc->'courier'->>'consignmentId'", body.consignment_id) : null;
  // the TEST button invents a consignment id, so there the order id will do
  if (!order && config.sandbox && body.merchant_order_id) order = await find("doc->>'orderId'", body.merchant_order_id);
  if (!order) return;
  const id = order.courier!.consignmentId!;
  if (config.sandbox) await record(order._id, id, "test", body.event, extrasOf(body));
  else await ask(order._id, id, extrasOf(body), order.orderId);
}

export function courierRoutes(app: Express) {
  // Pathao's webhook, as its merchant panel describes it. Off without PATHAO_WEBHOOK_SECRET.
  app.post("/webhooks/pathao", (req, res) => {
    const secret = process.env.PATHAO_WEBHOOK_SECRET?.trim();
    if (!secret) return void res.sendStatus(404);
    if (!same(req.get("X-PATHAO-Signature") ?? "", secret)) return void res.sendStatus(401);
    const handshake = process.env.PATHAO_WEBHOOK_HANDSHAKE?.trim(); // a fixed value the panel shows; not our secret
    if (handshake) res.set(HANDSHAKE, handshake); // on every reply: the panel deletes a webhook whose test replies lack it
    res.sendStatus(202); // within 10 seconds, so before asking Pathao, which can take longer
    // ponytail: a signal lost to a restart or a failed call is not retried; "Refresh courier status" recovers it
    const body = schema.webhook.safeParse(req.body).data;
    if (body) signalled(body).catch((err) => console.error("Pathao webhook:", (err as Error).message));
  });

  // Pretend courier updates, for trying the shop against Pathao's sandbox, whose parcels never move.
  app.post("/admin/orders/:id/parcel/simulate", requireAdmin, async (req, res) => {
    const config = pathao.status();
    if (!config.enabled || !config.sandbox) throw httpError(403, "Simulation only works while the server uses the Pathao sandbox");
    const event = fromPathao(parse(schema.parcelSimulate, req.body).event);
    if (!event) throw httpError(400, "event: this Pathao event moves nothing");
    res.send(await db.transaction(async (c) => {
      const order = await locked(c, req.params.id);
      if (order.courier?.state !== "sent" || order.courier.sandbox !== true) throw httpError(409, "Only a sandbox parcel can be simulated");
      const change = courierEvent(order, event, "simulated");
      if (change) await save(order._id, change, c);
      return { applied: !!change };
    }));
  });

  // The goods of a returned parcel are back on the shelf. Once only; the order and its lines are kept.
  app.post("/admin/orders/:id/parcel/restock", requireAdmin, async (req, res) => {
    await db.transaction(async (c) => {
      const order = await locked(c, req.params.id);
      if (order.courier?.event !== "returned") throw httpError(409, "Only a returned parcel can be put back in stock");
      if (order.returnedAt) throw httpError(409, "These items are already back in stock");
      const items = await db.find("parsesproducts", "doc->>'orderId' = $1", [order.orderId], "ORDER BY doc->>'productId'", c);
      for (const item of items) await db.adjustStock(item.productId, Number(item.orderedQuantity) || 0, c);
      await save(order._id, { returnedAt: now() }, c);
    });
    res.send({ ok: true });
  });

  app.get("/admin/courier", requireAdmin, (_req, res) => void res.send(pathao.status()));

  app.post("/admin/orders/:id/parcel", requireAdmin, async (req, res) => {
    const config = pathao.status();
    if (!config.enabled) throw httpError(409, "Pathao is not set up on this server");
    const input = parse(schema.parcel, req.body);
    const attempt = db.newId();

    const { id, parcel, courier } = await db.transaction(async (c) => {
      const order = await locked(c, req.params.id);
      if (order.courier?.state === "sent") throw httpError(409, `This order already has parcel ${order.courier.consignmentId}`);
      if (order.courier) throw httpError(409, order.courier.state === "check" || abandoned(order.courier) ? "Check the Pathao panel for this order first" : "This order is already being sent to Pathao");
      if (order.status !== "pending" && order.status !== "confirmed") throw httpError(409, `An order that is "${order.status}" cannot be sent to the courier`);
      const items = await db.find("parsesproducts", "doc->>'orderId' = $1", [order.orderId], "ORDER BY created_at", c);
      const total = orderAmount(order, items);
      if (!Number.isFinite(total)) throw httpError(409, "The total of this order cannot be worked out, so book it in the Pathao panel");
      if (input.paid > total) throw httpError(400, `paid: cannot be more than the order total (${total})`);
      const courier: Courier = { state: "sending", attempt, at: now(), collect: Math.round(total) - input.paid, sandbox: config.sandbox };
      await save(order._id, { courier, paid: input.paid }, c);
      const parcel: pathao.Parcel = {
        merchant_order_id: order.orderId,
        recipient_name: input.name,
        recipient_phone: input.phone,
        recipient_address: input.address,
        delivery_type: input.deliveryType,
        item_quantity: input.quantity,
        item_weight: input.weight,
        item_description: items.map((i) => `${i.name} x ${i.orderedQuantity}`).join(", ").slice(0, 250) || undefined,
        special_instruction: input.note || undefined,
        amount_to_collect: courier.collect,
      };
      return { id: order._id, parcel, courier };
    });

    let made;
    try {
      made = await pathao.createParcel(parcel);
    } catch (err) {
      const unknown = !(err instanceof pathao.PathaoError) || err.unknown;
      const reason = err instanceof pathao.PathaoError ? err.message : "Something went wrong while talking to Pathao";
      await whileAttempt(id, attempt, (_o, c) => (unknown ? save(id, { courier: { ...courier, state: "check", reason } }, c) : dropCourier(id, c)));
      // 4xx on purpose: the error handler hides the text of 5xx answers
      if (unknown) throw httpError(409, `${reason}. The parcel may or may not exist: check the Pathao panel before sending again.`);
      throw httpError(422, `Pathao refused the parcel: ${reason}`);
    }
    const done: Courier = { ...courier, state: "sent", consignmentId: made.consignmentId, status: made.status, fee: made.fee, statusAt: now() };
    await whileAttempt(id, attempt, (order, c) => save(id, sent(order, done), c));
    res.send({ courier: done });
  });

  // The manager looked in the Pathao panel: either the parcel is there (its consignment id) or it is not.
  app.post("/admin/orders/:id/parcel/resolve", requireAdmin, async (req, res) => {
    const input = parse(schema.parcelResolve, req.body);
    const held = (order: Order) => {
      const c = order.courier;
      if (!c || !(c.state === "check" || abandoned(c))) throw httpError(409, "This order has nothing to sort out");
      return c;
    };
    const before = await db.findById("orders", req.params.id);
    if (!before) throw httpError(404, "Order not found");
    held(before);

    let info: Awaited<ReturnType<typeof pathao.parcelInfo>> | undefined;
    if (input.consignmentId) {
      try {
        info = await pathao.parcelInfo(input.consignmentId);
      } catch (err) {
        if ((err as pathao.PathaoError).code === 404) throw httpError(422, "Pathao does not know that consignment id");
        // Pathao cannot be asked right now: take the manager's word, the status can be refreshed later
      }
      if (info?.merchantOrderId && info.merchantOrderId !== before.orderId) throw httpError(422, `That parcel belongs to order ${info.merchantOrderId}`);
    }
    await db.transaction(async (c) => {
      const order = await locked(c, req.params.id);
      const courier = held(order);
      if (!input.consignmentId) return void (await dropCourier(order._id, c));
      const { reason, ...rest } = courier;
      await save(order._id, sent(order, { ...rest, state: "sent", consignmentId: input.consignmentId, status: info?.status ?? "Unknown", invoiceId: info?.invoiceId, statusAt: now() }), c);
    });
    res.send({ ok: true });
  });

  app.post("/admin/orders/:id/parcel/refresh", requireAdmin, async (req, res) => {
    const order = await db.findById("orders", req.params.id);
    const id = order?.courier?.consignmentId;
    if (!order || !id) throw httpError(404, "This order has no parcel");
    if (!pathao.status().enabled) throw httpError(409, "Pathao is not set up on this server");
    let result;
    try {
      result = await ask(order._id, id);
    } catch (err) {
      if ((err as { status?: number }).status) throw err;
      throw httpError(422, `Could not get the status: ${(err as Error).message}`);
    }
    res.send(result);
  });
}
