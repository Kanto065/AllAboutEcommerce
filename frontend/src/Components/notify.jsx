import toast from "react-hot-toast";
import { Link } from "react-router-dom";

// Non-blocking feedback: shoppers keep browsing and can jump to the cart when ready.
export const addedToCart = (text = "Added to your cart") =>
  toast.success((t) => (
    <span className="flex items-center gap-3">
      {text}
      <Link to="/dashboard/cart" onClick={() => toast.dismiss(t.id)} className="font-bold text-wine underline">View cart</Link>
    </span>
  ), { id: "cart" });

export const failed = (err, fallback = "Something went wrong. Please try again.") =>
  toast.error(err?.response?.data?.error || err?.response?.data?.message || fallback);
