import toast from "react-hot-toast";

// Toasts are drawn outside the router, so nothing in them may use <Link> or router hooks (it blanks the whole page).
const viewCart = async (id) => {
  toast.dismiss(id);
  (await import("../Routes/MainRoute")).default.navigate("/dashboard/cart");
};

// Non-blocking feedback: shoppers keep browsing and can jump to the cart when ready.
export const addedToCart = (text = "Added to your cart") =>
  toast.success((t) => (
    <span className="flex items-center gap-3">
      {text}
      <button type="button" onClick={() => viewCart(t.id)} className="min-h-11 font-bold text-wine underline">View cart</button>
    </span>
  ), { id: "cart" });

export const failed = (err, fallback = "Something went wrong. Please try again.") =>
  toast.error(err?.response?.data?.error || err?.response?.data?.message || fallback);
