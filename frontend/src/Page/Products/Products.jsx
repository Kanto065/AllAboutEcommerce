import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { IoOptionsOutline, IoSearch } from "react-icons/io5";
import Dialog from "../../Components/Dialog";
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

  const [sheet, setSheet] = useState(false);
  // the sheet's choices are applied when it has closed
  const apply = (choice) => {
    setSheet(false);
    if (!choice) return;
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(choice)) value ? next.set(key, value) : next.delete(key);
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
        <div className="hidden items-center gap-2 md:flex">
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
      <div className="pointer-events-none sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[150] flex justify-start md:hidden">
        <button type="button" onClick={() => setSheet(true)} className="btn pointer-events-auto bg-ink text-surface shadow-card">
          <IoOptionsOutline className="text-xl" /> Filter and sort{(sort || inStock) && <span className="h-2.5 w-2.5 rounded-full bg-coral" aria-label="on" />}
        </button>
      </div>
      {sheet && <Filters start={{ sort, stock: inStock ? "1" : "" }} onDone={apply} />}
    </main>
  );
}

function Filters({ start, onDone }) {
  const [choice, setChoice] = useState(start);
  const row = (on) => `flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 font-semibold ${on ? "border-wine bg-wine-tint" : "border-ink/10"}`;
  return (
    <Dialog title="Filter and sort" onClose={(value) => onDone(value === "apply" && choice)}>
      <form method="dialog" className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="label">Sort by</legend>
          {Object.entries(SORTS).map(([key, [label]]) => (
            <label key={key} className={row(choice.sort === key)}>
              <input type="radio" name="sort" checked={choice.sort === key} onChange={() => setChoice((c) => ({ ...c, sort: key }))} className="h-5 w-5" /> {label}
            </label>
          ))}
        </fieldset>
        <label className={row(!!choice.stock)}>
          <input type="checkbox" checked={!!choice.stock} onChange={(e) => setChoice((c) => ({ ...c, stock: e.target.checked ? "1" : "" }))} className="h-5 w-5" /> In stock only
        </label>
        <button value="apply" className="btn-wine w-full text-lg">Show products</button>
      </form>
    </Dialog>
  );
}
