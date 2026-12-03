import { thumb } from "../../../img";
import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { MdDeleteOutline } from "react-icons/md";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useDatabaseUser from "../../../Hooks/useDatabaseUser";
import { failed } from "../../../Components/notify";
import { Stepper, finalPrice, money } from "../../../Components/ui";

export default function CartItem({ product, reload }) {
  const [databaseUser] = useDatabaseUser();
  const axiosPublic = useAxiosPublic();
  const [busy, setBusy] = useState(false);
  const qty = product.orderedQuantity || 0;
  const soldOut = product.quantity < 1;
  const short = !soldOut && qty > product.quantity;
  const url = `/products/${product._id}`;

  const run = async (request) => {
    setBusy(true);
    try {
      await request();
      await reload();
    } catch (err) {
      failed(err, "Your cart was not updated.");
    } finally {
      setBusy(false);
    }
  };
  const setQty = (quantity) => run(() => axiosPublic.patch(`/cart`, { email: databaseUser?.email, productId: product._id, variant: product.variant, quantity }));
  const putBack = async () => {
    try {
      await axiosPublic.post(`/cart`, { email: databaseUser?.email, productId: product._id, variant: product.variant, quantity: qty, code: product.code });
      await reload();
    } catch (err) {
      failed(err, "Could not put it back.");
    }
  };
  const remove = () => run(async () => {
    await axiosPublic.delete(`/cart`, { params: { email: databaseUser?.email, productId: product._id, variant: product.variant?.name } });
    // nothing to put back once it is sold out
    toast((t) => (
      <span className="flex items-center gap-3">
        Removed from your cart
        {!soldOut && <button type="button" className="min-h-11 font-bold text-wine underline" onClick={() => { toast.dismiss(t.id); putBack(); }}>Undo</button>}
      </span>
    ), { id: `removed-${product._id}`, duration: 8000 });
  });

  // swipe left to remove. Only a clearly sideways drag counts, and never one that starts at the screen edge.
  const row = useRef(null);
  const from = useRef(null);
  const pulled = useRef(0);
  const slide = (x) => { pulled.current = x; row.current.style.translate = x ? `${x}px` : ""; };
  const swipe = {
    onTouchStart: (e) => {
      const t = e.touches[0];
      from.current = e.touches.length === 1 && t.clientX > 24 && t.clientX < window.innerWidth - 24 ? t : null;
    },
    onTouchMove: (e) => {
      if (!from.current || busy) return;
      const x = e.touches[0].clientX - from.current.clientX;
      const y = e.touches[0].clientY - from.current.clientY;
      if (!pulled.current && Math.abs(y) > Math.abs(x)) from.current = null; // the page is scrolling
      else if (x < -10 || pulled.current) slide(Math.min(0, x));
    },
    onTouchEnd: () => {
      const far = -pulled.current > row.current.offsetWidth * 0.4;
      from.current = null;
      slide(0);
      if (far) remove();
    },
    onTouchCancel: () => { from.current = null; slide(0); },
  };

  return (
    <li className="relative touch-pan-y rounded-2xl bg-red-600">
      <span aria-hidden="true" className="absolute inset-y-0 right-5 grid place-items-center font-bold text-white">Remove</span>
      <div ref={row} {...swipe} className={`card relative flex gap-3 p-3 transition-[translate] ${soldOut || short ? "ring-2 ring-red-300" : ""} ${busy ? "opacity-60" : ""}`}>
      <Link to={url} className="shrink-0">
        <img src={thumb(product.images?.[0])} alt="" className={`h-24 w-24 rounded-xl object-cover ${soldOut ? "grayscale" : ""}`} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start gap-2">
          <Link to={url} className="line-clamp-2 flex-1 font-semibold hover:text-wine touch:min-h-11">
            {product.name}{product.variant?.name ? ` (${product.variant.name})` : ""}
          </Link>
          <button type="button" onClick={remove} disabled={busy} aria-label={`Remove ${product.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-xl text-ink/50 hover:bg-red-50 hover:text-red-600">
            <MdDeleteOutline />
          </button>
        </div>
        {soldOut && <p className="text-sm font-semibold text-red-600">Sold out. Remove it to order.</p>}
        {short && (
          <button type="button" onClick={() => setQty(product.quantity)} className="self-start text-sm font-semibold text-red-600 underline touch:min-h-11">
            Only {product.quantity} left. Use {product.quantity}
          </button>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          {!soldOut && <Stepper value={qty} min={1} max={product.quantity} onChange={(n) => !busy && setQty(n)} />}
          <p className="ml-auto font-display text-xl font-bold text-wine">
            {money(finalPrice(product) * qty)}
            {product.discount > 0 && <del className="ml-1.5 text-sm font-medium text-ink/45">{money(product.price * qty)}</del>}
          </p>
        </div>
      </div>
      </div>
    </li>
  );
}
