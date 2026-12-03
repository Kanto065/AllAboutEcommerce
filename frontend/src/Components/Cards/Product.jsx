import { useState } from "react";
import { Link } from "react-router-dom";
import Wish from "../Icons/Wish";
import Cart from "../Icons/Cart";
import { finalPrice, money } from "../ui";

export default function Product({ product }) {
  const [selected, setSelected] = useState(0);
  const images = [...new Set([...(product?.groupImages || []), ...(product?.images || [])])];
  const options = product?.variantCount || 1;
  const hasOptions = options > 1 || (product?.variants && Object.keys(product.variants).length > 0);
  const name = (options > 1 && product?.productGroupName) || product?.name;
  const url = `/products/${product?.name}`;
  const soldOut = product?.quantity < 1 && options <= 1;

  return (
    <article className="card group flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5">
      <div className="relative">
        <Link to={url} className="block aspect-square overflow-hidden">
          <img src={images[selected]} alt={name} loading="lazy" className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${soldOut ? "opacity-50 grayscale" : ""}`} />
        </Link>
        {product?.discount > 0 && <span className="absolute left-2 top-2 rounded-full bg-wine px-2.5 py-0.5 text-xs font-bold text-white">{product.discount}% off</span>}
        <div className="absolute right-2 top-2"><Wish id={product?._id} /></div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        {images.length > 1 && (
          <div className="no-bar flex gap-1.5 overflow-x-auto">
            {images.slice(0, 5).map((img, idx) => (
              <button type="button" key={img} onMouseEnter={() => setSelected(idx)} onClick={() => setSelected(idx)} aria-label={`Photo ${idx + 1}`}
                className={`h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 touch:h-11 touch:w-11 ${selected === idx ? "border-wine" : "border-transparent"}`}>
                <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <Link to={url} className="line-clamp-2 font-semibold leading-snug hover:text-wine touch:min-h-11 md:text-lg">{name}</Link>
        <div className="mt-auto flex items-end justify-between gap-2">
          <div>
            {hasOptions && <p className="text-xs font-semibold text-resin">{options > 1 ? `${options} options` : "Options"}</p>}
            <p className="font-display text-xl font-bold text-wine">
              {money(finalPrice(product))}
              {product?.discount > 0 && <del className="ml-1.5 text-sm font-medium text-ink/45">{money(product.price)}</del>}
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
