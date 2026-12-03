import { useState } from "react";
import { MdCheckCircle, MdLocationOn, MdPayments } from "react-icons/md";
import useDatabaseUser from "../Hooks/useDatabaseUser";
import useAuth from "../Hooks/useAuth";
import useAxiosPublic from "../Hooks/useAxiosPublic";
import Dialog from "./Dialog";
import { Photo, finalPrice, money } from "./ui";
import { DELIVERY_AREAS } from "../money";

const PHONE = /^(\+?88)?01\d{9}$/;
const clean = (phone) => String(phone || "").replace(/[\s-]/g, "");

export const totals = (lines) => {
  const subtotal = lines.reduce((s, l) => s + finalPrice(l) * l.quantity, 0);
  return { subtotal, saved: lines.reduce((s, l) => s + Number(l.price) * l.quantity, 0) - subtotal };
};

/** Items, savings, delivery and total, as label and amount rows. `fee` is left out until an area is chosen. */
export function Sums({ lines, fee }) {
  const { subtotal, saved } = totals(lines);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  return (
    <dl className="space-y-1.5">
      <div className="flex justify-between gap-3"><dt>Items ({count})</dt><dd className="tabular-nums">{money(subtotal)}</dd></div>
      {saved >= 1 && <div className="flex justify-between gap-3 text-emerald-700"><dt>You save</dt><dd className="tabular-nums">{money(saved)}</dd></div>}
      <div className="flex justify-between gap-3"><dt>Delivery</dt><dd className="tabular-nums">{fee ? money(fee) : DELIVERY_AREAS.map((a) => money(a.fee)).join(" or ")}</dd></div>
      {fee && <div className="flex justify-between gap-3 border-t border-ink/10 pt-2 font-display text-2xl font-bold"><dt>Total</dt><dd className="tabular-nums">{money(subtotal + fee)}</dd></div>}
    </dl>
  );
}

/** The one checkout of the shop, used by the cart and by "Buy now": who, where, how much, place order.
 *  lines: [{ key, name, image, price, discount, quantity }] */
export default function Checkout({ lines, onSubmit, onClose }) {
  const [me] = useDatabaseUser();
  return (
    <Dialog title="Checkout" onClose={onClose}>
      {/* key: refill the fields once the saved profile has loaded */}
      <Form key={me?._id || "new"} me={me} lines={lines} onSubmit={onSubmit} />
    </Dialog>
  );
}

