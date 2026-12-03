import { thumb } from "../img";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAxiosPublic from "../Hooks/useAxiosPublic";
import { STATUS_LABEL, STATUS_STEPS, StatusBadge, finalPrice, money } from "./ui";

// One order: progress, items, delivery details and whatever actions the page passes in.
export default function OrderCard({ order, admin = false, children }) {
  const axiosPublic = useAxiosPublic();
  const [items, setItems] = useState(null);

  useEffect(() => {
    axiosPublic.get(`/purchasedItems/${order.orderId}`).then((r) => setItems(r.data || [])).catch(() => setItems([]));
  }, [order.orderId, axiosPublic]);

  const subtotal = (items || []).reduce((s, i) => s + finalPrice(i) * i.orderedQuantity, 0);
  const fee = Number(order.deliveryFee) || 0;
  const step = STATUS_STEPS.indexOf(order.status);
  const date = order.orderDate
    ? `${order.orderDate}${order.orderTime ? `, ${order.orderTime}` : ""}`
    : new Date(order.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <article className="card space-y-4 p-4 md:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold">Order #{order.orderId}</h2>
          <p className="text-sm text-ink/60">{date}</p>
        </div>
        <StatusBadge status={order.status} />
      </header>
      {!admin && (
        <ol className="grid grid-cols-4 gap-1" aria-label="Order progress">
          {STATUS_STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined}>
              <span className={`block h-1.5 rounded-full ${i <= step ? "bg-wine" : "bg-ink/10"}`} />
              <span className={`mt-1 block text-xs ${i <= step ? "font-semibold" : "text-ink/45"}`}>{STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}
      <ul className="divide-y divide-ink/10">
        {items === null && <li className="h-16 animate-pulse rounded-xl bg-mist" />}
        {items?.map((i) => (
          <li key={i._id} className="flex items-center gap-3 py-2">
            <img src={thumb(i.images?.[0])} alt="" loading="lazy" className="h-14 w-14 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <Link to={`/products/${i.productId || i.name}`} className="line-clamp-2 font-semibold hover:text-wine touch:min-h-11">{i.name}</Link>
              <p className="text-sm text-ink/60">Qty {i.orderedQuantity}{admin && i.code ? ` · ${i.code}` : ""}</p>
            </div>
            <p className="font-semibold">{money(finalPrice(i) * i.orderedQuantity)}</p>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 border-t border-ink/10 pt-3 sm:grid-cols-2">
        <address className="text-sm not-italic">
          <span className="block font-semibold">{order.name}</span>
          <a href={`tel:${order.phone}`} className="block text-resin underline touch:flex touch:min-h-11 touch:items-center">{order.phone}</a>
          <span className="block text-ink/70">{order.address}</span>
        </address>
        <dl className="text-sm sm:text-right">
          <div className="flex justify-between gap-4 sm:justify-end"><dt>Delivery</dt><dd>{money(fee)}</dd></div>
          <div className="flex justify-between gap-4 font-display text-xl font-bold sm:justify-end"><dt>Total</dt><dd>{items ? money(subtotal + fee) : "..."}</dd></div>
        </dl>
      </div>
      {children && <div className="flex flex-wrap justify-end gap-2">{children}</div>}
    </article>
  );
}
