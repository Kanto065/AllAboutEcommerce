import { thumb } from "../../img";
import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Wish from "../Icons/Wish";
import Cart from "../Icons/Cart";
import { finalPrice, money } from "../ui";
import { optionLabel } from "../../groups";

export default function Product({ product }) {
  const group = product?.options; // set for a product with several options
  const photos = group
    ? group.map((o) => ({ src: o.images?.[0], id: o._id, label: optionLabel(o.name, product.title) }))
    : [...new Set([...(product?.groupImages || []), ...(product?.images || [])])].map((src, i) => ({ src, id: product?._id, label: `Photo ${i + 1}` }));
  const start = Math.max(0, group ? photos.findIndex((p) => p.id === product._id) : 0);
  const [selected, setSelected] = useState(start);
  const swiper = useRef(null);
  const at = Math.min(selected, photos.length - 1);
  const current = photos[at];
  const crowded = photos.length > 3; // a phone card fits two thumbnails and the "more" link
  // the thumbnails start at the photo shown and wrap around, so tapping the next one reaches every photo
  const strip = crowded ? [0, 1, 2, 3].map((k) => photos[(at + k) % photos.length]) : photos;
  const show = (i) => { setSelected(i); swiper.current?.scrollTo({ left: i * swiper.current.clientWidth }); };
  useLayoutEffect(() => { swiper.current?.scrollTo({ left: start * swiper.current.clientWidth }); }, []); // open on the searched option
  const options = product?.variantCount || 1;
  const hasOptions = options > 1 || (product?.variants && Object.keys(product.variants).length > 0);
  const name = product?.title || (options > 1 && product?.productGroupName) || product?.name;
  const url = `/products/${current?.id || product?._id}`;
  const soldOut = group ? product.soldOut : product?.quantity < 1 && options <= 1;
  const shownPrice = group?.find((o) => o._id === current?.id) || product;

  return (
    <article className="card group flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5">
      <div className="relative">
        {/* the browser's own scroll snapping: sideways swipes move the photo, up and down still scroll the page */}
        <div ref={swiper} data-testid="card-photos" className="no-bar flex aspect-square snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => { const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); if (i !== at) setSelected(i); }}>
          {(photos.length ? photos : [{}]).map((p, i) => (
            <Link key={`${p.id}${p.src}`} to={`/products/${p.id || product?._id}`} tabIndex={-1} aria-hidden="true" className="h-full w-full shrink-0 snap-start snap-always overflow-hidden">
              {Math.abs(i - at) <= 1 && <img src={thumb(p.src)} alt={name} loading="lazy" draggable="false" className={`h-full w-full object-cover ${soldOut ? "opacity-50 grayscale" : ""}`} />}
            </Link>
          ))}
        </div>
        {photos.length > 1 && <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-night/75 px-2 text-xs font-bold tabular-nums text-white">{at + 1}/{photos.length}</span>}
        {product?.discount > 0 && <span className="absolute left-2 top-2 rounded-full bg-wine px-2.5 py-0.5 text-xs font-bold text-white">{product.discount}% off</span>}
        <div className="absolute right-2 top-2"><Wish id={current?.id || product?._id} /></div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-2 sm:p-3">
        {strip.length > 1 && (
          <div className="no-bar flex gap-1 overflow-x-auto sm:gap-1.5">
            {strip.map((p, idx) => (
              <button type="button" key={p.id + p.src} onClick={() => show(photos.indexOf(p))} aria-label={p.label} aria-pressed={current === p}
                className={`h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 touch:h-11 touch:w-11 ${crowded && idx > 1 ? "max-sm:hidden" : ""} ${current === p ? "border-wine" : "border-transparent"}`}>
                <img src={thumb(p.src)} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
            {crowded && (
              <Link to={url} className={`flex h-8 min-w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-mist px-1 text-xs font-bold leading-tight text-ink/70 hover:text-wine touch:h-11 ${photos.length > 4 ? "" : "sm:hidden"}`}>
                <span className="sm:hidden">{photos.length - 2} more</span>
                <span className="hidden sm:inline">{photos.length - 4} more</span>
              </Link>
            )}
          </div>
        )}
        <Link to={url} className="line-clamp-2 font-semibold leading-snug hover:text-wine touch:min-h-11 md:text-lg">{name}</Link>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-2">
          <div>
            {hasOptions && <p className="text-xs font-semibold text-resin">{product.matched ? `${product.matched} of ${options} options match` : options > 1 ? `${options} options` : "Options"}</p>}
            <p className="font-display text-xl font-bold text-wine">
              {product?.priceVaries ? <><span className="text-sm font-medium text-ink/60">from </span>{money(product.lowest)}</> : <>
                {money(finalPrice(shownPrice))}
                {shownPrice?.discount > 0 && <del className="ml-1.5 text-sm font-medium text-ink/45">{money(shownPrice.price)}</del>}
              </>}
            </p>
          </div>
          {hasOptions ? <Link to={url} className="btn-line ml-auto shrink-0 px-4 text-sm">Choose</Link>
            : soldOut ? <span className="pb-2 text-sm font-semibold text-ink/50">Sold out</span>
            : <Cart id={product?._id} name={name} />}
        </div>
      </div>
    </article>
  );
}
