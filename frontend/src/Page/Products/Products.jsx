import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { IoSearch } from "react-icons/io5";
import useAllProducts from "../../Hooks/useAllProducts";
import useMainCategories from "../../Hooks/useMainCategories";
import useCategories from "../../Hooks/useCategories";
import useSubCategories from "../../Hooks/useSubCategories";
import Product from "../../Components/Cards/Product";
import { Chip, Empty, finalPrice } from "../../Components/ui";
import Categories from "./Categories";
import { productCards } from "../../groups";

const cardPrice = (c) => c.lowest ?? finalPrice(c);

const SORTS = {
  "": ["Recommended", null],
  new: ["Newest", (a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))],
  low: ["Price: low to high", (a, b) => cardPrice(a) - cardPrice(b)],
  high: ["Price: high to low", (a, b) => cardPrice(b) - cardPrice(a)],
};

export default function Products() {
  const [params, setParams] = useSearchParams();
  const [allProducts] = useAllProducts(false);
  const [mainCategories] = useMainCategories();
  const [categories] = useCategories();
  const [subCategories] = useSubCategories();

  const q = params.get("q") || "";
  const sort = params.get("sort") || "";
  const inStock = params.get("stock") === "1";
  const main = mainCategories?.find((c) => c._id === params.get("maincategory"));
  const cat = categories?.find((c) => c._id === params.get("category"));
  const sub = subCategories?.find((c) => c._id === params.get("subcategory"));
  const mainName = main?.name || cat?.mainCategory || sub?.mainCategory;
  const catName = cat?.name || sub?.category;

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    setParams(next, { replace: true });
  };

  // searched here, from the full product list, so results keep their price and stock
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (p) => {
    const text = [p.name, p.productGroupName, p.mainCategory, p.category, p.subCategory].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  };

  let list = productCards(
    allProducts,
    (p) =>
      matches(p) &&
      (!main || p.mainCategory === main.name) &&
      (!cat || p.category === cat.name) &&
      (!sub || p.subCategory === sub.name) &&
      (!inStock || p.quantity > 0)
  );
  if (SORTS[sort]?.[1]) list = [...list].sort(SORTS[sort][1]);

  const title = sub?.name || cat?.name || main?.name || "All products";

  return (
    <main className="wrap min-h-[100svh] space-y-4 py-5">
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <div className="relative">
        <IoSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-ink/45" />
        <input type="search" value={q} onChange={(e) => set("q", e.target.value)} enterKeyHint="search" onKeyDown={(e) => e.key === "Enter" && e.target.blur()} placeholder="Search resin, molds, flowers" aria-label="Search products" className="field h-14 rounded-full pl-12 shadow-card" />
      </div>
      <Categories mainName={mainName} catName={catName} active={{ main, cat, sub }} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="section-title">{q ? `Results for "${q}"` : title}</h1>
          <p className="text-ink/60">{list.length} {list.length === 1 ? "product" : "products"}</p>
        </div>
        <div className="flex items-center gap-2">
          <Chip active={inStock} onClick={() => set("stock", inStock ? "" : "1")}>In stock</Chip>
          <select value={sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort products" className="field w-auto rounded-full">
            {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
      </div>
      {list.length ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
          {list.map((p) => <Product key={p._id} product={p} />)}
        </div>
      ) : (
        <Empty icon={<IoSearch />} title="No products found" text="Try another word or category, or ask us on Messenger." />
      )}
    </main>
  );
}
