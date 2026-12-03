import { thumb } from "../../../img";
import { useState } from "react";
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
  const remove = () => run(() => axiosPublic.delete(`/cart`, { params: { email: databaseUser?.email, productId: product._id, variant: product.variant?.name } }));

  return (
    <li className={`card flex gap-3 p-3 ${soldOut || short ? "ring-2 ring-red-300" : ""} ${busy ? "opacity-60" : ""}`}>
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
    </li>
  );
}
