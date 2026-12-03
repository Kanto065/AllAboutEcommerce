// The courier side of an order: the "Confirm order" sheet that books a Pathao parcel, and the parcel's state.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { MdCheckCircle, MdLocalShipping, MdRefresh } from "react-icons/md";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import Dialog, { ask } from "../../../Components/Dialog";
import { useOrderItems } from "../../../Components/OrderCard";
import { enterBlurs } from "../../../Components/forms";
import { failed } from "../../../Components/notify";
import { money } from "../../../Components/ui";
import { COURIER_EVENTS, Timeline, eventLabel, needsAttention, pretend } from "../../../Components/Courier";

export function useCourier() {
  const axiosPublic = useAxiosPublic();
  return useQuery({ queryKey: ["courier"], queryFn: async () => (await axiosPublic.get("/admin/courier")).data }).data;
}

export const Sandbox = ({ show }) => show ? <span className="inline-block rounded-md border-2 border-dashed border-amber-500 bg-amber-100 px-2 py-0.5 text-xs font-extrabold tracking-widest text-amber-900">SANDBOX</span> : null;

export const held = (order) => order.courier?.state === "check" || order.courier?.state === "sending";

// the same cleaning and limits as the server (backend/src/schemas.ts), so mistakes show before anything is sent
const mobile = (v) => String(v || "").replace(/[\s()-]/g, "").replace(/^\+?88(?=01)/, "");
function check(f, total) {
  const length = (v, min, max) => (v.trim().length < min || v.trim().length > max) && `Needs ${min} to ${max} characters (now ${v.trim().length}).`;
  const paid = Number(f.paid || 0);
  return Object.fromEntries(Object.entries({
    name: length(f.name, 3, 100),
    phone: !/^01\d{9}$/.test(mobile(f.phone)) && "Needs an 11 digit mobile number, like 01712345678.",
    address: length(f.address, 10, 220),
    weight: !(Number(f.weight) >= 0.5 && Number(f.weight) <= 10) && "Pathao takes 0.5 to 10 kg.",
    quantity: !(Number.isInteger(Number(f.quantity)) && f.quantity >= 1 && f.quantity <= 1000) && "Needs a whole number from 1 to 1000.",
    paid: !(Number.isInteger(paid) && paid >= 0 && paid <= total) && `Whole taka from 0 to ${money(total)}.`,
  }).filter(([, message]) => message));
}

/** onClose("sent") after a parcel was made, ("check") when nobody knows whether it was. */
export default function ParcelSheet({ order, refetch, onClose }) {
  const config = useCourier();
  const { items, sum } = useOrderItems(order);
  return (
    <Dialog title={order.status === "pending" ? "Confirm order" : "Send to Pathao"} label="Confirm order" onClose={onClose}>
      {!config || !items ? <p className="h-40 animate-pulse rounded-2xl bg-mist" role="status" aria-label="Loading" />
        : <Form order={order} items={items} total={sum} config={config} refetch={refetch} />}
    </Dialog>
  );
}

function Field({ label, error, hint, children }) {
  return (
    <label className="block min-w-0"><span className="label">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-sm font-medium text-red-600">{error}</span> : hint && <span className="mt-1 block text-sm text-ink/60">{hint}</span>}
    </label>
  );
}

