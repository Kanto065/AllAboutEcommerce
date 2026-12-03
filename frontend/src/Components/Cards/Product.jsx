import { thumb } from "../../img";
import { useState } from "react";
import { Link } from "react-router-dom";
import Wish from "../Icons/Wish";
import Cart from "../Icons/Cart";
import { finalPrice, money } from "../ui";
import { optionLabel } from "../../groups";

export default function Product({ product }) {
  const [selected, setSelected] = useState(0);
  const group = product?.options; // set for a product with several options
  const photos = group
    ? group.map((o) => ({ src: o.images?.[0], id: o._id, label: optionLabel(o.name, product.title) }))
    : [...new Set([...(product?.groupImages || []), ...(product?.images || [])])].map((src, i) => ({ src, id: product?._id, label: `Photo ${i + 1}` }));
  const start = Math.max(0, group ? photos.findIndex((p) => p.id === product._id) : 0);
  const strip = photos.slice(0, 4);
  const current = photos[selected || start] || photos[0];
  const options = product?.variantCount || 1;
  const hasOptions = options > 1 || (product?.variants && Object.keys(product.variants).length > 0);
  const name = product?.title || (options > 1 && product?.productGroupName) || product?.name;
  const url = `/products/${current?.id || product?._id}`;
  const soldOut = group ? product.soldOut : product?.quantity < 1 && options <= 1;
  const shownPrice = group?.find((o) => o._id === current?.id) || product;

  return (
    <article className="card group flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5">
      <div className="relative">
        <Link to={url} className="block aspect-square overflow-hidden">
          <img src={thumb(current?.src)} alt={name} loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${soldOut ? "opacity-50 grayscale" : ""}`} />
        </Link>
        {product?.discount > 0 && <span className="absolute left-2 top-2 rounded-full bg-wine px-2.5 py-0.5 text-xs font-bold text-white">{product.discount}% off</span>}
        <div className="absolute right-2 top-2"><Wish id={current?.id || product?._id} /></div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        {strip.length > 1 && (
          <div className="no-bar flex gap-1.5 overflow-x-auto">
            {strip.map((p, idx) => (
              <button type="button" key={p.id + p.src} onMouseEnter={() => setSelected(idx)} onClick={() => setSelected(idx)} aria-label={p.label} aria-pressed={current === p}
                className={`h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 touch:h-11 touch:w-11 ${current === p ? "border-wine" : "border-transparent"}`}>
                <img src={thumb(p.src)} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
            {photos.length > strip.length && <Link to={url} className="grid h-8 shrink-0 place-items-center px-1 text-sm font-bold text-ink/60 touch:h-11">+{photos.length - strip.length}</Link>}
          </div>
        )}
        <Link to={url} className="line-clamp-2 font-semibold leading-snug hover:text-wine touch:min-h-11 md:text-lg">{name}</Link>
        <div className="mt-auto flex items-end justify-between gap-2">
          <div>
            {hasOptions && <p className="text-xs font-semibold text-resin">{product.matched ? `${product.matched} of ${options} options match` : options > 1 ? `${options} options` : "Options"}</p>}
            <p className="font-display text-xl font-bold text-wine">
              {product?.priceVaries ? <><span className="text-sm font-medium text-ink/60">from </span>{money(product.lowest)}</> : <>
                {money(finalPrice(shownPrice))}
                {shownPrice?.discount > 0 && <del className="ml-1.5 text-sm font-medium text-ink/45">{money(shownPrice.price)}</del>}
              </>}
            </p>
          </div>
          {hasOptions ? <Link to={url} className="btn-line shrink-0 px-4 text-sm">Choose</Link>
            : soldOut ? <span className="pb-2 text-sm font-semibold text-ink/50">Sold out</span>
            : <Cart id={product?._id} />}
        </div>
      </div>
    </article>
  );
}
