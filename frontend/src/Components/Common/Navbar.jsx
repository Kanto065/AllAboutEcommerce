import { thumb } from "../../img";
import { useEffect, useState, useMemo } from "react";
import { CgProfile } from "react-icons/cg";
import { FaHome } from "react-icons/fa";
import { IoIosArrowBack, IoIosClose, IoMdAdd, IoMdRemove } from "react-icons/io";
import { IoSearch } from "react-icons/io5";
import { MdArrowBack, MdDashboard, MdInventory2, MdListAlt, MdLocalShipping, MdMenu, MdMoreHoriz, MdOutlineFavoriteBorder, MdOutlineShoppingBag } from "react-icons/md";
import useAuth from "../../Hooks/useAuth";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import { Link, useLocation } from "react-router-dom";
import InstallApp from "./InstallApp";
import Dialog from "../Dialog";
import useMainCategories from "../../Hooks/useMainCategories";
import useCategories from "../../Hooks/useCategories";
import useSubCategories from "../../Hooks/useSubCategories";
import useCart from "../../Hooks/useCart";
import usePurchased, { notDelivered } from "../../Hooks/usePurchased";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import useWish from "../../Hooks/useWish";
import useManager, { A } from "../../Hooks/useManager";
import ManagerMenu from "../Manager/ManagerMenu";
import ManagerSearch from "../Manager/ManagerSearch";

const PAGES = {
  Admin: "Dashboard",
  editprofile: "Edit profile", cart: "Your cart", purchase: "My orders", wishlist: "Wishlist",
  "Admin/orders": "Orders", "Admin/allProducts": "Products", "Admin/allTopSells": "Featured", "Admin/allBanners": "Banners & notice",
  "Admin/allmaincategories": "Main categories", "Admin/allcategories": "Categories", "Admin/allsubcategories": "Sub categories", "Admin/allusers": "Users",
};

/** Title and back target of an account sub page, or null for the account page itself. */
function pageHeader(path) {
  const rest = path.slice("/dashboard/".length).replace(/^Admin\/?$/i, "Admin");
  if (!rest) return null;
  if (PAGES[rest]) return { title: PAGES[rest], back: "/dashboard", to: "account" };
  if (rest.startsWith("Admin/allProducts/")) return { title: rest.endsWith("/new") ? "New product" : "Edit product", back: "/dashboard/Admin/allProducts", to: "products" };
  return { title: "Account", back: "/dashboard", to: "account" };
}

