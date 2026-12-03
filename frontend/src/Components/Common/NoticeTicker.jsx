import { useEffect, useState } from "react";
import { MdCampaign } from "react-icons/md";
import { useLocation } from "react-router-dom";
import useAxiosPublic from "../../Hooks/useAxiosPublic";

// The shop notice (edited under Dashboard > Banners & notice), running like a news ticker.
export default function NoticeTicker() {
  const axiosPublic = useAxiosPublic();
  const [text, setText] = useState("");
  const [paused, setPaused] = useState(false);
  const account = useLocation().pathname.startsWith("/dashboard"); // phones: account pages start higher

  useEffect(() => {
    axiosPublic.get(`/offertag`).then((res) => setText(res?.data?.[0]?.offer?.trim() || ""));
  }, [axiosPublic]);

  if (!text) return null;
  // same reading speed whatever the length of the notice
  const duration = `${Math.max(18, Math.round(text.length * 0.22))}s`;
  const half = (hidden) => (
    <span className="flex shrink-0" aria-hidden={hidden}>
      <span className="px-8">{text}</span>
      <span className="ticker-copy px-8" aria-hidden="true">{text}</span>
    </span>
  );

  return (
    <aside aria-label="Shop notice" className={`flex items-stretch border-b border-ink/5 bg-mist text-ink/70 ${account ? "max-lg:hidden" : ""}`}>
      <span className="z-10 grid shrink-0 place-items-center px-3 text-lg text-wine"><MdCampaign aria-hidden="true" /></span>
      <button type="button" onClick={() => setPaused(!paused)} aria-pressed={paused} className={`ticker min-h-9 flex-1 touch:min-h-11 overflow-hidden text-left text-sm ${paused ? "ticker-paused" : ""}`}>
        <span className="ticker-track flex w-max whitespace-nowrap py-1.5" style={{ animationDuration: duration }}>
          {half(false)}
          {half(true)}
        </span>
      </button>
    </aside>
  );
}
