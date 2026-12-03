import { Helmet } from "react-helmet-async";
import { Link, useLocation } from "react-router-dom";
import BrandMark from "../../../Components/BrandMark";
import { MdFavorite, MdLocalShipping } from "react-icons/md";
import usePurchased from "../../../Hooks/usePurchased";
import OrderCard, { useOrderItems } from "../../../Components/OrderCard";
import { Empty, PageHead } from "../../../Components/ui";

/** After delivery: a thank-you that opens the reviews of what was bought, one button per product. */
function Thanks({ order }) {
  const { items } = useOrderItems(order);
  const products = [...new Map((items || []).map((i) => [i.productId || i.name, i])).values()];
  return products.map((i) => (
    <Link key={i._id} to={`/products/${i.productId || i.name}#reviews`} className="btn-wine min-h-12 w-full">
      <MdFavorite aria-hidden="true" className="shrink-0 text-xl" />
      <span className="truncate">Say thanks!{products.length > 1 ? ` · ${i.name}` : ""}</span>
    </Link>
  ));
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
              {o.status === "delivered" && !o.returnedAt && o.courier?.event !== "returned" && <Thanks order={o} />}
            </OrderCard>
          ))}
        </div>
      )}
    </>
  );
}
