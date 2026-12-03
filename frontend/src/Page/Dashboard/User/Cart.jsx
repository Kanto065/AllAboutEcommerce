import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { MdOutlineShoppingBag } from "react-icons/md";
import useCart from "../../../Hooks/useCart";
import useAuth from "../../../Hooks/useAuth";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import usePurchased from "../../../Hooks/usePurchased";
import CheckoutForm from "../../../Components/CheckoutForm";
import { failed } from "../../../Components/notify";
import { Empty, PageHead, finalPrice } from "../../../Components/ui";
import CartItem from "./CartItem";

export default function Cart() {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const [cart, refetch] = useCart();
  const [, , reload] = usePurchased();
  const navigate = useNavigate();

  const subtotal = cart.reduce((s, p) => s + finalPrice(p) * p.orderedQuantity, 0);
  const full = cart.reduce((s, p) => s + Number(p.price) * p.orderedQuantity, 0);
  const problem = cart.some((p) => p.quantity < 1 || p.orderedQuantity < 1 || p.orderedQuantity > p.quantity);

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
    } catch (err) {
      failed(err, "The order was not created.");
    }
  };

  return (
    <>
      <Helmet><title>All About Craft BD | Cart</title></Helmet>
      <PageHead title="Your cart" sub={cart.length ? `${cart.length} ${cart.length === 1 ? "item" : "items"}` : null} />
      {cart.length === 0 ? (
        <Empty icon={<MdOutlineShoppingBag />} title="Your cart is empty" text="Add resin, molds or flowers and they will wait here." />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
          <ul className="space-y-3">
            {cart.map((p) => <CartItem key={`${p._id}-${p.variant?.name || ""}`} product={p} reload={refetch} />)}
          </ul>
          <section className="card p-5 xl:sticky xl:top-36">
            <h2 className="mb-4 font-display text-2xl font-bold">Delivery details</h2>
            <CheckoutForm subtotal={subtotal} saved={full - subtotal} count={cart.length} disabled={problem}
              blocked={problem ? "Fix or remove the items marked in red before ordering." : ""} onSubmit={place} />
          </section>
        </div>
      )}
    </>
  );
}
