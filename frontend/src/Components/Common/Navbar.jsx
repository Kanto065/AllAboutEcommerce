import { useEffect, useState, useMemo } from "react";
import { CgProfile } from "react-icons/cg";
import { FaHome } from "react-icons/fa";
import { IoIosClose, IoMdAdd, IoMdRemove } from "react-icons/io";
import { IoSearch } from "react-icons/io5";
import { MdInventory2, MdListAlt, MdLocalShipping, MdMenu, MdOutlineFavoriteBorder, MdOutlineShoppingBag } from "react-icons/md";
import useAuth from "../../Hooks/useAuth";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import { Link, useLocation } from "react-router-dom";
import InstallApp from "./InstallApp";
import useMainCategories from "../../Hooks/useMainCategories";
import useCategories from "../../Hooks/useCategories";
import useSubCategories from "../../Hooks/useSubCategories";
import useCart from "../../Hooks/useCart";
import usePurchased from "../../Hooks/usePurchased";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import useWish from "../../Hooks/useWish";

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
  const isAdmin = databaseUser?.role === "admin";
  const closeSearch = () => { setSearch(false); setSearchText(""); };
  const closeMenu = () => setMenu(false);

  const tabs = [
    { to: "/", label: "Home", icon: <FaHome /> },
    isAdmin
      ? { to: "/dashboard/Admin/orders", label: "Orders", icon: <MdListAlt />, count: purchased?.length }
      : { to: "/dashboard/purchase", label: "Orders", icon: <MdLocalShipping />, count: purchased?.length },
    isAdmin
      ? { to: "/dashboard/Admin/allProducts", label: "Products", icon: <MdInventory2 /> }
      : { to: "/dashboard/cart", label: "Cart", icon: <MdOutlineShoppingBag />, count: cart?.length },
    {
      to: user ? "/dashboard" : "/login",
      label: user ? "Profile" : "Sign in",
      icon: databaseUser?.image ? <img src={databaseUser.image} alt="" className="h-6 w-6 rounded-full object-cover" /> : <CgProfile />,
    },
  ];
  const headerLinks = [
    ...(isAdmin ? [] : [{ to: "/dashboard/wishlist", label: "Wishlist", icon: <MdOutlineFavoriteBorder />, count: wish?.length }]),
    ...tabs.slice(1),
  ];

  const badge = (n) =>
    n > 0 && <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-wine px-1 text-[10px] font-bold text-white">{n}</span>;
  const iconBtn = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-2xl hover:bg-wine-tint hover:text-wine";

  return (
    <>
      <header className="sticky top-0 z-[200] border-b border-ink/10 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="wrap flex h-16 items-center gap-2 md:h-20 md:gap-4">
          <button className={iconBtn} onClick={() => setMenu(true)} aria-label="Open menu"><MdMenu /></button>
          <Link to="/" className="flex shrink-0 items-center gap-2">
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
              <Link key={t.label} to={t.to} aria-label={t.label} title={t.label} className={iconBtn}>
                <span className="relative">{t.icon}{badge(t.count)}</span>
              </Link>
            ))}
          </nav>
        </div>
        <ul className={`no-bar wrap gap-2 overflow-x-auto pb-2 ${onListing ? "hidden" : "flex"}`}>
          {mainCategories?.map((c) => (
            <li key={c?._id} className="shrink-0">
              <Link to={`/products?maincategory=${c?._id}`} className="block rounded-full border border-ink/10 px-4 py-1.5 text-sm font-semibold hover:border-wine hover:bg-wine-tint hover:text-wine">
                {c?.name}
              </Link>
            </li>
          ))}
        </ul>
      </header>

      {search && (
        <div className="fixed inset-0 z-[310] bg-ink/50 p-4" onClick={closeSearch}>
          <div onClick={(e) => e.stopPropagation()} className="mx-auto mt-4 flex max-h-[80vh] max-w-2xl flex-col rounded-3xl bg-white p-4 md:mt-16">
            <div className="flex gap-2">
              <input autoFocus value={searchText} onChange={(e) => setSearchText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                className="h-12 w-full rounded-full bg-mist px-5 text-base" placeholder="Search All About Craft BD" aria-label="Search products" />
              <button onClick={closeSearch} className={iconBtn} aria-label="Close search"><IoIosClose className="text-4xl" /></button>
            </div>
            <div className="mt-3 overflow-y-auto">
              {searchProducts && searchProducts.map((p) => (
                <Link key={p?._id} to={`/products/${p?.name}`} onClick={closeSearch} className="flex items-center gap-3 rounded-xl p-2 hover:bg-wine-tint">
                  <img src={p?.images?.[0]} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <span className="line-clamp-1 font-medium">{p?.name}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div onClick={closeMenu} className={`fixed inset-0 z-[300] bg-ink/50 transition-opacity ${menu ? "visible opacity-100" : "invisible opacity-0"}`}>
        <div onClick={(e) => e.stopPropagation()} className={`h-full w-[85%] max-w-80 overflow-y-auto bg-white transition-transform duration-300 ${menu ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="flex items-center justify-between border-b p-3">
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
        </div>
      </div>

      <nav aria-label="App" className="fixed inset-x-0 bottom-0 z-[200] border-t border-ink/10 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="grid grid-cols-4">
          {tabs.map((t) => {
            const active = pathname === t.to;
            return (
              <li key={t.label}>
                <Link to={t.to} aria-current={active ? "page" : undefined} className={`flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? "text-wine" : "text-ink/60"}`}>
                  <span className={`relative grid h-7 w-14 place-items-center rounded-full text-2xl ${active ? "bg-wine-tint" : ""}`}><span className="relative">{t.icon}{badge(t.count)}</span></span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
};

export default Navbar;
