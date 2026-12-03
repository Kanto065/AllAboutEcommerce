import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { IoSearch } from "react-icons/io5";
import { FaWhatsapp } from "react-icons/fa";
import { MdCall, MdContentCopy, MdListAlt, MdReceiptLong } from "react-icons/md";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { OrderItems, OrderThumb, OrderTotals, orderDate, orderSummary, useOrderItems } from "../../../Components/OrderCard";
import Contact, { whatsapp } from "../../../Components/Contact";
import Dialog, { ask } from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";
import { Chip, Empty, PageHead, STATUS_LABEL, StatusBadge } from "../../../Components/ui";
import ParcelSheet, { ParcelState, Sandbox, held, useCourier } from "./ParcelSheet";
import Invoice from "./Invoice";

// "Confirm order" opens the courier sheet; the later steps happen on the tap
const NEXT = { pending: ["confirmed", "Confirm order"], confirmed: ["on the way", "Send out"], "on the way": ["delivered", "Mark delivered"] };

export default function OrderList({ title, orders, refetch, statuses }) {
  const axiosPublic = useAxiosPublic();
  // the filter lives in the address, so the dashboard and the search can open a filtered list
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "";
  const q = params.get("q") || "";
  const filter = (key, value) => setParams((p) => { value ? p.set(key, value) : p.delete(key); return p; }, { replace: true });
  const [limit, setLimit] = useState(20);
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState(null); // order id
  const [parcel, setParcel] = useState(null); // order id in the confirm sheet
  const [invoice, setInvoice] = useState(null); // order id
  const courier = useCourier();

  const term = q.trim().toLowerCase();
  const list = orders.filter(
    (o) => (!status || o.status === status) && (!term || [o.orderId, o.name, o.phone, o.email].some((v) => String(v || "").toLowerCase().includes(term)))
  );

  const run = async (id, request, done) => {
    setBusy(id);
    try {
      await request();
      await refetch();
      toast.success(done);
    } catch (err) {
      failed(err);
    } finally {
      setBusy("");
    }
  };
  const advance = (o) => held(o) ? setOpen(o._id) : o.status === "pending" ? setParcel(o._id) : run(o._id, () => axiosPublic.patch(`/updateorder/${o._id}`, { status: NEXT[o.status][0] }), "Order updated");
  const remove = async (o) => {
    if (await ask({ title: `Delete order #${o.orderId}?`, text: "The items go back into stock. This cannot be undone.", ok: "Delete order", danger: true })) run(o._id, () => axiosPublic.delete(`/deleteorder/${o._id}`), "Order deleted");
  };
  const byId = (id) => orders.find((o) => o._id === id);
  const shown = byId(open);
  const booking = byId(parcel);
  const billed = byId(invoice);
  const booked = (result) => {
    setParcel(null);
    if (result === "sent") { setOpen(null); setInvoice(booking._id); }
    if (result === "check") setOpen(booking._id);
  };

  return (
    <>
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <PageHead title={title} sub={`${orders.filter((o) => o.status !== "delivered").length} open, ${orders.length} in all`}><Sandbox show={courier?.enabled && courier.sandbox} /></PageHead>
      <div className="mb-3 space-y-2">
        <label className="relative block">
          <IoSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
          <input type="search" enterKeyHint="search" value={q} onChange={(e) => filter("q", e.target.value)} placeholder="Order number, name or phone" aria-label="Find orders" className="field rounded-full pl-11" />
        </label>
        <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <Chip active={!status} onClick={() => filter("status", "")}>All {orders.length}</Chip>
          {statuses.map((s) => <Chip key={s} active={status === s} onClick={() => filter("status", s)}>{STATUS_LABEL[s]} {orders.filter((o) => o.status === s).length}</Chip>)}
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={<MdListAlt />} title="No orders here" action="" />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {list.slice(0, limit).map((o) => <Order key={o._id} order={o} busy={busy === o._id} onOpen={() => setOpen(o._id)} onAdvance={() => advance(o)} />)}
        </div>
      )}
      {list.length > limit && <button type="button" className="btn-line mt-3 w-full" onClick={() => setLimit(limit + 20)}>Show more ({list.length - limit} left)</button>}
      {shown && <Details order={shown} busy={busy === shown._id} onClose={() => setOpen(null)} onAdvance={() => advance(shown)} onDelete={() => { setOpen(null); remove(shown); }}
        refetch={refetch} onSend={() => setParcel(shown._id)} onInvoice={() => setInvoice(shown._id)} />}
      {booking && <ParcelSheet order={booking} refetch={refetch} onClose={booked} />}
      {billed && <Invoice order={billed} onClose={() => setInvoice(null)} />}
    </>
  );
}

