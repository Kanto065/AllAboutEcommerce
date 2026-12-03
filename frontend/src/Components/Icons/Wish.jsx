import { MdFavoriteBorder, MdOutlineFavorite } from "react-icons/md";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import useWish from "../../Hooks/useWish";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import useAuth from "../../Hooks/useAuth";
import { failed } from "../notify";

export default function Wish({ id }) {
  const axiosPublic = useAxiosPublic();
  const [wish, refetch] = useWish();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const saved = wish?.some((item) => item?._id === id);

  const toggle = async () => {
    if (!user) return navigate("/login", { state: { from: pathname } });
    try {
      if (saved) await axiosPublic.delete(`/wishlist`, { params: { email: user.email, productId: id } });
      else await axiosPublic.post(`/wishlist`, { email: user.email, productId: id });
      await refetch();
      toast.success(saved ? "Removed from wishlist" : "Saved to wishlist", { id: "wish" });
    } catch (err) {
      failed(err, "Wishlist was not updated.");
    }
  };

  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      className="grid h-11 w-11 place-items-center rounded-full bg-surface/95 text-wine shadow-card transition active:scale-90">
      {saved ? <MdOutlineFavorite size={22} /> : <MdFavoriteBorder size={22} />}
    </button>
  );
}
