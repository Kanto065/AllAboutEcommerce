import { useState } from "react";
import { Link } from "react-router-dom";
import { IoIosClose } from "react-icons/io";
import useAllProducts from "../../Hooks/useAllProducts";
import usePurchased from "../../Hooks/usePurchased";
import useSold from "../../Hooks/useSold";
import { A } from "../../Hooks/useManager";
import Dialog from "../Dialog";
import { STATUS_LABEL, money, finalPrice } from "../ui";
import { thumb } from "../../img";

const has = (term, ...values) => values.some((v) => String(v || "").toLowerCase().includes(term));

/** One search for the two things a manager looks up: products and orders. */
export default function ManagerSearch({ onClose }) {
  const [products] = useAllProducts(false);
  const [open] = usePurchased();
  const [sent] = useSold();
  const [text, setText] = useState("");
  const term = text.trim().toLowerCase();
  const foundProducts = term ? products.filter((p) => has(term, p.name, p.sku, p.productGroupName)).slice(0, 12) : [];
  const foundOrders = term ? [...open, ...sent].filter((o) => has(term, o.orderId, o.name, o.phone)).slice(0, 8) : [];
  const edit = (p) => (p.productGroupId ? `${A}/allProducts/group/${encodeURIComponent(p.productGroupId)}` : `${A}/allProducts/${p._id}`);

  return (
    <Dialog label="Search products and orders" className="search-box" onClose={onClose}>
      <div className="flex max-h-[80dvh] flex-col p-4">
        <div className="flex gap-2">
          <input data-autofocus type="search" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="search" onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
            className="h-12 w-full min-w-0 rounded-full bg-mist px-5 text-base" placeholder="Product, order number, name or phone" aria-label="Search products and orders" />
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close search"><IoIosClose className="text-4xl" /></button>
        </div>
        <div className="mt-3 overflow-y-auto overscroll-contain">
          {foundOrders.length > 0 && <p className="px-2 pt-1 text-sm font-bold text-ink/55">Orders</p>}
          {foundOrders.map((o) => (
            <Link key={o._id} to={`${A}/orders?q=${encodeURIComponent(o.orderId)}`} onClick={onClose} className="flex min-h-12 items-center justify-between gap-3 rounded-xl p-2 hover:bg-wine-tint">
              <span className="min-w-0"><span className="block truncate font-medium">#{o.orderId} · {o.name}</span><span className="block text-sm text-ink/60">{o.phone}</span></span>
              <span className="shrink-0 text-sm font-semibold">{STATUS_LABEL[o.status] || o.status}</span>
            </Link>
          ))}
          {foundProducts.length > 0 && <p className="px-2 pt-2 text-sm font-bold text-ink/55">Products</p>}
          {foundProducts.map((p) => (
            <Link key={p._id} to={edit(p)} onClick={onClose} className="flex min-h-12 items-center gap-3 rounded-xl p-2 hover:bg-wine-tint">
              <img src={thumb(p.images?.[0])} alt="" className="h-12 w-12 rounded-lg object-cover" />
              <span className="line-clamp-2 min-w-0 flex-1 font-medium">{p.name}</span>
              <span className="shrink-0 text-right text-sm">{money(finalPrice(p))}<span className="block text-ink/60">{Number(p.quantity) || 0} in stock</span></span>
            </Link>
          ))}
          {term && !foundOrders.length && !foundProducts.length && <p className="p-4 text-center text-ink/60">Nothing found.</p>}
        </div>
      </div>
    </Dialog>
  );
}
