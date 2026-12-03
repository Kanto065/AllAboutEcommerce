import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MdExpandMore } from "react-icons/md";
import useAxiosPublic from "../Hooks/useAxiosPublic";
import { Timeline } from "./Courier";
import { Photo, STATUS_LABEL, STATUS_STEPS, StatusBadge, finalPrice, money } from "./ui";

/** The lines of an order, and its total as the shop computes it. `items` is null while loading. */
export function useOrderItems(order) {
  const axiosPublic = useAxiosPublic();
  const { data, isError } = useQuery({ queryKey: ["orderItems", order.orderId], queryFn: async () => (await axiosPublic.get(`/purchasedItems/${order.orderId}`)).data || [] });
  const items = data || (isError ? [] : null);
  const fee = Number(order.deliveryFee) || 0;
  const subtotal = (items || []).reduce((s, i) => s + finalPrice(i) * i.orderedQuantity, 0);
  return { items, fee, sum: subtotal + fee, total: items ? money(subtotal + fee) : "..." };
}

export const orderDate = (order) => (order.orderDate
  ? `${order.orderDate}${order.orderTime ? `, ${order.orderTime}` : ""}`
  : new Date(order.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }));

/** The first item's photo, with how many more there are. */
export function OrderThumb({ items }) {
  if (!items) return <span className="block h-16 w-16 shrink-0 animate-pulse rounded-xl bg-mist" />;
  return (
    <span className="relative shrink-0 self-start">
      <Photo src={items[0]?.images?.[0]} className="h-16 w-16 rounded-xl" />
      {items.length > 1 && <span className="absolute -bottom-1 -right-1 rounded-full bg-ink px-2 text-xs font-bold text-surface ring-2 ring-surface">+{items.length - 1}</span>}
    </span>
  );
}

export const orderSummary = (items) => (items?.length ? `${items[0].name} × ${items[0].orderedQuantity}${items.length > 1 ? ` and ${items.length - 1} more` : ""}` : "");

export function OrderItems({ items, codes = false }) {
  return (
    <ul className="divide-y divide-ink/10">
      {items === null && <li className="h-16 animate-pulse rounded-xl bg-mist" />}
      {items?.map((i) => (
        <li key={i._id} className="flex items-center gap-3 py-2">
          <Photo src={i.images?.[0]} className="h-12 w-12 rounded-lg" />
          <div className="min-w-0 flex-1">
            <Link to={`/products/${i.productId || i.name}`} className="line-clamp-2 font-semibold leading-snug hover:text-wine touch:min-h-11">{i.name}</Link>
            <p className="text-sm text-ink/60">Qty {i.orderedQuantity} × {money(finalPrice(i))}{codes && i.code ? ` · ${i.code}` : ""}</p>
          </div>
          <p className="font-semibold tabular-nums">{money(finalPrice(i) * i.orderedQuantity)}</p>
        </li>
      ))}
    </ul>
  );
}

export function OrderTotals({ fee, total }) {
  return (
    <dl className="space-y-1">
      <div className="flex justify-between gap-4"><dt>Delivery</dt><dd className="tabular-nums">{money(fee)}</dd></div>
      <div className="flex justify-between gap-4 font-display text-xl font-bold"><dt>Total</dt><dd className="tabular-nums">{total}</dd></div>
    </dl>
  );
}

/** One of the shopper's orders: where it is, what is in it, and the details behind one tap. */
export default function OrderCard({ order, children }) {
  const { items, fee, total } = useOrderItems(order);
  const step = STATUS_STEPS.indexOf(order.status);
  return (
    <article className="card overflow-hidden">
      <div className="space-y-4 p-4">
        <header className="flex items-start gap-3">
          <OrderThumb items={items} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-bold leading-snug">Order #{order.orderId}</h2>
            <p className="truncate text-sm">{orderSummary(items)}</p>
            <p className="truncate text-sm text-ink/60">{orderDate(order)}</p>
          </div>
        </header>
        <div className="flex items-center justify-between gap-3">
          <StatusBadge status={order.returnedAt ? "returned" : order.status} />
          <p className="font-display text-2xl font-bold tabular-nums">{total}</p>
        </div>
        <ol className="grid grid-cols-4 gap-1" aria-label="Order progress">
          {STATUS_STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined}>
              <span className={`block h-1.5 rounded-full ${i <= step ? "bg-wine" : "bg-ink/10"}`} />
              <span className={`mt-1 block text-xs leading-tight ${i <= step ? "font-semibold" : "text-ink/45"}`}>{STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
        {order.courier?.consignmentId && (
          <div className="space-y-2 rounded-xl bg-mist p-3 text-sm">
            <p>Pathao parcel <b className="select-text break-all">{order.courier.consignmentId}</b>{!order.courier.event && <span className="block text-ink/70">Courier status: {order.courier.status}</span>}</p>
            <Timeline courier={order.courier} shopper />
          </div>
        )}
        {children}
      </div>
      <details className="group border-t border-ink/10">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold">
          Items and delivery <MdExpandMore aria-hidden="true" className="text-2xl transition group-open:rotate-180" />
        </summary>
        <div className="space-y-3 px-4 pb-4">
          <OrderItems items={items} />
          <address className="rounded-xl bg-mist p-3 text-sm not-italic">
            <b className="block">{order.name}</b>{order.phone}<span className="block text-ink/70">{order.address}</span>
          </address>
          <OrderTotals fee={fee} total={total} />
        </div>
      </details>
    </article>
  );
}
