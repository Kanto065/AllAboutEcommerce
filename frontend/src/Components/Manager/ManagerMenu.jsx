import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { MdCategory, MdDashboard, MdExpandMore, MdImage, MdInventory2, MdListAlt, MdLogout, MdPeopleOutline, MdPersonOutline, MdStarOutline, MdStorefront } from "react-icons/md";
import toast from "react-hot-toast";
import useAuth from "../../Hooks/useAuth";
import usePurchased from "../../Hooks/usePurchased";
import { A } from "../../Hooks/useManager";
import { failed } from "../notify";

// The manager's sections: the same list in the phone's menu and the desktop sidebar.
const CATEGORIES = [[`${A}/allmaincategories`, "Main categories"], [`${A}/allcategories`, "Categories"], [`${A}/allsubcategories`, "Sub categories"]];

const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-4 text-left font-semibold";
const tone = ({ isActive }) => `${row} ${isActive ? "bg-wine text-white" : "hover:bg-wine-tint hover:text-wine"}`;

export default function ManagerMenu({ onNavigate }) {
  const { logOut } = useAuth();
  const [waiting] = usePurchased(); // for a manager: every order still to confirm or send
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const signOut = async () => {
    try {
      await logOut();
      toast.success("Signed out");
      onNavigate?.();
      navigate("/");
    } catch (err) {
      failed(err);
    }
  };

  const item = ([to, label, Icon, count]) => (
    <NavLink key={to} to={to} end={to === A} onClick={onNavigate} className={tone}>
      <Icon aria-hidden="true" className="shrink-0 text-xl" />
      <span className="min-w-0 flex-1">{label}</span>
      {count > 0 && <span className="rounded-full bg-ink/10 px-2 text-xs">{count}</span>}
    </NavLink>
  );

  return (
    <div className="space-y-1">
      {[[A, "Dashboard", MdDashboard], [`${A}/orders`, "Orders", MdListAlt, waiting.length], [`${A}/allProducts`, "Products", MdInventory2], [`${A}/allTopSells`, "Featured", MdStarOutline], [`${A}/allBanners`, "Banners & notice", MdImage]].map(item)}
      <details className="group" open={/categories/i.test(pathname) || undefined}>
        <summary className={`${row} cursor-pointer list-none hover:bg-wine-tint hover:text-wine`}>
          <MdCategory aria-hidden="true" className="shrink-0 text-xl" /> <span className="flex-1">Categories</span>
          <MdExpandMore aria-hidden="true" className="text-2xl transition group-open:rotate-180" />
        </summary>
        <div className="space-y-1 pl-8">
          {CATEGORIES.map(([to, label]) => <NavLink key={to} to={to} onClick={onNavigate} className={tone}>{label}</NavLink>)}
        </div>
      </details>
      {item([`${A}/allusers`, "Users", MdPeopleOutline])}
      <div className="space-y-1 border-t border-ink/10 pt-2">
        {item(["/dashboard/editprofile", "My profile", MdPersonOutline])}
        <Link to="/" onClick={onNavigate} className={`${row} hover:bg-wine-tint hover:text-wine`}><MdStorefront aria-hidden="true" className="text-xl" /> View shop</Link>
        <button type="button" onClick={signOut} className={`${row} text-red-600 hover:bg-red-50`}><MdLogout aria-hidden="true" className="text-xl" /> Sign out</button>
      </div>
    </div>
  );
}
