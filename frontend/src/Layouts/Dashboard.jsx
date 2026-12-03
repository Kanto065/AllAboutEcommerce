import { useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { MdPersonOutline, MdOutlineShoppingBag, MdFavoriteBorder, MdLocalShipping, MdListAlt, MdInventory2, MdCategory, MdStarOutline, MdImage, MdPeopleOutline, MdLogout } from "react-icons/md";
import toast from "react-hot-toast";
import useAuth from "../Hooks/useAuth";
import useDatabaseUser from "../Hooks/useDatabaseUser";
import useCart from "../Hooks/useCart";
import useWish from "../Hooks/useWish";
import usePurchased from "../Hooks/usePurchased";
import { failed } from "../Components/notify";

const A = "/dashboard/Admin";

export default function Dashboard() {
  const { logOut } = useAuth();
  const [me] = useDatabaseUser();
  const [cart] = useCart();
  const [wish] = useWish();
  const [orders] = usePurchased();
  const navigate = useNavigate();
  const nav = useRef(null);
  const { pathname } = useLocation();

  const admin = me?.role === "admin";

  // on a phone the menu is a swipeable row: keep the current page's tab in view
  useEffect(() => {
    const tab = nav.current.querySelector("[aria-current=page]");
    if (tab) nav.current.scrollLeft = tab.offsetLeft - (nav.current.clientWidth - tab.offsetWidth) / 2;
  }, [pathname, admin]);

  const profile = ["/dashboard", "Profile", MdPersonOutline];
  const groups = admin
    ? [
        ["Sales", [[`${A}/orders`, "Orders", MdListAlt, orders.length]]],
        ["Catalogue", [[`${A}/allProducts`, "Products", MdInventory2], [`${A}/allmaincategories`, "Main categories", MdCategory], [`${A}/allcategories`, "Categories", MdCategory], [`${A}/allsubcategories`, "Sub categories", MdCategory]]],
        ["Shop front", [[`${A}/allTopSells`, "Featured", MdStarOutline], [`${A}/allBanners`, "Banners & notice", MdImage]]],
        ["People", [[`${A}/allusers`, "Users", MdPeopleOutline], profile]],
      ]
    : [["My account", [profile, ["/dashboard/cart", "Cart", MdOutlineShoppingBag, cart.length], ["/dashboard/purchase", "My orders", MdLocalShipping, orders.length], ["/dashboard/wishlist", "Wishlist", MdFavoriteBorder, wish.length]]]];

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
      className={({ isActive }) => `flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold lg:rounded-xl ${isActive ? "bg-wine text-white" : "border border-ink/10 bg-white hover:bg-wine-tint hover:text-wine lg:border-0"}`}>
      <Icon className="text-xl" /> <span className="whitespace-nowrap lg:flex-1">{label}</span>
      {count > 0 && <span className="rounded-full bg-ink/10 px-2 text-xs">{count}</span>}
    </NavLink>
  );

  return (
    <div className="wrap grid min-h-[100svh] grid-cols-1 content-start items-start gap-5 py-5 lg:grid-cols-[250px_1fr]">
      <nav ref={nav} aria-label="Account" className="no-bar relative -mx-4 flex gap-2 overflow-x-auto px-4 lg:sticky lg:top-36 lg:mx-0 lg:block lg:space-y-4 lg:rounded-2xl lg:bg-white lg:p-3 lg:shadow-card">
        {groups.map(([title, items]) => (
          <div key={title} className="contents lg:block lg:space-y-1">
            <p className="hidden px-4 text-xs font-bold text-ink/45 lg:block">{title}</p>
            {items.map(link)}
          </div>
        ))}
        <button type="button" onClick={signOut} className="flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold text-red-600 hover:bg-red-50 lg:w-full lg:rounded-xl">
          <MdLogout className="text-xl" /> Sign out
        </button>
      </nav>
      <div className={`min-w-0 ${admin ? "admin" : ""}`}><Outlet /></div>
    </div>
  );
}
