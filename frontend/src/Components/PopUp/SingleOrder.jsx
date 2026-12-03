import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import usePurchased from "../../Hooks/usePurchased";
import Checkout from "../Checkout";
import { failed } from "../notify";

// "Buy now": order the chosen options directly, without going through the cart.
export default function SingleOrder({ items, className = "" }) {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const [, refetch] = usePurchased();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const start = () => {
    if (!user) return navigate("/login", { state: { from: pathname } });
    if (!items.length) return toast.error("Choose a quantity first.");
    setOpen(true);
  };

  const place = async (details) => {
    try {
      const res = await axiosPublic.post(`/singleOrder/${details.email}`, {
        ...details,
        items: items.map((i) => ({ productId: i.productId, orderedQuantity: i.quantity, code: i.code })),
      });
      if (!res?.data?.orderResult?.insertedId) return failed(null, "The order was not created.");
      refetch();
      navigate("/dashboard/purchase", { state: { placed: true } });
      return true;
    } catch (err) {
      failed(err, "The order was not created.");
    }
  };

  return (
    <>
      <button type="button" onClick={start} className={`btn border-2 border-wine bg-surface text-wine hover:bg-wine-tint ${className}`}>Buy now</button>
      {open && <Checkout lines={items.map((i) => ({ ...i, key: i.productId }))} onSubmit={place} onClose={() => setOpen(false)} />}
    </>
  );
}
