import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import BrandMark from "../../../Components/BrandMark";
import { MdChevronRight, MdFavoriteBorder, MdLocalShipping, MdReplay } from "react-icons/md";
import usePurchased from "../../../Hooks/usePurchased";
import useAuth from "../../../Hooks/useAuth";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useCart from "../../../Hooks/useCart";
import Dialog from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";
import OrderCard, { useOrderItems } from "../../../Components/OrderCard";
import { Empty, PageHead, Photo } from "../../../Components/ui";

/** What a delivered order offers: buy the same again, or say thanks with a review. */
function Delivered({ order }) {
  const { items } = useOrderItems(order);
  const { user } = useAuth();
  const axiosPublic = useAxiosPublic();
  const navigate = useNavigate();
  const [, refetchCart] = useCart();
  const [busy, setBusy] = useState(false);
  const [thanking, setThanking] = useState(false);
  const products = [...new Map((items || []).map((i) => [i.productId || i.name, i])).values()];

  const reorder = async () => {
    setBusy(true);
    const missed = [];
    for (const i of items) {
      try {
        await axiosPublic.post("/cart", { email: user.email, productId: i.productId, quantity: i.orderedQuantity, code: i.code || undefined, variant: i.variantName ? { name: i.variantName } : undefined });
      } catch (err) {
        missed.push({ name: i.name, err });
      }
    }
    await refetchCart();
    setBusy(false);
    if (missed.length === items.length) return failed(missed[0].err, "Could not add these to your cart.");
    if (missed.length) toast.error(`Not added: ${missed.map((m) => m.name).join(", ")}`, { duration: 8000 });
    navigate("/dashboard/cart");
  };

  return (
    <div className="flex gap-2">
      <button type="button" className="btn-line min-h-12 flex-1" disabled={!items?.length} onClick={() => setThanking(true)}>
        <MdFavoriteBorder aria-hidden="true" className="shrink-0 text-xl" />Say thanks!
      </button>
      <button type="button" className="btn-wine min-h-12 flex-1" disabled={busy || !items?.length} onClick={reorder}>
        <MdReplay aria-hidden="true" className="shrink-0 text-xl" />{busy ? "Adding..." : "Reorder"}
      </button>
      {thanking && (
        <Dialog title="Say thanks!" onClose={() => setThanking(false)}>
          <p className="mb-2 text-ink/60">Pick a product to leave your review.</p>
          <ul className="divide-y divide-ink/10">
            {products.map((i) => (
              <li key={i._id}>
                <Link to={`/products/${i.productId || i.name}#reviews`} className="flex min-h-16 items-center gap-3 py-2 hover:text-wine">
                  <Photo src={i.images?.[0]} className="h-12 w-12 shrink-0 rounded-lg" />
                  <span className="line-clamp-2 min-w-0 flex-1 font-semibold leading-snug">{i.name}</span>
                  <MdChevronRight aria-hidden="true" className="shrink-0 text-2xl text-ink/45" />
                </Link>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </div>
  );
}

export default function Purchase() {
  const [orders] = usePurchased();
  const justOrdered = useLocation().state?.placed;

  return (
    <>
      <Helmet><title>All About Craft BD | My orders</title></Helmet>
      <PageHead title="My orders" sub="Follow each order from our shop to your door." />
      {justOrdered && (
        <div role="status" className="card mb-4 flex flex-col items-center gap-2 p-6 text-center">
          <BrandMark mode="arrive" className="h-32 w-32" />
          <p className="font-display text-2xl font-bold">Your order is placed</p>
          <p className="text-ink/60">We will call you to confirm it. You can follow it below.</p>
        </div>
      )}
      {orders.length === 0 ? (
        <Empty icon={<MdLocalShipping />} title="No orders yet" text="Your orders and their progress will show here." />
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <OrderCard key={o._id} order={o}>
              {o.status === "delivered" && !o.returnedAt && o.courier?.event !== "returned" && <Delivered order={o} />}
            </OrderCard>
          ))}
        </div>
      )}
    </>
  );
}
