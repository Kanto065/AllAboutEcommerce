import { useState } from "react";
import useDatabaseUser from "../Hooks/useDatabaseUser";
import useAuth from "../Hooks/useAuth";
import { money } from "./ui";

const AREAS = [{ fee: 80, label: "Inside Dhaka" }, { fee: 150, label: "Outside Dhaka" }];

// Delivery details + total + place order. Used by the cart page and by "Buy now".
export default function CheckoutForm({ subtotal, saved = 0, count, disabled, blocked, onSubmit }) {
  const [databaseUser] = useDatabaseUser();
  const { user } = useAuth();
  const [fee, setFee] = useState(80);
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.target);
    const phone = String(f.get("phone")).replace(/[\s-]/g, "");
    if (!/^(\+?88)?01\d{9}$/.test(phone)) {
      setPhoneError("Enter a Bangladeshi mobile number, like 01712345678.");
      return;
    }
    setPhoneError("");
    setBusy(true);
    try {
      await onSubmit({
        name: f.get("name"), phone, address: f.get("address"),
        email: databaseUser?.email || user?.email, deliveryFee: fee,
      });
    } finally {
      setBusy(false);
    }
  };

  // key: refill the fields once the saved profile has loaded
  return (
    <form key={databaseUser?._id || "new"} onSubmit={submit} className="space-y-4">
      <label className="block"><span className="label">Full name</span>
        <input name="name" className="field" autoComplete="name" defaultValue={databaseUser?.name || ""} required />
      </label>
      <label className="block"><span className="label">Mobile number</span>
        <input name="phone" className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" defaultValue={databaseUser?.phone || ""} required aria-invalid={!!phoneError} />
        {phoneError && <span role="alert" className="mt-1 block text-sm font-medium text-red-600">{phoneError}</span>}
      </label>
      <label className="block"><span className="label">Delivery address</span>
        <textarea name="address" className="field py-2" rows={3} autoComplete="street-address" placeholder="House, road, area, district" defaultValue={databaseUser?.location || ""} required />
      </label>
      <fieldset>
        <legend className="label">Delivery area</legend>
        <div className="grid grid-cols-2 gap-2">
          {AREAS.map((a) => (
            <label key={a.fee} className={`cursor-pointer rounded-2xl border-2 p-3 ${fee === a.fee ? "border-wine bg-wine-tint" : "border-ink/10"}`}>
              <input type="radio" name="area" className="sr-only" checked={fee === a.fee} onChange={() => setFee(a.fee)} />
              <span className="block font-semibold">{a.label}</span>
              <span className="text-ink/60">{money(a.fee)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <dl className="space-y-1.5 border-t border-ink/10 pt-3">
        <div className="flex justify-between"><dt>Items{count ? ` (${count})` : ""}</dt><dd>{money(subtotal)}</dd></div>
        {saved >= 1 && <div className="flex justify-between text-emerald-700"><dt>You save</dt><dd>{money(saved)}</dd></div>}
        <div className="flex justify-between"><dt>Delivery</dt><dd>{money(fee)}</dd></div>
        <div className="flex justify-between font-display text-2xl font-bold"><dt>Total</dt><dd>{money(subtotal + fee)}</dd></div>
      </dl>
      {blocked && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{blocked}</p>}
      <button type="submit" className="btn-wine w-full text-lg disabled:opacity-50" disabled={disabled || busy}>
        {busy ? "Placing order..." : "Place order"}
      </button>
      <p className="text-center text-sm text-ink/60">Cash on delivery. We call you to confirm.</p>
    </form>
  );
}
