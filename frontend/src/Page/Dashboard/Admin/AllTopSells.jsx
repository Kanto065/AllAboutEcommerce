import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { IoIosClose, IoMdAdd } from "react-icons/io";
import { MdStarOutline } from "react-icons/md";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useAllProducts from "../../../Hooks/useAllProducts";
import { ask } from "../../../Components/Dialog";
import { PickerSheet } from "../../../Components/Picker";
import { failed } from "../../../Components/notify";
import { Chip, Empty, PageHead, Photo, Spinner, finalPrice, money } from "../../../Components/ui";

const TYPES = ["Featured", "Flash Sale", "New arrivals"];

export default function AllTopSells() {
  const axiosPublic = useAxiosPublic();
  const [products] = useAllProducts(false);
  const [type, setType] = useState("Featured");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data: shown = [], refetch, isPending } = useQuery({ queryKey: ["topsells", type], queryFn: async () => (await axiosPublic.get(`/topsells/${type}`)).data });

  const add = async (ids) => {
    setAdding(false);
    setBusy(true);
    try {
      // one at a time, so they keep the order they were ticked in
      for (const [i, id] of ids.entries()) {
        const p = products.find((x) => x._id === id);
        await axiosPublic.post("/topsells", { name: p.name, images: p.images, position: shown.length + i + 1, typ: type });
      }
      toast.success(`Added ${ids.length} to ${type}`);
    } catch (err) {
      failed(err);
    } finally {
      await refetch();
      setBusy(false);
    }
  };

  const remove = async (p) => {
    if (!(await ask({ title: `Remove from ${type}?`, text: p.name, ok: "Remove", danger: true }))) return;
    try {
      await axiosPublic.delete(`/topsells/${p.topId}`);
      await refetch();
      toast.success("Removed from the list");
    } catch (err) {
      failed(err);
    }
  };

  const open = (className) => <button type="button" className={`btn-wine ${className}`} disabled={busy || isPending} onClick={() => setAdding(true)}><IoMdAdd aria-hidden="true" className="text-xl" /> Add products</button>;

  return (
    <>
      <Helmet><title>{`All About Craft BD | ${type}`}</title></Helmet>
      <PageHead title="Featured" sub={`${shown.length} in ${type}`}>{open("max-lg:hidden")}</PageHead>
      <div className="no-bar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {TYPES.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}
      </div>
      <p className="mb-4 text-sm text-ink/60">{type === "Featured" ? "Shown as a row on the home page, in this order." : "Saved, but the home page does not show this list at the moment."}</p>
      {isPending ? <Spinner />
        : !shown.length ? <Empty icon={<MdStarOutline />} title={`Nothing in ${type}`} text="Add products to fill this list." action="" />
        : (
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {shown.map((p, i) => (
              <li key={p.topId} aria-label={p.name} className="card relative flex flex-col overflow-hidden">
                <Photo src={p.images?.[0]} className="aspect-square w-full" />
                <span className="absolute left-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-night/80 px-2 text-sm font-bold text-white">{i + 1}</span>
                <button type="button" onClick={() => remove(p)} aria-label={`Remove ${p.name}`} className="photo-x right-2 top-2 text-3xl"><IoIosClose /></button>
                <Link to={`/products/${p._id}`} className="flex min-h-14 flex-1 flex-col justify-center p-2 hover:text-wine">
                  <span className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</span>
                  <span className="text-sm text-ink/60">{money(finalPrice(p))}{p.quantity < 1 && <b className="text-red-600"> · sold out</b>}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      <div className="buy-bar sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[150] mt-4 lg:hidden">{open("min-h-12 w-full shadow-card")}</div>
      {adding && (
        <PickerSheet title={`Add to ${type}`} photos confirm={(n) => (n ? `Add ${n}` : "Tick the products to add")} onClose={() => setAdding(false)} onPick={add}
          items={products.map((p) => {
            const there = shown.some((s) => s.name === p.name);
            return { key: p._id, label: p.name, image: p.images?.[0], disabled: there, sub: there ? "Already in this list" : `${money(finalPrice(p))}, ${p.quantity > 0 ? `${p.quantity} in stock` : "sold out"}` };
          })} />
      )}
    </>
  );
}