const Navbar = () => {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const [databaseUser] = useDatabaseUser();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [searchProducts, setSearchProducts] = useState("");
  const [mainCategories] = useMainCategories();
  const [categories] = useCategories();
  const [subCategories] = useSubCategories();
  const [mainCategoryName, setMainCategoryName] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [openMainCategory, setOpenMainCategory] = useState(null);
  const [openCategory, setOpenCategory] = useState(null);
  const [cart] = useCart();
  const [wish] = useWish();
  const [purchased] = usePurchased();
  const pathname = useLocation().pathname;

  // Debounced search to avoid excessive API calls
  useEffect(() => {
    if (!searchText) {
      setSearchProducts([]);
      return;
    }

    const timeoutId = setTimeout(() => {
      axiosPublic(`/search/${searchText}`).then((res) =>
        setSearchProducts(res?.data)
      );
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [searchText, axiosPublic]);
  // Use useMemo to avoid recalculating filtered arrays on every render
  const SearchCategory = useMemo(() => {
    return categories?.filter((item) => item?.mainCategory === mainCategoryName) || [];
  }, [categories, mainCategoryName]);

  const SearchSubCategory = useMemo(() => {
    return subCategories?.filter((item) => item?.category === categoryName) || [];
  }, [subCategories, categoryName]);

  const onListing = pathname === "/products"; // that page has its own search and categories
  // phones: pages inside the account get an app-style header instead of the shop's
  const account = pathname.startsWith("/dashboard");
  const { admin, manager } = useManager();
  const page = account && pageHeader(pathname.replace(/\/$/, ""));
  const nested = manager && page?.to === "products"; // a screen inside a section: Back instead of the menu
  const closeSearch = () => { setSearch(false); setSearchText(""); };
  const closeMenu = () => setMenu(false);

  const profileTab = {
    to: user ? "/dashboard" : "/login",
    label: user ? "Profile" : "Sign in",
    icon: databaseUser?.image ? <img src={databaseUser.image} alt="" className="h-6 w-6 rounded-full object-cover" /> : <CgProfile />,
  };
  const tabs = manager
    ? [
        { to: A, label: "Dashboard", icon: <MdDashboard /> },
        { to: `${A}/orders`, label: "Orders", icon: <MdListAlt />, count: purchased?.length },
        { to: `${A}/allProducts`, label: "Products", icon: <MdInventory2 /> },
        { label: "More", icon: <MdMoreHoriz />, open: () => setMenu(true) },
      ]
    : [
        { to: "/", label: "Home", icon: <FaHome /> },
        { to: "/dashboard/purchase", label: "Orders", icon: <MdLocalShipping />, count: notDelivered(purchased) },
        { to: "/dashboard/cart", label: "Cart", icon: <MdOutlineShoppingBag />, count: cart?.length },
        profileTab,
      ];
  const headerLinks = [
    { to: "/dashboard/wishlist", label: "Wishlist", icon: <MdOutlineFavoriteBorder />, count: wish?.length },
    ...tabs.slice(1),
  ];

  // the tab that holds the current page; other account pages belong to Profile
  const inside = (to) => pathname === to || pathname.startsWith(`${to}/`);
  const activeTab = tabs.slice(1, 3).find((t) => inside(t.to)) || (manager ? (pathname.replace(/\/$/, "") === A ? tabs[0] : tabs[3]) : account ? tabs[3] : tabs.find((t) => t.to === pathname));

  const badge = (n) =>
    n > 0 && <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-wine px-1 text-[10px] font-bold leading-none text-white">{n}</span>;
  const iconBtn = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-2xl hover:bg-wine-tint hover:text-wine";

  return (
    <>
      <header className="sticky top-0 z-[200] border-b border-ink/10 bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        {admin && !manager && (
          <Link to={A} className="flex min-h-11 items-center justify-center gap-2 bg-ink px-4 text-sm font-bold text-surface"><MdArrowBack aria-hidden="true" /> Back to manager</Link>
        )}
        {manager && (
          <div className="wrap flex h-16 items-center gap-2">
            {nested
              ? <Link to={page.back} aria-label={`Back to ${page.to}`} className={`${iconBtn} lg:hidden`}><IoIosArrowBack /></Link>
              : <button className={`${iconBtn} lg:hidden`} onClick={() => setMenu(true)} aria-label="Open menu"><MdMenu /></button>}
            <Link to={A} aria-label="Manager dashboard" className="grid h-11 w-11 shrink-0 place-items-center"><img src="/icons/mark.png" alt="" className="h-10 w-10" /></Link>
            <p className="min-w-0 flex-1 leading-tight">
              <span className="block text-xs font-bold uppercase tracking-wide text-wine">Manager</span>
              <span className="block truncate font-display text-lg font-bold">{page?.title || "Account"}</span>
            </p>
            <button className={iconBtn} onClick={() => setSearch(true)} aria-label="Search products and orders"><IoSearch /></button>
          </div>
        )}
        {!manager && page && (
          <div className="wrap flex h-14 items-center gap-1 lg:hidden">
            <Link to={page.back} aria-label={`Back to ${page.to}`} className={`${iconBtn} -ml-2`}><IoIosArrowBack /></Link>
            <p className="min-w-0 truncate font-display text-xl font-bold">{page.title}</p>
          </div>
        )}
        {!manager && <div className={`wrap flex h-16 items-center gap-2 md:h-20 md:gap-4 ${page ? "max-lg:hidden" : ""}`}>
          <button className={iconBtn} onClick={() => setMenu(true)} aria-label="Open menu"><MdMenu /></button>
          <Link to="/" className="flex shrink-0 items-center gap-2 touch:min-h-11">
            <img src="/icons/mark.png" alt="" className="h-10 w-10 md:h-12 md:w-12" />
            <span className="font-display text-base font-extrabold uppercase leading-none tracking-tight md:text-xl">
              All About <span className="text-wine">Craft BD</span>
            </span>
          </Link>
          <button onClick={() => setSearch(true)} className={`ml-auto h-11 max-w-md flex-1 items-center gap-2 rounded-full bg-mist px-4 text-left text-ink/55 hidden ${onListing ? "" : "md:flex"}`}>
            <IoSearch /> Search resin, molds, flowers
          </button>
          <button className={`${iconBtn} ml-auto ${onListing ? "invisible" : "md:hidden"}`} onClick={() => setSearch(true)} aria-label="Search"><IoSearch /></button>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Account">
            {headerLinks.map((t) => (
              <Link key={t.label} to={t.to} aria-label={t.label} className={iconBtn}>
                <span className="relative">{t.icon}{badge(t.count)}</span>
              </Link>
            ))}
          </nav>
        </div>}
        <ul className={`no-bar wrap min-h-[42px] gap-2 overflow-x-auto pb-2 touch:min-h-[52px] ${onListing || manager ? "hidden" : "flex"} ${account ? "max-lg:hidden" : ""}`}>
          {mainCategories?.map((c) => (
            <li key={c?._id} className="shrink-0">
              <Link to={`/products?maincategory=${c?._id}`} className="flex items-center rounded-full border border-ink/10 px-4 py-1.5 touch:min-h-11 text-sm font-semibold hover:border-wine hover:bg-wine-tint hover:text-wine">
                {c?.name}
              </Link>
            </li>
          ))}
        </ul>
      </header>

      {search && manager && <ManagerSearch onClose={closeSearch} />}
      {search && !manager && (
        <Dialog label="Search products" className="search-box" onClose={closeSearch}>
          <div className="flex max-h-[80dvh] flex-col p-4">
            <div className="flex gap-2">
              <input data-autofocus value={searchText} onChange={(e) => setSearchText(e.target.value)} enterKeyHint="search" onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
                className="h-12 w-full min-w-0 rounded-full bg-mist px-5 text-base" placeholder="Search All About Craft BD" aria-label="Search products" />
              <button type="button" onClick={closeSearch} className={iconBtn} aria-label="Close search"><IoIosClose className="text-4xl" /></button>
            </div>
            <div className="mt-3 overflow-y-auto overscroll-contain">
              {searchProducts && searchProducts.map((p) => (
                <Link key={p?._id} to={`/products/${p?._id}`} onClick={closeSearch} className="flex items-center gap-3 rounded-xl p-2 hover:bg-wine-tint">
                  <img src={thumb(p?.images?.[0])} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <span className="line-clamp-1 font-medium">{p?.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </Dialog>
      )}

      {menu && manager && (
        <Dialog label="Manager menu" className="drawer" onClose={closeMenu}>
          <div className="flex items-center justify-between border-b border-ink/10 p-3">
            <p className="font-display text-xl font-bold">Manager</p>
            <button className={iconBtn} onClick={closeMenu} aria-label="Close menu"><IoIosClose className="text-4xl" /></button>
          </div>
          <nav aria-label="Manager menu" className="p-2"><ManagerMenu onNavigate={closeMenu} /></nav>
        </Dialog>
      )}

      {menu && !manager && (
        <Dialog label="Categories" className="drawer" onClose={closeMenu}>
          <div className="flex items-center justify-between border-b border-ink/10 p-3">
            <p className="font-display text-xl font-bold">Categories</p>
            <button className={iconBtn} onClick={closeMenu} aria-label="Close menu"><IoIosClose className="text-4xl" /></button>
          </div>
          <ul>
            {mainCategories?.map((m) => {
              const open = openMainCategory === m?._id;
              return (
                <li key={m?._id} className="border-b border-ink/10">
                  <div className="flex items-center justify-between pl-4 pr-1">
                    <Link onClick={closeMenu} to={`/products?maincategory=${m?._id}`} className="flex-1 py-3 text-lg font-semibold">{m?.name}</Link>
                    {categories?.some((c) => c?.mainCategory === m?.name) && (
                      <button className={iconBtn} aria-expanded={open} aria-label={`More in ${m?.name}`}
                        onClick={() => { setMainCategoryName(open ? "" : m?.name); setOpenMainCategory(open ? null : m?._id); }}>
                        {open ? <IoMdRemove /> : <IoMdAdd />}
                      </button>
                    )}
                  </div>
                  {open && (
                    <ul className="bg-mist">
                      {SearchCategory.map((c) => {
                        const subOpen = openCategory === c?._id;
                        return (
                          <li key={c?._id}>
                            <div className="flex items-center justify-between pl-8 pr-1">
                              <Link onClick={closeMenu} to={`/products?category=${c?._id}`} className="flex-1 py-2.5">{c?.name}</Link>
                              {subCategories?.some((x) => x?.category === c?.name) && (
                                <button className={iconBtn} aria-expanded={subOpen} aria-label={`More in ${c?.name}`}
                                  onClick={() => { setCategoryName(subOpen ? "" : c?.name); setOpenCategory(subOpen ? null : c?._id); }}>
                                  {subOpen ? <IoMdRemove /> : <IoMdAdd />}
                                </button>
                              )}
                            </div>
                            {subOpen && (
                              <ul>
                                {SearchSubCategory.map((x) => (
                                  <li key={x?._id}><Link onClick={closeMenu} to={`/products?subcategory=${x?._id}`} className="block py-2.5 pl-12 text-ink/75">{x?.name}</Link></li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="p-4"><InstallApp /></div>
        </Dialog>
      )}

      <nav aria-label="App" className="tab-bar fixed inset-x-0 bottom-0 z-[200] border-t border-ink/10 bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-4">
          {tabs.map((t) => {
            const active = t === activeTab;
            const look = `flex h-16 w-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? "text-wine" : "text-ink/60"}`;
            const face = (
              <>
                <span className={`relative grid h-7 w-14 place-items-center rounded-full text-2xl ${active ? "bg-wine-tint" : ""}`}><span className="relative">{t.icon}{badge(t.count)}</span></span>
                {t.label}
              </>
            );
            return (
              <li key={t.label}>
                {t.open
                  ? <button type="button" onClick={t.open} aria-haspopup="dialog" className={look}>{face}</button>
                  : <Link to={t.to} aria-current={active ? "page" : undefined} className={look}>{face}</Link>}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
};

export default Navbar;