function Form({ me, lines, onSubmit }) {
  const { user } = useAuth();
  const axiosPublic = useAxiosPublic();
  const [, refetchMe] = useDatabaseUser();
  const saved = Boolean(me?.name && me?.location && PHONE.test(clean(me?.phone)));
  const [editing, setEditing] = useState(!saved);
  const [fee, setFee] = useState(DELIVERY_AREAS[0].fee);
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const { subtotal } = totals(lines);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.target);
    const phone = clean(f.get("phone"));
    if (!PHONE.test(phone)) {
      setEditing(true);
      setPhoneError("Enter a Bangladeshi mobile number, like 01712345678.");
      e.target.elements.phone.focus();
      return;
    }
    setPhoneError("");
    setBusy(true);
    const details = { name: f.get("name"), phone, address: f.get("address") };
    try {
      const placed = await onSubmit({ ...details, email: me?.email || user?.email, deliveryFee: fee });
      // keep the address for next time; the order is already placed, so a failure here is not worth a message
      if (placed && f.get("remember") && me?._id)
        await axiosPublic.patch(`/users/${me._id}`, { name: details.name, phone, location: details.address }).then(refetchMe).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <details className="rounded-2xl bg-mist px-3">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3">
          <span className="flex -space-x-3">{lines.slice(0, 4).map((l) => <Photo key={l.key} src={l.image} className="h-10 w-10 rounded-full ring-2 ring-white" />)}</span>
          <span className="min-w-0 flex-1 text-sm font-semibold">{lines.length === 1 ? lines[0].name : `${lines.length} products`}</span>
          <span className="text-sm text-wine underline">Details</span>
        </summary>
        <ul className="divide-y divide-ink/10 pb-2 text-sm">
          {lines.map((l) => (
            <li key={l.key} className="flex justify-between gap-3 py-2">
              <span className="min-w-0 break-words">{l.name} × {l.quantity}</span>
              <span className="font-semibold tabular-nums">{money(finalPrice(l) * l.quantity)}</span>
            </li>
          ))}
        </ul>
      </details>

      <section aria-label="Deliver to" className="space-y-3">
        <h3 className="label !mb-0">Deliver to</h3>
        {!editing && (
          <div className="flex items-start gap-3 rounded-2xl border border-ink/15 p-3">
            <MdLocationOn aria-hidden="true" className="mt-0.5 shrink-0 text-2xl text-wine" />
            <p className="min-w-0 flex-1 break-words text-sm">
              <b className="block text-base">{me.name}</b>{me.phone}<span className="block text-ink/70">{me.location}</span>
            </p>
            <button type="button" className="btn-line shrink-0 px-4 text-sm" onClick={() => setEditing(true)}>Change</button>
          </div>
        )}
        <div hidden={!editing} className="space-y-3">
          <label className="block"><span className="label">Full name</span>
            <input name="name" className="field" autoComplete="name" enterKeyHint="next" defaultValue={me?.name || ""} required />
          </label>
          <label className="block"><span className="label">Mobile number</span>
            <input name="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" placeholder="01XXXXXXXXX" defaultValue={me?.phone || ""} required aria-invalid={!!phoneError} />
            {phoneError ? <span role="alert" className="mt-1 block text-sm font-medium text-red-600">{phoneError}</span> : <span className="mt-1 block text-sm text-ink/60">We call this number to confirm your order.</span>}
          </label>
          <label className="block"><span className="label">Delivery address</span>
            <textarea name="address" className="field py-2" rows={2} autoComplete="street-address" placeholder="House, road, area, district" defaultValue={me?.location || ""} required />
          </label>
          {me?._id && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" name="remember" defaultChecked={!saved} className="h-5 w-5" /> Remember this address for next time
            </label>
          )}
        </div>
      </section>

      <fieldset>
        <legend className="label">Delivery area</legend>
        <div className="grid grid-cols-2 gap-2">
          {DELIVERY_AREAS.map((a) => (
            <label key={a.fee} className={`relative min-h-16 cursor-pointer rounded-2xl border-2 p-3 focus-within:ring-2 focus-within:ring-resin ${fee === a.fee ? "border-wine bg-wine-tint" : "border-ink/10"}`}>
              <input type="radio" name="area" className="sr-only" checked={fee === a.fee} onChange={() => setFee(a.fee)} />
              {fee === a.fee && <MdCheckCircle aria-hidden="true" className="absolute right-2 top-2 text-xl text-wine" />}
              <span className="block pr-5 text-sm font-semibold">{a.label}</span>
              <span className="block font-display text-xl font-bold">{money(a.fee)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="flex items-center gap-3 rounded-2xl border border-ink/15 p-3">
        <MdPayments aria-hidden="true" className="shrink-0 text-2xl text-wine" />
        <span><b className="block">Cash on delivery</b><span className="text-sm text-ink/60">Pay when the parcel reaches you.</span></span>
      </p>

      <Sums lines={lines} fee={fee} />

      <div className="sticky bottom-0 -mx-5 !mb-[calc(-1.25rem-env(safe-area-inset-bottom))] border-t border-ink/10 bg-surface px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
        <button type="submit" className="btn-wine w-full text-lg" disabled={busy}>
          {busy ? "Placing order..." : `Place order · ${money(subtotal + fee)}`}
        </button>
      </div>
    </form>
  );
}
