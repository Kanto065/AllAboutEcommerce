import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { MdPersonOutline, MdOutlineShoppingBag, MdFavoriteBorder, MdLocalShipping, MdLogout } from "react-icons/md";
import toast from "react-hot-toast";
import useAuth from "../Hooks/useAuth";
import useManager from "../Hooks/useManager";
import ManagerMenu from "../Components/Manager/ManagerMenu";
import useCart from "../Hooks/useCart";
import useWish from "../Hooks/useWish";
import usePurchased, { notDelivered } from "../Hooks/usePurchased";
import { failed } from "../Components/notify";

export default function Dashboard() {
  const { logOut } = useAuth();
  const { admin, manager } = useManager();
  const [cart] = useCart();
  const [wish] = useWish();
  const [orders] = usePurchased();
  const navigate = useNavigate();

  const mine = [["/dashboard/purchase", "My orders", MdLocalShipping, notDelivered(orders)], ["/dashboard/cart", "Cart", MdOutlineShoppingBag, cart.length], ["/dashboard/wishlist", "Wishlist", MdFavoriteBorder, wish.length]];
  const sidebar = [["/dashboard", "Profile", MdPersonOutline], mine[1], mine[0], mine[2]];
  // the phone's account page lists the same places
  const hub = [["My account", mine]];

  const signOut = async () => {
    try {
      await logOut();
      toast.success("Signed out");
      navigate("/");
    } catch (err) {
      failed(err);
    }
  };

  const link = ([to, label, Icon, count]) => (
    <NavLink key={to} to={to} end={to === "/dashboard"}
      className={({ isActive }) => `flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold lg:rounded-xl ${isActive ? "bg-wine text-white" : "border border-ink/10 bg-surface hover:bg-wine-tint hover:text-wine lg:border-0"}`}>
      <Icon className="text-xl" /> <span className="whitespace-nowrap lg:flex-1">{label}</span>
      {count > 0 && <span className="rounded-full bg-ink/10 px-2 text-xs">{count}</span>}
    </NavLink>
  );

  return (
    <div className={`wrap grid min-h-[100svh] grid-cols-1 content-start items-start gap-5 py-3 lg:grid-cols-[250px_1fr] lg:py-5 ${manager ? "pb-[calc(10rem+env(safe-area-inset-bottom))] lg:pb-8" : ""}`}>
      {/* phones use the tab bar (and the account page or the manager's menu) instead */}
      <nav aria-label={manager ? "Manager" : "Account"} className="hidden lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-7rem)] lg:space-y-1 lg:overflow-y-auto lg:rounded-2xl lg:bg-surface lg:p-3 lg:shadow-card">
        {manager ? <ManagerMenu /> : (
          <>
            <p className="px-4 text-xs font-bold text-ink/45">My account</p>
            {sidebar.map(link)}
            <button type="button" onClick={signOut} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-4 text-sm font-semibold text-red-600 hover:bg-red-50">
              <MdLogout className="text-xl" /> Sign out
            </button>
          </>
        )}
      </nav>
      <div className={`min-w-0 ${admin ? "admin" : ""}`}><Outlet context={{ hub, signOut }} /></div>
    </div>
  );
}
