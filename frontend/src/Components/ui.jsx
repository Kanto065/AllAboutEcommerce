import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { IoMdAdd, IoMdRemove, IoMdTrash } from "react-icons/io";
import { IoImageOutline } from "react-icons/io5";
import BrandMark from "./BrandMark";
import { thumb } from "../img";
import { finalPrice, money } from "../money";

export { finalPrice, money };

export function PageHead({ title, sub, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {/* phones show the title in the app header */}
        <h1 className="section-title max-lg:sr-only">{title}</h1>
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

/** A small product or category photo; a quiet placeholder when there is none (broken files are handled in main.jsx). */
export const Photo = ({ src, alt = "", className = "h-14 w-14 rounded-xl" }) =>
  src ? <img src={thumb(src)} alt={alt} loading="lazy" className={`shrink-0 bg-mist object-cover ${className}`} />
    : <span role={alt ? "img" : undefined} aria-label={alt || undefined} className={`grid shrink-0 place-items-center bg-mist text-2xl text-ink/30 ${className}`}><IoImageOutline aria-hidden="true" /></span>;

export const Spinner = () => (
  <div className="grid min-h-[50svh] place-items-center" role="status" aria-label="Loading">
    <BrandMark mode="loading" />
  </div>
);

export function Stepper({ value, min = 0, max = 99, onChange, label = "Quantity", className = "" }) {
  const btn = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-lg hover:bg-surface disabled:opacity-30";
  const removes = min === 0 && value === 1; // one more "less" takes the item away, so say so
  return (
    <div className={`inline-flex items-center rounded-full bg-mist ${className}`} role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={removes ? "Remove" : "Less"} disabled={value <= min} onClick={() => onChange(value - 1)}>{removes ? <IoMdTrash /> : <IoMdRemove />}</button>
      <span className="w-8 min-w-6 flex-1 text-center font-bold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={btn} data-more aria-label="More" disabled={value >= max} onClick={() => onChange(value + 1)}><IoMdAdd /></button>
    </div>
  );
}

// The one quantity control of an option: "Add" until it is chosen, then a stepper in the same place.
export function AddStepper({ value, max, onChange, label }) {
  const box = useRef(null);
  const used = useRef(false);
  const change = (n) => { used.current = true; onChange(n); };
  // the pressed button disappears or turns off at the limits: keep keyboard users on this control
  useEffect(() => {
    if (used.current && (!document.activeElement || document.activeElement === document.body || document.activeElement.disabled))
      (box.current.querySelector("[data-more]:enabled") || box.current.querySelector("button:enabled"))?.focus();
    used.current = false;
  }, [value]);
  return (
    <div ref={box}>
      {value > 0 ? <Stepper value={value} max={max} onChange={change} label={`Quantity of ${label}`} className="w-full justify-between" />
        : <button type="button" disabled={max < 1} onClick={() => change(1)} aria-label={max < 1 ? `${label} is sold out` : `Add ${label}`} className="btn-line w-full px-2 text-sm">{max < 1 ? "Sold out" : "Add"}</button>}
    </div>
  );
}

export const STATUS_STEPS = ["pending", "confirmed", "on the way", "delivered"];
export const STATUS_LABEL = { pending: "Order placed", confirmed: "Confirmed", "on the way": "On the way", delivered: "Delivered", returned: "Returned" };
const STATUS_TONE = { pending: "bg-amber-100 text-amber-800", confirmed: "bg-resin-tint text-resin-dark", "on the way": "bg-wine-tint text-wine", delivered: "bg-emerald-100 text-emerald-800", returned: "bg-red-100 text-red-800" };

export const StatusBadge = ({ status }) => (
  <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_TONE[status] || "bg-mist"}`}>{STATUS_LABEL[status] || status}</span>
);

export const Chip = ({ active, children, ...props }) => (
  <button type="button" aria-pressed={active} {...props}
    className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition ${active ? "bg-ink text-surface" : "border border-ink/10 bg-surface hover:border-wine hover:text-wine"}`}>
    {children}
  </button>
);
