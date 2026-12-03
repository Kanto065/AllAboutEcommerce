import { useEffect, useRef } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Zoom } from "swiper/modules";
import { IoIosArrowBack, IoIosArrowForward, IoIosClose } from "react-icons/io";
import { MdZoomIn } from "react-icons/md";
import "swiper/css";
import "swiper/css/zoom";
import Dialog from "../../Components/Dialog";
import { AddStepper, finalPrice, money } from "../../Components/ui";
import { thumb } from "../../img";

const isVideo = (url) => /\.(mp4|webm|ogg|mov)$/i.test(url || "");
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const speed = () => (calm() ? 0 : 300);
const arrow = "absolute top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-surface/85 text-xl text-ink shadow-card disabled:opacity-0";

// large pictures only for the photo in view and its neighbours; the rest stay small until swiped near
function Media({ src, near, alt, ...rest }) {
  if (isVideo(src)) return near ? <video src={src} muted loop autoPlay playsInline {...rest} /> : null;
  return <img src={thumb(src, near ? 900 : 400)} alt={alt} loading="lazy" draggable="false" {...rest} />;
}

/** One swiper over `slides` ({ src, alt }) that follows `at` and reports where the shopper swipes to. */
function Slides({ slides, at, onAt, api, children, ...props }) {
  const swiper = useRef(null);
  useEffect(() => {
    const s = swiper.current;
    if (s && !s.destroyed && s.activeIndex !== at) s.slideTo(at, speed());
  }, [at]);
  return (
    <Swiper {...props} initialSlide={at} onSwiper={(s) => { swiper.current = s; if (api) api.current = s; }} onSlideChange={(s) => onAt(s.activeIndex)}
      // a swipe that starts at the screen edge belongs to the phone's Back gesture
      edgeSwipeDetection edgeSwipeThreshold={24}>
      {slides.map((slide, i) => <SwiperSlide key={slide.key}>{children(slide, Math.abs(i - at) <= 1)}</SwiperSlide>)}
    </Swiper>
  );
}

function Arrows({ slides, at, onAt }) {
  if (slides.length < 2) return null;
  return (
    <>
      <button type="button" className={`${arrow} left-2`} disabled={at <= 0} onClick={() => onAt(at - 1)} aria-label="Previous photo"><IoIosArrowBack /></button>
      <button type="button" className={`${arrow} right-2`} disabled={at >= slides.length - 1} onClick={() => onAt(at + 1)} aria-label="Next photo"><IoIosArrowForward /></button>
    </>
  );
}

const Count = ({ slides, at, className = "" }) =>
  slides.length > 1 && <p className={`rounded-full bg-night/75 px-3 py-1 text-sm font-bold tabular-nums text-white ${className}`} data-testid="count">{at + 1} / {slides.length}</p>;

export default function Gallery({ slides, at, onAt, onOpen }) {
  const strip = useRef(null);
  // keep the current thumbnail in the middle, without ever scrolling the page itself
  useEffect(() => {
    const row = strip.current;
    const item = row?.children[at];
    if (item) row.scrollTo({ left: item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2, behavior: calm() ? "auto" : "smooth" });
  }, [at, slides.length]);

  return (
    <>
      <div className="card relative aspect-square overflow-hidden">
        <Slides slides={slides} at={at} onAt={onAt} className="h-full">
          {(slide, near) => (
            <button type="button" onClick={onOpen} aria-label={`Open ${slide.alt} full screen`} className="block h-full w-full">
              <Media src={slide.src} near={near} alt={slide.alt} className="h-full w-full object-contain" />
            </button>
          )}
        </Slides>
        <Arrows slides={slides} at={at} onAt={onAt} />
        <Count slides={slides} at={at} className="pointer-events-none absolute bottom-2 right-2 z-10" />
        <MdZoomIn aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 z-10 h-9 w-9 rounded-full bg-surface/85 p-1.5" />
      </div>
      {slides.length > 1 && (
        <div ref={strip} className="no-bar relative mt-3 flex gap-2 overflow-x-auto">
          {slides.map((slide, i) => (
            <button type="button" key={slide.key} onClick={() => onAt(i)} aria-label={`Photo ${i + 1}: ${slide.alt}`} aria-current={i === at}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-surface ${i === at ? "border-wine" : "border-transparent"}`}>
              {isVideo(slide.src) ? <video src={slide.src} muted playsInline className="h-full w-full object-cover" /> : <img src={thumb(slide.src)} alt="" loading="lazy" className="h-full w-full object-cover" />}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Full screen: swipe between options, pinch or double tap to zoom, add from here. Swipe down, X, Escape or Back close it. */
export function Viewer({ slides, at, onAt, onClose, label, picked, onPick }) {
  const zoom = useRef(null);
  const from = useRef(null);
  const slide = slides[at];

  const start = (e) => { from.current = e.touches.length === 1 && (zoom.current?.zoom.scale ?? 1) === 1 ? e.touches[0] : null; };
  const move = (e) => { if (e.touches.length > 1) from.current = null; };
  const end = (e) => {
    if (!from.current) return;
    const x = e.changedTouches[0].clientX - from.current.clientX;
    const y = e.changedTouches[0].clientY - from.current.clientY;
    from.current = null;
    if (y > 90 && y > Math.abs(x) * 1.5) e.target.closest("dialog").close();
  };
  const keys = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step && slides[at + step]) onAt(at + step);
  };

  return (
    <Dialog label="Photos" className="viewer" onClose={onClose}>
      <div className="flex h-full flex-col" onKeyDown={keys}>
        <div className="flex items-center justify-between gap-2 p-2">
          <form method="dialog"><button aria-label="Close photos" data-autofocus className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-4xl"><IoIosClose /></button></form>
          <Count slides={slides} at={at} />
          <button type="button" onClick={() => zoom.current?.zoom.toggle()} aria-label="Zoom in or out" className="grid h-12 w-12 place-items-center rounded-full bg-white/10 text-2xl"><MdZoomIn /></button>
        </div>
        <div className="relative min-h-0 flex-1 touch-none" onTouchStart={start} onTouchMove={move} onTouchEnd={end}>
          <div className="absolute inset-0">
            <Slides slides={slides} at={at} onAt={onAt} api={zoom} className="h-full" modules={[Zoom]} zoom={{ maxRatio: 4 }}>
              {(s, near) => (
                <div className="swiper-zoom-container">
                  <Media src={s.src} near={near} alt={s.alt} className="max-h-full max-w-full object-contain" />
                </div>
              )}
            </Slides>
          </div>
          <Arrows slides={slides} at={at} onAt={onAt} />
        </div>
        <div className="space-y-2 rounded-t-3xl bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-ink">
          <div className="flex items-baseline justify-between gap-3" aria-live="polite">
            <p className="min-w-0 break-words text-lg font-bold">{slide?.option ? label(slide.option) : slide?.alt}</p>
            {slide?.option && <p className="font-display text-2xl font-bold text-wine">{money(finalPrice(slide.option))}</p>}
          </div>
          <div className="mx-auto flex max-w-sm gap-2">
            {slide?.option && onPick && (
              <div className="flex-1"><AddStepper value={picked[slide.option._id] || 0} max={Number(slide.option.quantity) || 0} onChange={(n) => onPick(slide.option, n)} label={label(slide.option)} /></div>
            )}
            <form method="dialog" className="flex-1"><button className="btn-wine w-full">Done</button></form>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