// One order in the list: who, what, how much, and the next step under the thumb.
function Order({ order, busy, onOpen, onAdvance }) {
  const { items, total } = useOrderItems(order);
  return (
    <article className="card flex flex-col overflow-hidden">
      <button type="button" onClick={onOpen} aria-label={`Open order ${order.orderId} of ${order.name}`} className="flex flex-1 gap-3 p-3 text-left hover:bg-wine-tint/40">
        <OrderThumb items={items} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <b className="truncate font-display text-lg">{order.name}</b>
            <b className="shrink-0 font-display text-lg tabular-nums">{total}</b>
          </span>
          <span className="block truncate text-sm">{orderSummary(items)}</span>
          <span className="block truncate text-sm text-ink/60">{order.address}</span>
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <StatusBadge status={order.status} />
            <span className="text-xs text-ink/50">#{order.orderId} · {orderDate(order)}</span>
            {held(order) && <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">Check in Pathao panel</span>}
            {order.courier?.consignmentId && <span className="break-all text-xs font-semibold">{order.courier.consignmentId} · {order.courier.status}</span>}
          </span>
        </span>
      </button>
      <div className="flex items-center gap-2 border-t border-ink/10 p-2">
        <a href={`tel:${order.phone}`} aria-label={`Call ${order.name}`} className="icon-btn bg-mist text-xl"><MdCall /></a>
        <a href={whatsapp(order.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${order.name}`} className="icon-btn bg-mist text-xl"><FaWhatsapp /></a>
        {NEXT[order.status]
          ? <button type="button" className="btn-wine ml-auto flex-1 sm:max-w-60" disabled={busy} onClick={onAdvance}>{held(order) ? "Check Pathao parcel" : NEXT[order.status][1]}</button>
          : <button type="button" className="btn-line ml-auto text-sm" onClick={onOpen}>Details</button>}
      </div>
    </article>
  );
}

function Details({ order, busy, onClose, onAdvance, onDelete, refetch, onSend, onInvoice }) {
  const { items, fee, total, sum } = useOrderItems(order);
  // everything a courier booking asks for, ready to paste
  const copy = () => navigator.clipboard.writeText([order.name, order.phone, order.address, `Cash to collect: ${total}`].join("\n"))
    .then(() => toast.success("Copied"), () => toast.error("Could not copy"));
  return (
    <Dialog title={`Order #${order.orderId}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2"><StatusBadge status={order.status} /><span className="text-sm text-ink/60">{orderDate(order)}</span></div>
        <section aria-label="Customer" className="space-y-3 rounded-2xl bg-mist p-3">
          <div className="flex items-start gap-2">
            <address className="min-w-0 flex-1 break-words not-italic"><b className="block">{order.name}</b>{order.phone}<span className="block text-sm text-ink/70">{order.address}</span></address>
            <button type="button" onClick={copy} aria-label="Copy delivery details" className="icon-btn bg-white text-xl"><MdContentCopy /></button>
          </div>
          <Contact name={order.name} phone={order.phone} />
        </section>
        <OrderItems items={items} codes />
        <OrderTotals fee={fee} total={total} />
        <ParcelState order={order} total={sum} refetch={refetch} onSend={onSend} />
        <button type="button" className="btn-line w-full" onClick={onInvoice}><MdReceiptLong aria-hidden="true" className="text-xl" />Invoice</button>
        <div className="sticky bottom-0 -mx-5 -mb-5 flex gap-2 border-t border-ink/10 bg-white px-5 py-3">
          {order.status === "pending" && !order.courier && <button type="button" className="btn-line text-red-600" disabled={busy} onClick={onDelete}>Delete order</button>}
          {NEXT[order.status] && !held(order)
            ? <button type="button" className="btn-wine flex-1" disabled={busy} onClick={onAdvance}>{NEXT[order.status][1]}</button>
            : <form method="dialog" className="flex-1"><button className="btn-line w-full">Close</button></form>}
        </div>
      </div>
    </Dialog>
  );
}
