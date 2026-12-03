import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FiTrash2 } from "react-icons/fi";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useAllProducts from "../../../Hooks/useAllProducts";
import { ask } from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";
import { Chip, PageHead } from "../../../Components/ui";

const TYPES = ["Featured", "Flash Sale", "New arrivals"];

export default function AllTopSells() {
  const axiosPublic = useAxiosPublic();
  const [load, setLoad] = useState(false);
  const [allProducts] = useAllProducts(false);
  const [add, setAdd] = useState(null);
  const [typ, setTyp] = useState("Featured");
  const [showProducts, setShowProducts] = useState([]);

  useEffect(() => {
    axiosPublic.get(`/topsells/${typ}`).then((res) => setShowProducts(res?.data));
    setLoad(false);
  }, [axiosPublic, typ, load]);

  useEffect(() => {
    const isPresent = showProducts?.find((item) => item?.name === add?.name);
    if (isPresent) setAdd(null);
  }, [add, showProducts]);

  const handleTopSells = async () => {
    if (!(await ask({ title: `Add to ${typ}?`, text: add?.name, ok: "Add" }))) return;
    try {
      const res = await axiosPublic.post(`/topsells`, { name: add?.name, images: add?.images, position: showProducts?.length + 1, typ });
      if (res.data?.insertedId) {
        toast.success("Added");
        setLoad(true);
        setAdd(null);
      }
    } catch (err) {
      failed(err);
    }
  };

  const handleDelete = async (product) => {
    if (!(await ask({ title: `Remove from ${typ}?`, text: product?.name, ok: "Remove", danger: true }))) return;
    try {
      const res = await axiosPublic.delete(`/topsells/${product?.topId}`);
      if (res.data?.deletedCount) {
        toast.success("Removed from the list");
        setLoad(true);
      }
    } catch (err) {
      failed(err);
    }
  };

  return (
    <>
      <Helmet><title>{`All About Craft BD | ${typ}`}</title></Helmet>
      <PageHead title="Featured" sub={`${showProducts.length} in ${typ}`} />
      <div className="no-bar mb-4 flex gap-2 overflow-x-auto">
        {TYPES.map((t) => <Chip key={t} active={typ === t} onClick={() => setTyp(t)}>{t}</Chip>)}
      </div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <select value={add?.name || ""} onChange={(e) => setAdd(allProducts.find((p) => p?.name === e.target.value))} aria-label="Product to add" className="field min-w-0 sm:flex-1">
          <option value="">Select a product...</option>
          {allProducts?.map((product) => (
            <option key={product?._id} value={product?.name} disabled={showProducts?.some((item) => item?.name === product?.name)}>{product?.name}</option>
          ))}
        </select>
        {add && <button type="button" onClick={handleTopSells} className="btn-wine">Add to {typ}</button>}
      </div>
      <ul className="card divide-y divide-ink/10">
        {showProducts?.map((product) => (
          <li key={product?._id} className="flex items-center gap-3 p-3">
            <img src={product?.images?.[0]} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <Link to={`/products/${product?.name}`} className="line-clamp-2 min-w-0 flex-1 font-semibold hover:text-wine touch:min-h-11">{product?.name}</Link>
            <button type="button" onClick={() => handleDelete(product)} aria-label={`Remove ${product?.name}`} className="icon-btn hover:bg-red-50 hover:text-red-600"><FiTrash2 /></button>
          </li>
        ))}
        {showProducts?.length === 0 && <li className="p-8 text-center text-ink/60">Nothing here yet.</li>}
      </ul>
    </>
  );
}
