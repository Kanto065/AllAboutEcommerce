import { thumb } from "../../../img";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { FiEdit3, FiEye, FiTrash2 } from "react-icons/fi";
import { IoMdAdd, IoMdRemove } from "react-icons/io";
import { IoSearch } from "react-icons/io5";
import useAllProducts from "../../../Hooks/useAllProducts";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { failed } from "../../../Components/notify";
import Dialog, { ask } from "../../../Components/Dialog";
import { Chip, PageHead, finalPrice, money } from "../../../Components/ui";
import AddProduct from "./AddProduct";
import { groupTitle } from "../../../groups";

const sold = (p) => p.quantity < 1;
const low = (p) => p.quantity > 0 && p.quantity < 5;
const STOCK = { "": () => true, low: (row) => row.options.some(low), out: (row) => row.options.some(sold) };

// one row per product: options that share a group are listed as one
function productRows(products) {
  const groups = new Map();
  for (const p of products) {
    const key = p.productGroupId || p._id;
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  return [...groups].map(([key, options]) => {
    const first = options.find((p) => p.isMainProduct) || options[0];
    const group = first.productGroupId;
    const prices = options.map(finalPrice);
    const [min, max] = [Math.min(...prices), Math.max(...prices)];
    return {
      key, group, options, first,
      title: group ? first.productGroupName?.trim() || groupTitle(options) : first.name,
      price: min === max ? money(min) : `${money(min)} to ${money(max)}`,
      stock: options.reduce((s, p) => s + Math.max(0, Number(p.quantity) || 0), 0),
      sold: options.filter(sold).length,
      low: options.filter(low).length,
    };
  });
}

export default function AllProduct() {
  const [products, refetch] = useAllProducts(false);
  const axiosPublic = useAxiosPublic();
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();
  const q = params.get("q") || "";
  const stock = Object.hasOwn(STOCK, params.get("stock") || "") ? params.get("stock") || "" : "";
  const filter = (key, value) => setParams((p) => { value ? p.set(key, value) : p.delete(key); return p; }, { replace: true });
  const setQ = (v) => filter("q", v);
  const setStock = (v) => filter("stock", v);
  const [quick, setQuick] = useState(null); // the single product being restocked or repriced
  const [limit, setLimit] = useState(30);

  const term = q.trim().toLowerCase();
  const rows = productRows(products);
  const list = rows.filter(
    (row) => STOCK[stock](row) && (!term || row.options.some((p) => [row.title, p.name, p.sku, p.category, p.mainCategory].some((v) => String(v || "").toLowerCase().includes(term))))
  );

  const remove = async ({ title, group, options, first }) => {
    const text = group && options.length > 1 ? `All ${options.length} options are deleted with it. This cannot be undone.` : "This cannot be undone.";
    if (!(await ask({ title: `Delete "${title}"?`, text, ok: "Delete product", danger: true }))) return;
    try {
      await axiosPublic.delete(group ? `/products/group/${encodeURIComponent(group)}` : `/deleteProduct/${first._id}`);
      await refetch();
      toast.success("Product deleted");
    } catch (err) {
      failed(err);
    }
  };

  return (
    <>
      <Helmet><title>All About Craft BD | Products</title></Helmet>
      <PageHead title="Products" sub={`${rows.length} products, ${products.length} items`}>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-line text-sm" onClick={() => setAdding(!adding)}>{adding ? "Cancel" : "Add product"}</button>
          <Link to="/dashboard/Admin/allProducts/group/new" className="btn-line text-sm">Add with options</Link>
        </div>
      </PageHead>
      {adding && <AddProduct setAdd={() => setAdding(false)} setReload={refetch} presentProduct={products.length} />}
      <div className="mb-4 space-y-3">
        <label className="relative block">
          <IoSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(30); }} placeholder="Find by name, SKU or category" aria-label="Find products" className="field rounded-full pl-11" />
        </label>
        <div className="no-bar flex gap-2 overflow-x-auto">
          <Chip active={!stock} onClick={() => setStock("")}>All {rows.length}</Chip>
          <Chip active={stock === "low"} onClick={() => setStock("low")}>Low stock {rows.filter(STOCK.low).length}</Chip>
          <Chip active={stock === "out"} onClick={() => setStock("out")}>Sold out {rows.filter(STOCK.out).length}</Chip>
        </div>
      </div>
      <ul className="card divide-y divide-ink/10">
        {list.slice(0, limit).map((row) => {
          const p = row.first;
          const edit = row.group ? `/dashboard/Admin/allProducts/group/${encodeURIComponent(row.group)}` : `/dashboard/Admin/allProducts/${p._id}`;
          return (
            <li key={row.key} aria-label={row.title} className="flex items-center gap-2 p-3 sm:gap-3">
              <img src={thumb(p.images?.[0])} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <Link to={edit} aria-label={`Edit ${row.title}`} className="line-clamp-2 break-words font-semibold hover:text-wine touch:min-h-11">{row.title}</Link>
                <p className="truncate text-sm text-ink/60">{[p.mainCategory, p.category, p.subCategory].filter(Boolean).join(" / ")}</p>
                <p className="text-sm">
                  <span className="font-semibold text-wine">{row.price}</span>
                  {row.options.length > 1 ? ` · ${row.options.length} options` : p.cost ? ` · cost ${money(p.cost)}` : ""} · {row.stock} in stock
                  {row.options.length > 1 && row.sold > 0 && <span className="font-bold text-red-600"> · {row.sold} sold out</span>}
                  {row.options.length > 1 && row.low > 0 && <span className="font-bold text-amber-800"> · {row.low} low</span>}
                  {row.options.length === 1 && row.stock < 5 && <span className="font-bold text-red-600"> · {row.stock ? "low" : "sold out"}</span>}
                </p>
              </div>
              {row.options.length === 1 && <button type="button" onClick={() => setQuick(p)} aria-label={`Stock and price of ${row.title}`} className="icon-btn bg-wine-tint text-wine"><FiEdit3 /></button>}
              <Link to={`/products/${p._id}`} aria-label={`View ${row.title} in the shop`} className={`icon-btn ${row.options.length === 1 ? "max-sm:hidden" : ""}`}><FiEye /></Link>
              <button type="button" onClick={() => remove(row)} aria-label={`Delete ${row.title}`} className="icon-btn hover:bg-red-50 hover:text-red-600"><FiTrash2 /></button>
            </li>
          );
        })}
        {list.length === 0 && <li className="p-8 text-center text-ink/60">No products match.</li>}
      </ul>
      {quick && <QuickEdit product={quick} onClose={() => setQuick(null)} reload={refetch} />}
      {list.length > limit && <button type="button" className="btn-line mt-4 w-full" onClick={() => setLimit(limit + 30)}>Show more ({list.length - limit} left)</button>}
    </>
  );
}

