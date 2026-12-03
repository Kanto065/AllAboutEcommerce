import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import { IoIosClose } from "react-icons/io";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import usePurchased from "../../Hooks/usePurchased";
import CheckoutForm from "../CheckoutForm";
import { failed } from "../notify";
import { finalPrice, money } from "../ui";

// "Buy now": order the chosen options directly, without going through the cart.
export default function SingleOrder({ items, className = "" }) {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const [, refetch] = usePurchased();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const subtotal = items.reduce((s, i) => s + finalPrice(i) * i.quantity, 0);
  const full = items.reduce((s, i) => s + Number(i.price) * i.quantity, 0);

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
    } catch (err) {
      failed(err, "The order was not created.");
    }
  };

  return (
    <>
      <button type="button" onClick={start} className={`btn border-2 border-wine bg-white text-wine hover:bg-wine-tint ${className}`}>Buy now</button>
      {open && (
        <div className="sheet-back" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Checkout" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold">Checkout</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full text-4xl hover:bg-mist"><IoIosClose /></button>
            </div>
            <ul className="mb-4 space-y-2">
              {items.map((i) => (
                <li key={i.productId} className="flex items-center gap-3">
                  <img src={i.image} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <span className="flex-1 font-medium">{i.name} × {i.quantity}</span>
                  <span className="font-semibold">{money(finalPrice(i) * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <CheckoutForm subtotal={subtotal} saved={full - subtotal} onSubmit={place} />
          </div>
        </div>
      )}
    </>
  );
}
