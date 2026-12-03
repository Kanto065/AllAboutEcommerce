import { useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import { IoSearch } from "react-icons/io5";
import useAllProducts from "../../../Hooks/useAllProducts";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { failed } from "../../../Components/notify";
import { Chip, PageHead, finalPrice, money } from "../../../Components/ui";
import AddProduct from "./AddProduct";
import AddProductGroup from "./AddProductGroup";

const STOCK = { "": () => true, low: (p) => p.quantity > 0 && p.quantity < 5, out: (p) => p.quantity < 1 };

export default function AllProduct() {
  const [products, refetch] = useAllProducts(false);
  const axiosPublic = useAxiosPublic();
  const [adding, setAdding] = useState("");
  const [q, setQ] = useState("");
  const [stock, setStock] = useState("");
  const [limit, setLimit] = useState(30);

  const term = q.trim().toLowerCase();
  const list = products.filter(
    (p) => STOCK[stock](p) && (!term || [p.name, p.productGroupName, p.sku, p.category, p.mainCategory].some((v) => String(v || "").toLowerCase().includes(term)))
  );

  const remove = async (p) => {
    const { isConfirmed } = await Swal.fire({ title: `Delete "${p.name}"?`, text: "This cannot be undone.", icon: "warning", showCancelButton: true, confirmButtonText: "Delete product", confirmButtonColor: "#dc2626" });
    if (!isConfirmed) return;
    try {
      await axiosPublic.delete(`/deleteProduct/${p._id}`);
      await refetch();
      toast.success("Product deleted");
    } catch (err) {
      failed(err);
    }
  };

  return (
    <>
      <Helmet><title>All About Craft BD | Products</title></Helmet>
      <PageHead title="Products" sub={`${products.length} items`}>
        <div className="flex gap-2">
          <button type="button" className="btn-line" onClick={() => setAdding(adding === "one" ? "" : "one")}>{adding === "one" ? "Cancel" : "Add product"}</button>
          <button type="button" className="btn-wine" onClick={() => setAdding(adding === "group" ? "" : "group")}>{adding === "group" ? "Cancel" : "Add with options"}</button>
        </div>
      </PageHead>
      {adding === "one" && <AddProduct setAdd={() => setAdding("")} setReload={refetch} presentProduct={products.length} />}
      {adding === "group" && <AddProductGroup setAdd={() => setAdding("")} setReload={refetch} />}
      <div className="mb-4 space-y-3">
        <label className="relative block">
          <IoSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(30); }} placeholder="Find by name, SKU or category" aria-label="Find products" className="field rounded-full pl-11" />
        </label>
        <div className="no-bar flex gap-2 overflow-x-auto">
          <Chip active={!stock} onClick={() => setStock("")}>All {products.length}</Chip>
          <Chip active={stock === "low"} onClick={() => setStock("low")}>Low stock {products.filter(STOCK.low).length}</Chip>
          <Chip active={stock === "out"} onClick={() => setStock("out")}>Sold out {products.filter(STOCK.out).length}</Chip>
        </div>
      </div>
      <ul className="card divide-y divide-ink/10">
        {list.slice(0, limit).map((p) => (
          <li key={p._id} className="flex items-center gap-3 p-3">
            <img src={p.images?.[0]} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <Link to={`/products/${p.name}`} className="line-clamp-1 font-semibold hover:text-wine">{p.name}</Link>
              <p className="truncate text-sm text-ink/60">{[p.mainCategory, p.category, p.subCategory].filter(Boolean).join(" / ")}</p>
              <p className="text-sm">
                <span className="font-semibold text-wine">{money(finalPrice(p))}</span>
                {p.discount > 0 && ` (${p.discount}% off)`}
                {p.cost ? ` · cost ${money(p.cost)}` : ""} · <span className={p.quantity < 5 ? "font-bold text-red-600" : ""}>{p.quantity} in stock</span>
              </p>
            </div>
            <Link to={`/dashboard/Admin/allProducts/${p.name}`} aria-label={`Edit ${p.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-wine-tint hover:text-wine"><FiEdit2 /></Link>
            <button type="button" onClick={() => remove(p)} aria-label={`Delete ${p.name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-red-50 hover:text-red-600"><FiTrash2 /></button>
          </li>
        ))}
        {list.length === 0 && <li className="p-8 text-center text-ink/60">No products match.</li>}
      </ul>
      {list.length > limit && <button type="button" className="btn-line mt-4 w-full" onClick={() => setLimit(limit + 30)}>Show more ({list.length - limit} left)</button>}
    </>
  );
}
