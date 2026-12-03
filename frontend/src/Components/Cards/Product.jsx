import { useState } from "react";
import { Link } from "react-router-dom";
import Wish from "../Icons/Wish";
import Cart from "../Icons/Cart";

export default function Product({ product }) {
  const [selected, setSelected] = useState(0);
  const images = [...new Set([...(product?.groupImages || []), ...(product?.images || [])])];
  const grouped = Boolean(product?.productGroupId);
  const hasOptions = grouped || (product?.variants && Object.keys(product.variants).length > 0);
  const name = grouped ? product?.productGroupName || product?.name : product?.name;
  const url = `/products/${product?.name}`;
  const price = parseInt(product?.price);
  const finalPrice = price - (price / 100) * (product?.discount || 0);
  const soldOut = product?.quantity < 1 && !grouped;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-card transition hover:-translate-y-0.5">
      <div className="relative">
        <Link to={url} className="block aspect-square overflow-hidden">
          <img src={images[selected]} alt={name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        </Link>
        {product?.discount > 0 && !grouped && (
          <span className="absolute left-2 top-2 rounded-full bg-wine px-2.5 py-0.5 text-xs font-bold text-white">{product.discount}% off</span>
        )}
        <div className="absolute right-2 top-2">
          <Wish id={product?._id} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        {images.length > 1 && (
          <div className="no-bar flex gap-1.5 overflow-x-auto">
            {images.slice(0, 6).map((img, idx) => (
              <button key={img} onMouseEnter={() => setSelected(idx)} onClick={() => setSelected(idx)} aria-label={`Photo ${idx + 1}`}
                className={`h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 ${selected === idx ? "border-wine" : "border-transparent"}`}>
                <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <Link to={url} className="line-clamp-2 font-semibold leading-snug hover:text-wine md:text-lg">{name}</Link>
        <div className="mt-auto flex items-center justify-between gap-2">
          {hasOptions ? (
            <Link to={url} className="btn-line w-full text-sm">See options</Link>
          ) : (
            <>
              <p className="font-display text-xl font-bold text-wine">
                ৳{finalPrice}
                {product?.discount > 0 && <del className="ml-1.5 text-sm font-medium text-ink/45">৳{price}</del>}
              </p>
              {soldOut ? <span className="text-sm font-semibold text-coral">Stock out</span> : <Cart id={product?._id} />}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
