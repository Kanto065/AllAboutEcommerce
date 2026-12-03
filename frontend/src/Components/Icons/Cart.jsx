import { useState } from "react";
import { IoMdAdd } from "react-icons/io";
import { useLocation, useNavigate } from "react-router-dom";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import useCart from "../../Hooks/useCart";
import { addedToCart, failed } from "../notify";

export default function Cart({ id }) {
  const { user } = useAuth();
  const axiosPublic = useAxiosPublic();
  const [, refetch] = useCart();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!user) return navigate("/login", { state: { from: pathname } });
    setBusy(true);
    try {
      await axiosPublic.post(`/cart`, { email: user.email, productId: id, quantity: 1, code: "CODE1" });
      refetch();
      addedToCart();
    } catch (err) {
      failed(err, "Could not add to cart.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={add} disabled={busy} aria-label="Add to cart" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-wine text-2xl text-white transition hover:bg-wine-dark active:scale-90 disabled:opacity-50">
      <IoMdAdd />
    </button>
  );
}
