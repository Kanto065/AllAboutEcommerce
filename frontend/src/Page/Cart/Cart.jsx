import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { MdErrorOutline, MdOutlineShoppingBag } from "react-icons/md";
import useCart from "../../Hooks/useCart";
import useWish from "../../Hooks/useWish";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import usePurchased from "../../Hooks/usePurchased";
import Checkout, { Sums, totals } from "../../Components/Checkout";
import AddToCart from "../../Components/Icons/Cart";
import { failed } from "../../Components/notify";
import { Empty, PageHead, Photo, Spinner, finalPrice, money } from "../../Components/ui";
import { groupTitle, optionLabel } from "../../groups";
import CartItem from "./CartItem";

// options of one product sit together under its name
function grouped(cart) {
  const groups = new Map();
  for (const p of cart) {
    const key = p.productGroupId || p._id;
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  return [...groups];
}
const wrong = (p) => p.quantity < 1 || p.orderedQuantity < 1 || p.orderedQuantity > p.quantity;

export default function Cart() {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const [cart, refetch, { loading, error }] = useCart();
  const [, , reload] = usePurchased();
  const navigate = useNavigate();
  const [checkout, setCheckout] = useState(false);

  const lines = cart.map((p) => ({ key: `${p._id}-${p.variant?.name || ""}`, name: p.name, image: p.images?.[0], price: p.price, discount: p.discount, quantity: p.orderedQuantity }));
  const { subtotal } = totals(lines);
  const pieces = lines.reduce((s, l) => s + l.quantity, 0);
  const problems = cart.filter(wrong).length;
  const blocked = problems ? `Fix or remove ${problems === 1 ? "the item" : `the ${problems} items`} marked in red.` : "";

  const place = async (details) => {
    try {
      const res = await axiosPublic.post(`/cashOnDelivery/${user?.email}`, {
        ...details,
        variantName: cart.map((i) => i.variant?.name || "no-variant"),
      });
      if (!res?.data?.orderResult?.insertedId) return failed(null, "The order was not created.");
      reload();
      refetch();
      navigate("/dashboard/purchase", { state: { placed: true } });
      return true;
    } catch (err) {
      failed(err, "The order was not created.");
      // most often stock ran out meanwhile: show it on the lines
      refetch();
      setCheckout(false);
    }
  };

  const go = (className) => (
    <button type="button" className={`btn-wine ${className}`} disabled={!!problems} onClick={() => setCheckout(true)}>Checkout</button>
  );

  return (
    <main className="wrap flex min-h-[calc(100svh-8rem)] max-w-5xl flex-col py-3 lg:block lg:min-h-[70svh] lg:py-8">
      <Helmet><title>All About Craft BD | Cart</title></Helmet>
      <PageHead title="Your cart" sub={cart.length ? `${cart.length} ${cart.length === 1 ? "product" : "products"}, ${pieces} ${pieces === 1 ? "piece" : "pieces"}` : null}>
        {cart.length > 0 && <Link to="/products" className="btn-line text-sm max-lg:hidden">Continue shopping</Link>}
      </PageHead>
      {loading ? <Spinner />
        : error ? (
          <div role="alert" className="card flex flex-col items-center gap-3 p-8 text-center">
            <MdErrorOutline aria-hidden="true" className="text-4xl text-red-600" />
            <p>Your cart could not be loaded. Check your connection.</p>
            <button type="button" className="btn-wine" onClick={() => refetch()}>Try again</button>
          </div>
        ) : !cart.length ? <NoItems /> : (
          <>
            <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
              <div className="min-w-0 space-y-3">
                {grouped(cart).map(([key, options]) => {
                  const title = options.length > 1 ? options[0].productGroupName?.trim() || groupTitle(options) : "";
                  return (
                    <section key={key} aria-label={title || options[0].name} className="card overflow-hidden">
                      {title && (
                        <div className="flex items-baseline justify-between gap-3 border-b border-ink/10 bg-mist/60 px-3 py-2">
                          <h2 className="min-w-0 truncate font-display text-lg font-bold">{title}</h2>
                          <p className="shrink-0 text-sm tabular-nums text-ink/60">{options.length} options · <b className="text-ink">{money(options.reduce((s, p) => s + finalPrice(p) * p.orderedQuantity, 0))}</b></p>
                        </div>
                      )}
                      <ul className="divide-y divide-ink/10">
                        {options.map((p) => <CartItem key={`${p._id}-${p.variant?.name || ""}`} product={p} label={title ? optionLabel(p.name, title) : p.name} reload={refetch} />)}
                      </ul>
                    </section>
                  );
                })}
                <p className="px-1 text-center text-sm text-ink/50 lg:hidden">Swipe an item left to remove it.</p>
              </div>
              <section aria-label="Order summary" className="card space-y-4 p-4 lg:sticky lg:top-36 lg:p-5">
                <h2 className="font-display text-xl font-bold">Summary</h2>
                <Sums lines={lines} />
                <p className="text-sm text-ink/60">Cash on delivery. Choose Inside or Outside Dhaka at checkout.</p>
                {blocked && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{blocked}</p>}
                {go("w-full text-lg max-lg:hidden")}
              </section>
            </div>
            {/* phones: the total and the next step stay under the thumb */}
            <div className="flex-1" />
            <div className="buy-bar cart-bar sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[150] -mx-4 -mb-3 mt-4 flex items-center gap-3 border-t border-ink/10 bg-surface px-4 py-3 shadow-[0_-6px_16px_rgb(28_36_64/.08)] lg:hidden">
              <p className="min-w-0 flex-1 leading-tight">
                <span className="block font-display text-2xl font-bold tabular-nums">{money(subtotal)}</span>
                <span className={`block text-xs ${blocked ? "font-semibold text-red-700" : "text-ink/60"}`}>{blocked || "plus delivery"}</span>
              </p>
              {go("min-h-12 min-w-40 text-lg")}
            </div>
          </>
        )}
      {checkout && cart.length > 0 && <Checkout lines={lines} onSubmit={place} onClose={() => setCheckout(false)} />}
    </main>
  );
}

// An empty cart still offers the quickest way to fill it: what was saved for later.
function NoItems() {
  const [wish] = useWish();
  const saved = wish.filter((p) => p.quantity > 0).slice(0, 4);
  return (
    <div className="space-y-5">
      <Empty icon={<MdOutlineShoppingBag />} title="Your cart is empty" text="Add resin, molds or flowers and they will wait here." />
      {saved.length > 0 && (
        <section aria-labelledby="saved">
          <h2 id="saved" className="mb-2 font-display text-xl font-bold">From your wishlist</h2>
          <ul className="card divide-y divide-ink/10">
            {saved.map((p) => (
              <li key={p._id} className="flex items-center gap-3 p-3">
                <Photo src={p.images?.[0]} />
                <Link to={`/products/${p._id}`} className="min-w-0 flex-1 font-semibold touch:min-h-11"><span className="line-clamp-2">{p.name}</span><span className="text-wine">{money(finalPrice(p))}</span></Link>
                <AddToCart id={p._id} name={p.name} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
