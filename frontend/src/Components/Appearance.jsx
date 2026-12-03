import { useState } from "react";
import { MdBrightnessAuto, MdDarkMode, MdLightMode } from "react-icons/md";

const CHOICES = [["system", "System", MdBrightnessAuto], ["light", "Light", MdLightMode], ["dark", "Dark", MdDarkMode]];

/** System, Light or Dark, remembered on this device (window.appearance lives in index.html). */
export default function Appearance({ className = "" }) {
  const [choice, setChoice] = useState(() => window.appearance.get());
  const pick = (next) => { window.appearance.set(next); setChoice(next); };
  return (
    <fieldset className={`card p-4 ${className}`}>
      <legend className="float-left mb-2 w-full font-semibold">Appearance</legend>
      <div className="clear-both grid grid-cols-3 gap-1 rounded-full bg-mist p-1">
        {CHOICES.map(([value, label, Icon]) => (
          <label key={value} className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full text-sm font-semibold focus-within:ring-2 focus-within:ring-resin ${choice === value ? "bg-wine text-white" : "hover:text-wine"}`}>
            <input type="radio" name="appearance" value={value} checked={choice === value} onChange={() => pick(value)} className="sr-only" />
            <Icon aria-hidden="true" className="shrink-0 text-lg" /> {label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm text-ink/60">System follows this device. Saved on this device only.</p>
    </fieldset>
  );
}
