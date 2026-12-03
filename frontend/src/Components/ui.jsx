import { Link } from "react-router-dom";
import { IoMdAdd, IoMdRemove } from "react-icons/io";
import BrandMark from "./BrandMark";

export const finalPrice = (p) => Number(p?.price || 0) * (1 - Number(p?.discount || 0) / 100);
export const money = (n) => `৳${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

export function PageHead({ title, sub, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="section-title">{title}</h1>
        {sub && <p className="text-ink/60">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ icon, title, text, to = "/products", action = "Browse products" }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-wine-tint text-3xl text-wine">{icon}</span>
      <p className="font-display text-xl font-bold">{title}</p>
      {text && <p className="max-w-sm text-ink/60">{text}</p>}
      {action && <Link to={to} className="btn-wine mt-3">{action}</Link>}
    </div>
  );
}

export const Spinner = () => (
  <div className="grid min-h-[50vh] place-items-center" role="status" aria-label="Loading">
    <BrandMark mode="loading" />
  </div>
);

export function Stepper({ value, min = 0, max = 99, onChange, label = "Quantity" }) {
  const btn = "grid h-11 w-11 place-items-center rounded-full text-lg hover:bg-white disabled:opacity-30";
  return (
    <div className="inline-flex items-center rounded-full bg-mist" role="group" aria-label={label}>
      <button type="button" className={btn} aria-label="Less" disabled={value <= min} onClick={() => onChange(value - 1)}><IoMdRemove /></button>
      <span className="w-8 text-center font-bold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={btn} aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}><IoMdAdd /></button>
    </div>
  );
}

export const STATUS_STEPS = ["pending", "confirmed", "on the way", "delivered"];
export const STATUS_LABEL = { pending: "Order placed", confirmed: "Confirmed", "on the way": "On the way", delivered: "Delivered" };
const STATUS_TONE = { pending: "bg-amber-100 text-amber-800", confirmed: "bg-resin-tint text-resin-dark", "on the way": "bg-wine-tint text-wine", delivered: "bg-emerald-100 text-emerald-800" };

export const StatusBadge = ({ status }) => (
  <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_TONE[status] || "bg-mist"}`}>{STATUS_LABEL[status] || status}</span>
);

export const Chip = ({ active, children, ...props }) => (
  <button type="button" aria-pressed={active} {...props}
    className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition ${active ? "bg-ink text-white" : "border border-ink/10 bg-white hover:border-wine hover:text-wine"}`}>
    {children}
  </button>
);
