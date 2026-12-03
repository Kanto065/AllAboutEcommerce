import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { IoSearch } from "react-icons/io5";
import { MdListAlt } from "react-icons/md";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import OrderCard from "../../../Components/OrderCard";
import { failed } from "../../../Components/notify";
import { ask } from "../../../Components/Dialog";
import { Chip, Empty, PageHead, STATUS_LABEL } from "../../../Components/ui";

const NEXT = { pending: ["confirmed", "Confirm order"], confirmed: ["on the way", "Send out"], "on the way": ["delivered", "Mark delivered"] };

export default function OrderList({ title, orders, refetch, statuses }) {
  const axiosPublic = useAxiosPublic();
  // the filter lives in the address, so the dashboard and the search can open a filtered list
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "";
  const q = params.get("q") || "";
  const filter = (key, value) => setParams((p) => { value ? p.set(key, value) : p.delete(key); return p; }, { replace: true });
  const setStatus = (v) => filter("status", v);
  const setQ = (v) => filter("q", v);
  const [limit, setLimit] = useState(10);
  const [busy, setBusy] = useState("");

  const term = q.trim().toLowerCase();
  const list = orders.filter(
    (o) => (!status || o.status === status) && (!term || [o.orderId, o.name, o.phone, o.email].some((v) => String(v || "").toLowerCase().includes(term)))
  );

  const run = async (id, request, done) => {
    setBusy(id);
    try {
      await request();
      await refetch();
      toast.success(done);
    } catch (err) {
      failed(err);
    } finally {
      setBusy("");
    }
  };

  const remove = async (o) => {
    if (await ask({ title: `Delete order #${o.orderId}?`, text: "The items go back into stock. This cannot be undone.", ok: "Delete order", danger: true })) run(o._id, () => axiosPublic.delete(`/deleteorder/${o._id}`), "Order deleted");
  };

  return (
    <>
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <PageHead title={title} sub={`${orders.length} orders`} />
      <div className="mb-4 space-y-3">
        <label className="relative block">
          <IoSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by order number, name or phone" aria-label="Find orders" className="field rounded-full pl-11" />
        </label>
        <div className="no-bar flex gap-2 overflow-x-auto">
          <Chip active={!status} onClick={() => setStatus("")}>All {orders.length}</Chip>
          {statuses.map((s) => <Chip key={s} active={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]} {orders.filter((o) => o.status === s).length}</Chip>)}
        </div>
      </div>
      {list.length === 0 ? (
        <Empty icon={<MdListAlt />} title="No orders here" action="" />
      ) : (
        <div className="space-y-4">
          {list.slice(0, limit).map((o) => (
            <OrderCard key={o._id} order={o} admin>
              {o.status === "pending" && <button type="button" className="btn-line text-red-600" disabled={busy === o._id} onClick={() => remove(o)}>Delete</button>}
              {NEXT[o.status] && (
                <button type="button" className="btn-wine" disabled={busy === o._id} onClick={() => run(o._id, () => axiosPublic.patch(`/updateorder/${o._id}`, { status: NEXT[o.status][0] }), "Order updated")}>
                  {NEXT[o.status][1]}
                </button>
              )}
            </OrderCard>
          ))}
          {list.length > limit && <button type="button" className="btn-line w-full" onClick={() => setLimit(limit + 10)}>Show more ({list.length - limit} left)</button>}
        </div>
      )}
    </>
  );
}
