/** @type {import('tailwindcss').Config} */
export default {
  // phones fake hover on tap and then leave it stuck, so hover styles only apply to a real pointer
  future: { hoverOnlyWhenSupported: true },
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // Taken from the shop logo (wine, coral, navy leaves) and its resin posts (deep blue).
      colors: {
        ink: "#1c2440",
        wine: { DEFAULT: "#7d2249", dark: "#611838", tint: "#f8edf1" },
        coral: { DEFAULT: "#e8927c", tint: "#fdf0ec" },
        resin: { DEFAULT: "#1557a8", dark: "#0f3f7c", tint: "#eaf2fb" },
        mist: "#f4f6f9",
      },
      fontFamily: {
        sans: ['"Hind Siliguri"', "system-ui", "sans-serif"],
        display: ['"Anek Bangla"', '"Hind Siliguri"', "system-ui", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgb(28 36 64 / .06), 0 6px 20px -12px rgb(28 36 64 / .18)" },
    },
  },
  // touch:min-h-11 gives fingers a 44px target without loosening the desktop layout
  plugins: [({ addVariant }) => addVariant("touch", "@media (pointer: coarse)")],
};
