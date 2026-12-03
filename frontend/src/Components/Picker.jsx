import { useState } from "react";
import { IoSearch } from "react-icons/io5";
import { MdCheckCircle, MdRadioButtonUnchecked, MdUnfoldMore } from "react-icons/md";
import Dialog from "./Dialog";
import { Photo } from "./ui";

const SHOWN = 60; // ponytail: draws the first 60 matches; the search narrows the rest

/** A searchable list with photos in a sheet; the replacement for long dropdowns.
 *  items: [{ key, label, sub, image, disabled }]. With `confirm` several can be ticked: confirm(n) names the button. */
export function PickerSheet({ title, note, items, selected, photos = true, confirm, onPick, onClose, empty = "Nothing matches." }) {
  const [q, setQ] = useState("");
  const [ticked, setTicked] = useState([]);
  const found = items.filter((i) => `${i.label} ${i.sub || ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const tap = (item) => (confirm ? setTicked((t) => (t.includes(item.key) ? t.filter((k) => k !== item.key) : [...t, item.key])) : onPick(item.key));

  return (
    <Dialog title={title} onClose={onClose}>
      {note && <p className="mb-2 text-sm text-ink/60">{note}</p>}
      <label className="relative block">
        <IoSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
        <input type="search" enterKeyHint="search" className="field rounded-full pl-11" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }} placeholder="Search" aria-label={`Search: ${title}`} />
      </label>
      {/* a steady height, so the sheet does not jump while the list narrows */}
      <ul className="mt-2 min-h-[40dvh] divide-y divide-ink/10">
        {found.slice(0, SHOWN).map((i) => {
          const on = confirm ? ticked.includes(i.key) : i.key === selected;
          return (
            <li key={i.key}>
              <button type="button" disabled={i.disabled} aria-pressed={on} onClick={() => tap(i)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:text-wine disabled:opacity-45">
                {photos && <Photo src={i.image} className="h-12 w-12 rounded-lg" />}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 break-words font-semibold">{i.label}</span>
                  {i.sub && <span className="block text-sm text-ink/60">{i.sub}</span>}
                </span>
                {on ? <MdCheckCircle aria-hidden="true" className="shrink-0 text-2xl text-wine" /> : confirm && !i.disabled && <MdRadioButtonUnchecked aria-hidden="true" className="shrink-0 text-2xl text-ink/25" />}
              </button>
            </li>
          );
        })}
        {!found.length && <li className="py-8 text-center text-ink/60">{empty}</li>}
        {found.length > SHOWN && <li className="py-3 text-center text-sm text-ink/60">{found.length - SHOWN} more. Search to find them.</li>}
      </ul>
      {confirm && (
        <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-ink/10 bg-surface px-5 py-3">
          <button type="button" className="btn-wine w-full" disabled={!ticked.length} onClick={() => onPick(ticked)}>{confirm(ticked.length)}</button>
        </div>
      )}
    </Dialog>
  );
}

/** A form field whose choices open in a PickerSheet. `value` is the key of the chosen item. */
export function PickerField({ label, value, items, onChange, placeholder = "Choose", none, disabled, photos }) {
  const [open, setOpen] = useState(false);
  const chosen = items.find((i) => i.key === value);
  const choices = none ? [{ key: "", label: none }, ...items] : items;
  return (
    <div className="min-w-0">
      <span className="label" aria-hidden="true">{label}</span>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${label}: ${chosen?.label || value || placeholder}`}
        className="field flex min-h-12 items-center gap-3 text-left disabled:bg-mist disabled:text-ink/45">
        {chosen?.image && <Photo src={chosen.image} className="h-8 w-8 rounded-lg" />}
        <span className={`min-w-0 flex-1 truncate ${value ? "font-semibold" : "text-ink/45"}`}>{chosen?.label || value || placeholder}</span>
        <MdUnfoldMore aria-hidden="true" className="shrink-0 text-xl text-ink/45" />
      </button>
      {open && <PickerSheet title={label} items={choices} selected={value} photos={photos ?? items.some((i) => i.image)} onClose={() => setOpen(false)} onPick={(key) => { onChange(key); setOpen(false); }} />}
    </div>
  );
}
