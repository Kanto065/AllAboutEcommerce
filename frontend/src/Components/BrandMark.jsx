// The shop logo in two layers, so the hummingbird can hover inside its leaf wreath.
// mode: "still" | "loading" (wreath turns while we wait) | "arrive" (plays once, for good news)
export default function BrandMark({ mode = "still", className = "h-24 w-24" }) {
  return (
    <span className={`mark mark-${mode} relative block ${className}`} aria-hidden="true">
      <img src="/brand/wreath.png" alt="" className="mark-wreath absolute inset-0 h-full w-full" />
      <img src="/brand/bird.png" alt="" className="mark-bird absolute inset-0 h-full w-full" />
    </span>
  );
}
