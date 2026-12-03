// Pieces shared by the editing screens.
import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router-dom";
import { IoMdAdd, IoMdClose, IoMdRemove } from "react-icons/io";
import useAxiosPublic, { uploadPhoto } from "../Hooks/useAxiosPublic";
import useMainCategories from "../Hooks/useMainCategories";
import useCategories from "../Hooks/useCategories";
import useSubCategories from "../Hooks/useSubCategories";
import { ask } from "./Dialog";
import PhotoPick from "./PhotoPick";
import { PickerField } from "./Picker";
import { failed } from "./notify";
import { thumb } from "../img";

export const picked = (e) => {
  const files = [...e.target.files];
  e.target.value = ""; // so the same file can be picked again
  return files;
};

/** Uploads picked photos one at a time (calm on a phone's connection) and hands each address to `done`. */
export function useUpload() {
  const axiosPublic = useAxiosPublic();
  const [uploading, setUploading] = useState(0);
  const upload = async (files, done) => {
    setUploading((n) => n + files.length);
    for (const file of files) {
      try {
        done(await uploadPhoto(axiosPublic, file), file);
      } catch (err) {
        failed(err, `Could not upload ${file.name}.`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  return [uploading, upload];
}

/** Asks before unsaved work is left behind, including the phone's Back button and closing the tab.
 *  Set the returned ref to true just before navigating away after a save. */
export function useLeaveGuard(dirty, text = "Your changes will be lost.") {
  const leaving = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname);
  const asking = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked" || asking.current) return;
    asking.current = true;
    // a moment's wait: after the phone's Back button the router is still putting this page back
    setTimeout(async () => {
      const leave = await ask({ title: "Leave without saving?", text, ok: "Leave", cancel: "Keep editing", danger: true });
      asking.current = false;
      leave ? blocker.proceed() : blocker.reset();
    }, 100);
  }, [blocker, text]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return leaving;
}

/** The save button that stays on screen: above the tab bar on phones, at the foot of the window on desktop. */
export function SaveBar({ status, error, saving, disabled, label = "Save" }) {
  return (
    <div className="buy-bar save-bar sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[150] space-y-2 rounded-2xl bg-surface p-3 shadow-card ring-1 ring-ink/10 lg:bottom-3">
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-sm text-ink/60" aria-live="polite">{status}</p>
        <button type="submit" className="btn-wine min-w-32" disabled={saving || disabled}>{saving ? "Saving" : label}</button>
      </div>
    </div>
  );
}

// the keyboard's Go key closes the keyboard; only the Save button saves
export const enterBlurs = (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); e.target.blur(); } };

export function Num({ label, value, onChange, mode = "numeric" }) {
  return (
    <label className="block min-w-0"><span className="label">{label}</span>
      <input className="field w-full" type="number" inputMode={mode} min="0" step="1" value={value} onChange={(e) => onChange(e.target.value)} onWheel={(e) => e.target.blur()} />
    </label>
  );
}

/** How many are in stock, with buttons big enough for a thumb. `of` names it for screen readers. */
export function StockField({ value, onChange, of }) {
  const qty = Number(value) || 0;
  const suffix = of ? ` of ${of}` : "";
  const step = "grid h-14 w-14 shrink-0 select-none place-items-center rounded-full bg-surface text-2xl shadow-card active:scale-90 disabled:opacity-30";
  return (
    <div className="flex w-fit items-center gap-1 rounded-full bg-mist p-1" role="group" aria-label={`Stock${suffix}`}>
      <button type="button" className={step} aria-label="One less in stock" disabled={qty <= 0} onClick={() => onChange(String(qty - 1))}><IoMdRemove /></button>
      <input className="field h-14 w-16 px-1 text-center text-xl font-bold" type="number" inputMode="numeric" min="0" step="1" aria-label={`Stock count${suffix}`} value={value} onChange={(e) => onChange(e.target.value)} onWheel={(e) => e.target.blur()} />
      <button type="button" className={step} aria-label="One more in stock" onClick={() => onChange(String(Math.max(0, qty + 1)))}><IoMdAdd /></button>
    </div>
  );
}

export function Photos({ images, onChange, onPick }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {images.map((src, i) => (
        <div key={src} className="relative aspect-square">
          <img src={thumb(src)} alt={`Photo ${i + 1}`} className="h-full w-full rounded-xl object-cover" />
          {i === 0 ? <span className="absolute bottom-1 left-1 rounded-full bg-night/75 px-2 text-xs font-bold text-white">Main</span>
            : <button type="button" className="absolute inset-x-1 bottom-1 min-h-11 rounded-lg bg-surface/95 text-xs font-bold shadow-card" onClick={() => onChange([src, ...images.filter((x) => x !== src)])}>Make main</button>}
          <button type="button" className="photo-x" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(images.filter((x) => x !== src))}><IoMdClose /></button>
        </div>
      ))}
      <PhotoPick onChange={onPick} className="drop aspect-square flex-col p-2">
        <IoMdAdd aria-hidden="true" className="text-2xl" /> Add photo
      </PhotoPick>
    </div>
  );
}

const byName = (list) => list.map((c) => ({ key: c.name, label: c.name, image: c.image }));

/** Main category, category and sub category, each a searchable list with photos. */
export function CategoryFields({ value, onChange }) {
  const [mains] = useMainCategories();
  const [categories] = useCategories();
  const [subs] = useSubCategories();
  const levels = [
    ["mainCategory", "Main category", mains, { category: "", subCategory: "" }],
    ["category", "Category", value.mainCategory ? categories.filter((c) => c.mainCategory === value.mainCategory) : [], { subCategory: "" }],
    ["subCategory", "Sub category", value.category ? subs.filter((c) => c.category === value.category) : [], {}],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {levels.map(([key, label, list, below], i) => (
        // a saved name that is no longer in the list still shows, and is never silently dropped
        <PickerField key={key} label={label} value={value[key] || ""} items={byName(list)} none={i ? "None" : undefined}
          disabled={i > 0 && !value[levels[i - 1][0]]} onChange={(name) => onChange({ ...below, [key]: name })} />
      ))}
    </div>
  );
}