// The everyday change to a product with a single item: how many there are and what it costs. (Products with options
// have the same on their editor.)
function QuickEdit({ product, onClose, reload }) {
  const axiosPublic = useAxiosPublic();
  const [seen, setSeen] = useState(Number(product.quantity) || 0);
  const [stock, setStock] = useState(String(Number(product.quantity) || 0));
  const [price, setPrice] = useState(String(product.price ?? ""));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const qty = Number(stock) || 0;
  const whole = (v) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0;
  const step = "grid h-14 w-14 shrink-0 select-none place-items-center rounded-full bg-white text-2xl shadow-card active:scale-90 disabled:opacity-30";

  const save = async (e) => {
    e.preventDefault();
    const change = {
      ...(price !== String(product.price ?? "") && { price: Number(price) }),
      ...(stock !== String(seen) && { quantity: Number(stock), stockSeen: seen }),
    };
    if (!Object.keys(change).length) return onClose();
    if (("price" in change && !whole(price)) || ("quantity" in change && !whole(stock))) return setError("Use whole numbers, 0 or more.");
    setSaving(true);
    try {
      await axiosPublic.patch(`/updateProduct/${product._id}`, change);
      await reload();
      toast.success("Saved");
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || "Could not save. Check your connection and try again.");
      if (err.response?.status === 409) {
        const { data } = await axiosPublic.get(`/products/${product._id}`);
        setSeen(Number(data.quantity) || 0);
        setStock(String(Number(data.quantity) || 0));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title={product.name} label="Stock and price" onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-4">
        <div>
          <span className="label">Stock</span>
          <div className="flex w-fit items-center gap-1 rounded-full bg-mist p-1">
            <button type="button" className={step} aria-label="One less in stock" disabled={qty <= 0} onClick={() => setStock(String(qty - 1))}><IoMdRemove /></button>
            <input className="field h-14 w-20 px-1 text-center text-xl font-bold" type="number" inputMode="numeric" min="0" aria-label="Stock count" value={stock} onChange={(e) => setStock(e.target.value)} onWheel={(e) => e.target.blur()} />
            <button type="button" className={step} aria-label="One more in stock" onClick={() => setStock(String(Math.max(0, qty + 1)))}><IoMdAdd /></button>
          </div>
        </div>
        <label className="block"><span className="label">Price ৳</span>
          <input className="field w-full" type="number" inputMode="numeric" min="0" value={price} onChange={(e) => setPrice(e.target.value)} onWheel={(e) => e.target.blur()} />
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
        <button type="submit" className="btn-wine w-full disabled:opacity-50" disabled={saving}>{saving ? "Saving" : "Save"}</button>
        <Link to={`/dashboard/Admin/allProducts/${product._id}`} className="btn-line w-full">All details</Link>
      </form>
    </Dialog>
  );
}
