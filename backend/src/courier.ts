// Courier parcels for orders. The one rule: an order never gets a second parcel by accident. "sending" is
// saved under a row lock before Pathao is called; if the outcome cannot be known the order stays held as
// "check" until a manager says what the Pathao panel shows.
import type { Express } from "express";
import type { PoolClient } from "pg";
import { requireAdmin } from "./auth";
import * as db from "./db";
import * as pathao from "./pathao";
import * as schema from "./schemas";
import { orderAmount } from "./stats";
import { httpError, parse } from "./http";
import type { Courier, Order } from "./types";

const now = () => new Date().toISOString();

/** Still "sending" long after any call would have ended: the server stopped in the middle. */
const abandoned = (c: Courier) => c.state === "sending" && Date.now() - Date.parse(c.at) > 3 * pathao.settings.timeoutMs + 60_000;
export const unresolved = (order: Order) => order.courier?.state === "sending" || order.courier?.state === "check";

/** What a shopper may see about the courier: no fees, notes or internal state. */
export const forShopper = ({ courier, ...order }: Order) =>
  ({ ...order, oldParcels: undefined, ...(courier?.state === "sent" && { courier: { consignmentId: courier.consignmentId, status: courier.status } }) });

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

export function courierRoutes(app: Express) {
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
    let info: Awaited<ReturnType<typeof pathao.parcelInfo>> | undefined;
    try {
      info = await pathao.parcelInfo(id);
    } catch (err) {
      throw httpError(422, `Could not get the status: ${(err as Error).message}`);
    }
    const courier: Courier = { ...order.courier!, status: info.status, invoiceId: info.invoiceId, statusAt: now() };
    await db.update("orders", "id = $1 AND doc->'courier'->>'consignmentId' = $2", [order._id, id], { courier });
    res.send({ courier });
  });
}
