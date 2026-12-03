import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation } from "react-router-dom";
import BrandMark from "../../../Components/BrandMark";
import { MdLocalShipping } from "react-icons/md";
import toast from "react-hot-toast";
import usePurchased from "../../../Hooks/usePurchased";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import OrderCard from "../../../Components/OrderCard";
import { failed } from "../../../Components/notify";
import { Empty, PageHead } from "../../../Components/ui";

export default function Purchase() {
  const [orders, refetch] = usePurchased();
  const axiosPublic = useAxiosPublic();
  const [busy, setBusy] = useState("");
  const justOrdered = useLocation().state?.placed;

  const received = async (id) => {
    setBusy(id);
    try {
      await axiosPublic.patch(`/updateorder/${id}`, { status: "delivered" });
      await refetch();
      toast.success("Thanks for confirming");
    } catch (err) {
      failed(err);
    } finally {
      setBusy("");
    }
  };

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
              {o.status === "on the way" && o.courier?.event !== "returned" && <button type="button" className="btn-wine" disabled={busy === o._id} onClick={() => received(o._id)}>I received it</button>}
            </OrderCard>
          ))}
        </div>
      )}
    </>
  );
}
