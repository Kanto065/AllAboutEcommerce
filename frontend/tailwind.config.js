// colours that change with the theme: their red green blue values live in src/index.css
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const shades = (hue, ...steps) => ({ [hue]: Object.fromEntries(steps.map((s) => [s, v(`${hue}-${s}`)])) });
// wine and resin are brighter as text and lines than as fills on a dark page
const accent = { wine: { DEFAULT: v("wine-text") }, resin: { DEFAULT: v("resin-text") } };

/** @type {import('tailwindcss').Config} */
export default {
  // phones fake hover on tap and then leave it stuck, so hover styles only apply to a real pointer
  future: { hoverOnlyWhenSupported: true },
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // Taken from the shop logo (wine, coral, navy leaves) and its resin posts (deep blue).
      colors: {
        ink: v("ink"),
        surface: v("surface"), // cards, bars, sheets and fields
        night: v("night"), // dark in both themes: footer, labels on photos
        brand: "#7d2249", // wine on something that stays white
        wine: { DEFAULT: v("wine"), dark: v("wine-dark"), tint: v("wine-tint") },
        coral: { DEFAULT: "#e8927c", tint: v("coral-tint") },
        resin: { DEFAULT: "#1557a8", dark: "#0f3f7c", tint: v("resin-tint") },
        mist: v("mist"),
        page: v("page"), // behind the whole app; light is white with 2% wine (#fcfbfb)
      },
      textColor: { ...accent, resin: { ...accent.resin, dark: v("resin-strong") }, ...shades("red", 600, 700, 800), ...shades("amber", 800, 900), ...shades("emerald", 700, 800) },
      backgroundColor: { ...shades("red", 50, 100), ...shades("amber", 50, 100), ...shades("emerald", 50, 100) },
      borderColor: { DEFAULT: v("line"), ...accent, ...shades("red", 200, 300) },
      ringColor: { resin: accent.resin },
      outlineColor: { resin: accent.resin },
      accentColor: { wine: accent.wine },
      fontFamily: {
        sans: ['"Hind Siliguri"', "system-ui", "sans-serif"],
        display: ['"Anek Bangla"', '"Hind Siliguri"', "system-ui", "sans-serif"],
      },
      boxShadow: { card: "var(--shadow-card)" },
    },
  },
  // touch:min-h-11 gives fingers a 44px target without loosening the desktop layout
  plugins: [({ addVariant }) => addVariant("touch", "@media (pointer: coarse)")],
};