function Form({ order, items, total, config, refetch }) {
  const axiosPublic = useAxiosPublic();
  const [f, setF] = useState(() => ({
    name: order.name || "", phone: mobile(order.phone), address: order.address || "", weight: "0.5",
    quantity: String(items.reduce((s, i) => s + (Number(i.orderedQuantity) || 0), 0) || 1), deliveryType: 48, note: "", paid: order.paid ? String(order.paid) : "",
  }));
  const [tried, setTried] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const all = check(f, total);
  const errors = tried === "send" ? all : tried === "confirm" || all.paid && f.paid ? { paid: all.paid } : {};
  const collect = Math.max(0, Math.round(total) - (Math.trunc(Number(f.paid)) || 0));
  const input = (key, props) => ({ name: key, className: "field", value: f[key], onChange: (e) => setF({ ...f, [key]: e.target.value }), "aria-invalid": !!errors[key], onWheel: (e) => e.target.type === "number" && e.target.blur(), ...props });

  const run = async (kind, form, request) => {
    setTried(kind);
    const bad = Object.keys(kind === "send" ? all : all.paid ? { paid: 1 } : {})[0];
    if (bad) return form.elements[bad].focus();
    setBusy(kind);
    setError("");
    const dialog = form.closest("dialog");
    try {
      await request();
      await refetch();
      toast.success(kind === "send" ? "Parcel sent to Pathao" : "Order confirmed");
      dialog.close(kind === "send" ? "sent" : "");
    } catch (err) {
      const fresh = (await refetch().catch(() => []))?.flatMap((r) => r.data || []).find((o) => o._id === order._id);
      if (fresh && held(fresh)) dialog.close("check");
      else setError(err?.response?.data?.error || "Could not reach the shop. Please try again.");
    } finally {
      setBusy("");
    }
  };
  const send = (e) => {
    e.preventDefault();
    if (config.enabled && !busy) run("send", e.target, () => axiosPublic.post(`/admin/orders/${order._id}/parcel`, { ...f, paid: Number(f.paid || 0) }));
  };
  const without = (e) => run("confirm", e.target.form, () => axiosPublic.patch(`/updateorder/${order._id}`, { status: "confirmed", paid: Number(f.paid || 0) }));

  return (
    <form onSubmit={send} onKeyDown={enterBlurs} noValidate className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink/60"><span>Order #{order.orderId} · total {money(total)}</span><Sandbox show={config.enabled && config.sandbox} /></div>
      {!config.enabled && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          <b className="block">Courier booking is off</b>This server has no Pathao settings yet (missing {config.missing.join(", ")}). You can still confirm the order and book the parcel yourself.
        </p>
      )}
      {config.enabled && (
        <>
          <Field label="Recipient name" error={errors.name}><input {...input("name", { autoComplete: "off", enterKeyHint: "next" })} /></Field>
          <Field label="Recipient phone" error={errors.phone}><input {...input("phone", { type: "tel", inputMode: "tel", autoComplete: "off", enterKeyHint: "next", onBlur: () => setF((v) => ({ ...v, phone: mobile(v.phone) })) })} /></Field>
          <Field label="Recipient address" error={errors.address} hint={`${f.address.trim().length}/220`}><textarea {...input("address", { className: "field py-2", rows: 3, autoComplete: "off" })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Weight (kg)" error={errors.weight}><input {...input("weight", { type: "number", inputMode: "decimal", step: "0.1", min: "0.5", max: "10" })} /></Field>
            <Field label="Quantity" error={errors.quantity}><input {...input("quantity", { type: "number", inputMode: "numeric", step: "1", min: "1" })} /></Field>
          </div>
          <fieldset>
            <legend className="label">Delivery type</legend>
            <div className="grid grid-cols-2 gap-2">
              {[[48, "Normal"], [12, "On demand"]].map(([value, text]) => (
                <label key={value} className={`relative flex min-h-12 cursor-pointer items-center rounded-2xl border-2 px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-resin ${f.deliveryType === value ? "border-wine bg-wine-tint" : "border-ink/10"}`}>
                  <input type="radio" name="deliveryType" className="sr-only" checked={f.deliveryType === value} onChange={() => setF({ ...f, deliveryType: value })} />
                  {text}
                  {f.deliveryType === value && <MdCheckCircle aria-hidden="true" className="ml-auto text-xl text-wine" />}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Note for the courier (optional)"><textarea {...input("note", { className: "field py-2", rows: 2, maxLength: 250 })} /></Field>
        </>
      )}
      <Field label="Paid amount (advance)" error={errors.paid}><input {...input("paid", { type: "number", inputMode: "numeric", step: "1", min: "0", placeholder: "0", enterKeyHint: "done" })} /></Field>
      {error && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      <div className="sticky bottom-0 -mx-5 !mb-[calc(-1.25rem-env(safe-area-inset-bottom))] flex flex-col gap-2 border-t border-ink/10 bg-surface px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:flex-row-reverse sm:flex-wrap">
        <p className="flex w-full items-baseline justify-between gap-3 sm:order-last">
          <span className="font-semibold">Cash to collect</span>
          <output className="font-display text-2xl font-bold tabular-nums">{money(collect)}</output>
        </p>
        {config.enabled && <button type="submit" className="btn-wine flex-1" disabled={!!busy}><MdLocalShipping aria-hidden="true" className="text-xl" />{busy === "send" ? "Sending..." : "Send to Pathao"}</button>}
        {order.status === "pending" && <button type="button" className={config.enabled ? "btn-line flex-1 text-sm" : "btn-wine flex-1"} disabled={!!busy} onClick={without}>{busy === "confirm" ? "Confirming..." : "Confirm without courier"}</button>}
      </div>
    </form>
  );
}

/** The parcel inside an order's details: its status, or the question to settle when nobody knows if it exists. */
export function ParcelState({ order, total, refetch, onSend }) {
  const axiosPublic = useAxiosPublic();
  const config = useCourier();
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const c = order.courier;
  const run = async (request, done) => {
    setBusy(true);
    setNote("");
    try {
      const res = await request();
      await refetch();
      toast.success(typeof done === "function" ? done(res.data) : done);
    } catch (err) {
      await refetch();
      failed(err);
    } finally {
      setBusy(false);
    }
  };
  const resolve = (body, done) => run(() => axiosPublic.post(`/admin/orders/${order._id}/parcel/resolve`, body), done);
  const none = async () => {
    if (await ask({ title: "No parcel in Pathao?", text: `Only continue if the Pathao panel shows no parcel with order id ${order.orderId}. Otherwise sending again makes a second parcel.`, ok: "No parcel was made", danger: true }))
      resolve({ none: true }, "You can send it again");
  };

  const refresh = () => run(() => axiosPublic.post(`/admin/orders/${order._id}/parcel/refresh`), (data) => { setNote(data.note || ""); return data.note ? "Checked with Pathao" : "Courier status updated"; });
  const simulate = (event, label) => run(() => axiosPublic.post(`/admin/orders/${order._id}/parcel/simulate`, { event }), (data) => data.applied ? `Simulated: ${label}` : "Ignored: nothing newer than what is recorded");
  const restock = async () => {
    if (await ask({ title: "Put items back in stock?", text: `Only continue once the items of order #${order.orderId} are back in the shop. This works once, closes the order and never counts it as delivered.${pretend(c) ? "\n\nThis return is SIMULATED, but the stock change is real." : ""}`, ok: "Put back in stock" }))
      run(() => axiosPublic.post(`/admin/orders/${order._id}/parcel/restock`), "Items are back in stock");
  };

  if (!c) {
    if (order.status !== "confirmed" || !config?.enabled) return null;
    return <button type="button" className="btn-line w-full" onClick={onSend}><MdLocalShipping aria-hidden="true" className="text-xl" />Send to Pathao</button>;
  }
  if (c.state !== "sent") {
    return (
      <section aria-label="Courier" className="space-y-3 rounded-2xl border-2 border-red-300 bg-red-50 p-3">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-red-800">Check in Pathao panel</h3><Sandbox show={c.sandbox} /></div>
        <p className="break-words text-sm">{c.reason || "Sending did not finish."} Look for merchant order id <b className="select-text">{order.orderId}</b>, then choose one:</p>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (id.trim()) resolve({ consignmentId: id.trim() }, "Consignment saved"); }}>
          <input className="field min-w-0 flex-1" value={id} onChange={(e) => setId(e.target.value)} aria-label="Consignment id" placeholder="Consignment id" autoCapitalize="characters" autoComplete="off" spellCheck="false" enterKeyHint="done" />
          <button type="submit" className="btn-wine" disabled={busy || !id.trim()}>Save</button>
        </form>
        <button type="button" className="btn-line w-full text-sm" disabled={busy} onClick={none}>No parcel was made</button>
      </section>
    );
  }
  return (
    <section aria-label="Courier" className="space-y-2 rounded-2xl border border-ink/15 p-3">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">Pathao parcel</h3><Sandbox show={c.sandbox} /></div>
      {needsAttention(order) && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">Needs your attention: {eventLabel(c.event)}</p>}
      {order.returnedAt && <p className="rounded-xl bg-mist p-3 text-sm font-semibold">Returned. The items are back in stock and this order does not count as delivered.</p>}
      {c.event === "returned" && !order.returnedAt && <button type="button" className="btn-wine w-full" disabled={busy} onClick={restock}>Put items back in stock</button>}
      <dl className="space-y-1 text-sm">
        {[["Consignment id", c.consignmentId], ["Courier status", c.status && (pretend(c) ? `${c.status} (simulated)` : c.status)], ["Pathao says collected", c.collected != null && money(c.collected)], ["Pathao's reason", c.courierReason], ["Pathao invoice", c.invoiceId], ["Pathao charge", c.fee != null && money(c.fee)], ["Paid in advance", money(order.paid)], ["Cash to collect", money(c.collect ?? total - (order.paid || 0))]].map(([k, v]) => v && (
          <div key={k} className="flex justify-between gap-3"><dt className="text-ink/60">{k}</dt><dd className="select-text break-all text-right font-semibold">{v}</dd></div>
        ))}
      </dl>
      <Timeline courier={c} />
      <button type="button" className="btn-line w-full text-sm" disabled={busy} onClick={refresh}>
        <MdRefresh aria-hidden="true" className="text-xl" />Refresh courier status
      </button>
      {note && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{note}</p>}
      {config?.enabled && config.sandbox && c.sandbox && !order.returnedAt && !["delivered", "partial_delivery", "returned"].includes(c.event) && (
        <fieldset disabled={busy} className="rounded-2xl border-2 border-dashed border-amber-500 bg-amber-50 p-3">
          <legend className="rounded-md bg-amber-100 px-2 text-xs font-extrabold tracking-widest text-amber-900">SIMULATION</legend>
          <p className="mb-2 text-sm text-amber-900">Pretend the courier reported this. Pathao is not told; the order and its timeline really change.</p>
          <div className="grid grid-cols-2 gap-2">
            {COURIER_EVENTS.map(([event, label, , name]) => <button key={event} type="button" className="btn-line min-h-12 bg-surface px-2 text-sm leading-tight" disabled={c.event === event} onClick={() => simulate(name, label)}>{label}</button>)}
          </div>
        </fieldset>
      )}
    </section>
  );
}
