// The manager's dashboard figures. Worked out here, with the same money rules as checkout (money.ts), from
// data that includes old imported orders: lines with no quantity, prices stored as text, orders without a
// subtotal. Nothing damaged is guessed at; it is left out of the money and counted in `skipped`.
import { unitPrice } from "./money";
import type { Order, OrderItem, Product } from "./types";

export const PERIODS = { today: 1, "7d": 7, "30d": 30 } as const;
export type Period = keyof typeof PERIODS;

const DAY = 86_400_000;
const DHAKA = 6 * 3_600_000; // Bangladesh is UTC+6 all year
/** The calendar day in Dhaka, as 2026-03-31. */
export const dhakaDay = (at: number): string => new Date(at + DHAKA).toISOString().slice(0, 10);

const num = (v: unknown): number => (typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN);
const amount = (v: unknown): number => (num(v) >= 0 && Number.isFinite(num(v)) ? num(v) : NaN);

/** A usable order line, or null when its price, discount or quantity cannot be trusted. */
function line(item: OrderItem) {
  const price = amount(item.price);
  const quantity = amount(item.orderedQuantity);
  const discount = item.discount === undefined || item.discount === null || (item.discount as unknown) === "" ? 0 : amount(item.discount);
  if (Number.isNaN(price) || !(quantity > 0) || !(discount <= 100)) return null;
  const unit = unitPrice(price, discount);
  return { productId: String(item.productId), name: String(item.name || "Unnamed item"), quantity, unit, value: unit * quantity };
}

/** What the items of an order came to, without delivery. NaN when it cannot be known. */
function itemValue(order: Order, lines: ReturnType<typeof line>[]): number {
  const stored = amount(order.subtotal);
  if (!Number.isNaN(stored)) return stored;
  const fromTotal = amount(order.total) - amount(order.deliveryFee);
  if (fromTotal >= 0) return fromTotal;
  if (!lines.length || lines.some((l) => !l)) return NaN;
  return lines.reduce((s, l) => s + l!.value, 0);
}

/** What the customer owes for an order, delivery included. NaN when it cannot be known. */
export const orderAmount = (order: Order, items: OrderItem[]): number => itemValue(order, items.map(line)) + (amount(order.deliveryFee) || 0);

/** The courier reported trouble that a manager has not dealt with yet. */
export const needsAttention = ({ courier, status, returnedAt }: Order): boolean =>
  !returnedAt && (courier?.event === "returned" || (status !== "delivered" && ["partial_delivery", "delivery_failed", "on_hold"].includes(courier?.event ?? "")));

export function periodStart(period: Period, now: number): number {
  return Math.floor((now + DHAKA) / DAY) * DAY - DHAKA - (PERIODS[period] - 1) * DAY;
}

export function shopStats(period: Period, now: number, orders: { order: Order; at: number }[], items: OrderItem[], products: Product[]) {
  const from = periodStart(period, now);
  const byOrder = new Map<string, OrderItem[]>();
  for (const i of items) byOrder.set(i.orderId, [...(byOrder.get(i.orderId) || []), i]);
  const byId = new Map(products.map((p) => [p._id, p]));

  const money = () => ({ orders: 0, value: 0, deliveryFees: 0 });
  const placed = money();
  const delivered = money();
  const profit = { estimate: 0, lines: 0, linesWithoutCost: 0 };
  const skipped = { orders: 0, lines: 0 };
  const days = new Map(Array.from({ length: PERIODS[period] }, (_, i) => {
    const day = dhakaDay(from + i * DAY);
    return [day, { day, orders: 0, value: 0, delivered: 0 }];
  }));
  const sellers = new Map<string, { name: string; quantity: number; value: number }>();

  for (const { order, at } of orders) {
    const day = at >= from && at <= now ? days.get(dhakaDay(at)) : undefined;
    if (!day) continue;
    const lines = (byOrder.get(order.orderId) || []).map(line);
    skipped.lines += lines.filter((l) => !l).length;
    const value = itemValue(order, lines);
    const fee = amount(order.deliveryFee) || 0;
    // a returned and restocked order stays among those placed, but is neither delivered nor sold
    const done = order.status === "delivered" && !order.returnedAt;
    for (const total of done ? [placed, delivered] : [placed]) {
      total.orders++;
      total.deliveryFees += fee;
      total.value += value || 0;
    }
    day.orders++;
    day.value += value || 0;
    if (done) day.delivered += value || 0;
    if (Number.isNaN(value)) skipped.orders++;

    for (const l of lines) {
      if (!l || order.returnedAt) continue;
      const product = byId.get(l.productId);
      const seller = sellers.get(l.productId) || { name: product?.name || l.name, quantity: 0, value: 0 };
      seller.quantity += l.quantity;
      seller.value += l.value;
      sellers.set(l.productId, seller);
      if (!done) continue;
      // order lines do not record what the item cost, so this uses the product's cost price as it is today
      const cost = amount(product?.cost);
      if (cost > 0) {
        profit.estimate += (l.unit - cost) * l.quantity;
        profit.lines++;
      } else profit.linesWithoutCost++;
    }
  }

  // stock is counted per product as the product list shows it: options of one product together
  const grouped = new Map<string, number[]>();
  for (const p of products) {
    const key = p.productGroupId || p._id;
    grouped.set(key, [...(grouped.get(key) || []), Number(p.quantity) || 0]);
  }
  const having = (test: (q: number) => boolean) => [...grouped.values()].filter((list) => list.some(test)).length;
  const status = (s: string) => orders.filter((o) => o.order.status === s && !o.order.returnedAt).length;

  const valued = placed.orders - skipped.orders;
  return {
    period,
    from: dhakaDay(from),
    to: dhakaDay(now),
    placed: { ...placed, average: valued ? Math.round(placed.value / valued) : 0 },
    delivered,
    profit,
    skipped,
    days: [...days.values()],
    best: [...sellers.values()].sort((a, b) => b.quantity - a.quantity || b.value - a.value).slice(0, 5),
    todo: { pending: status("pending"), confirmed: status("confirmed"), onTheWay: status("on the way"), attention: orders.filter((o) => needsAttention(o.order)).length, soldOut: having((q) => q < 1), lowStock: having((q) => q > 0 && q < 5) },
  };
}
