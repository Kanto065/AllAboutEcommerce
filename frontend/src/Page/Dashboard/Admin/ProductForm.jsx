import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQueryClient } from "@tanstack/react-query";
import JoditEditor from "jodit-react";
import toast from "react-hot-toast";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { CategoryFields, Num, Photos, SaveBar, StockField, enterBlurs, picked, useLeaveGuard, useUpload } from "../../../Components/forms";
import { Empty, PageHead, Spinner, finalPrice, money } from "../../../Components/ui";

const LIST = "/dashboard/Admin/allProducts";
const BLANK = { name: "", mainCategory: "", category: "", subCategory: "", price: "", cost: "", quantity: "0", discount: "", description: "", details: "", images: [] };
const fromProduct = (p) => Object.fromEntries(Object.entries(BLANK).map(([k, empty]) => [k, k === "images" ? p.images || [] : String(p[k] ?? empty)]));
const whole = (v) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0;

/** A product without options: /allProducts/new and /allProducts/:pname. */
export default function ProductForm() {
  const { pname } = useParams();
  const axiosPublic = useAxiosPublic();
  const [start, setStart] = useState(null);

  useEffect(() => {
    let live = true;
    setStart(null);
    if (!pname) return setStart({ form: BLANK });
    axiosPublic.get(`/products/${encodeURIComponent(pname)}`).then(
      ({ data }) => live && setStart(data?._id ? { id: data._id, group: data.productGroupId, form: fromProduct(data) } : false),
      () => live && setStart(false),
    );
    return () => { live = false; };
  }, [pname, axiosPublic]);

  if (start === null) return <Spinner />;
  if (start === false) return <Empty title="Could not open this product" text="It may have been deleted. Check your connection and try again." to={LIST} action="Back to products" />;
  // a product with options is edited on its own screen
  if (start.group) return <Navigate to={`${LIST}/group/${encodeURIComponent(start.group)}`} replace />;
  return <Form key={start.id || "new"} id={start.id} start={start.form} />;
}

function Form({ id, start }) {
  const axiosPublic = useAxiosPublic();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(start);
  const [seen, setSeen] = useState(start.quantity); // the stock this screen was opened with
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, upload] = useUpload();
  const dirty = uploading > 0 || JSON.stringify(form) !== JSON.stringify(start);
  const leaving = useLeaveGuard(dirty);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const typed = (key) => (e) => set(key)(e.target.value);

  const problem = () =>
    !form.images.length ? "Add at least one photo."
      : !form.name.trim() ? "Give the product a name."
      : !form.mainCategory ? "Choose a main category."
      : !form.category ? "Choose a category."
      : !whole(form.price) ? "Price must be a whole number."
      : !whole(form.cost) ? "Cost must be a whole number."
      : !whole(form.quantity) ? "Stock must be a whole number."
      : form.discount !== "" && !(Number(form.discount) >= 0 && Number(form.discount) <= 100) ? "Discount must be between 0 and 100."
      : !form.description.trim() ? "Write a short description." : "";

  const save = async (e) => {
    e.preventDefault();
    const bad = problem();
    setError(bad);
    if (bad) return;
    setSaving(true);
    const { quantity, ...rest } = form;
    const product = { ...rest, price: Number(form.price), cost: Number(form.cost), discount: Number(form.discount) || 0 };
    try {
      if (id) {
        // stock is sent only when changed, so saving a typo fix cannot undo a sale made meanwhile
        const { data } = await axiosPublic.patch(`/updateProduct/${id}`, { ...product, ...(Number(quantity) !== Number(seen) && { quantity: Number(quantity), stockSeen: Number(seen) }) });
        if (!data?.modifiedCount) return setError("Nothing was changed.");
      } else {
        const { data } = await axiosPublic.post("/products", { ...product, quantity: Number(quantity) });
        if (!data?.insertedId) return setError("The product was not added.");
      }
      leaving.current = true;
      await queryClient.invalidateQueries({ queryKey: ["allProducts"] });
      toast.success(id ? "Saved" : "Product added");
      navigate(LIST);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || "Could not save. Check your connection and try again.");
      if (err.response?.status === 409 && id) {
        const { data } = await axiosPublic.get(`/products/${id}`);
        setSeen(String(data.quantity || 0));
        set("quantity")(String(data.quantity || 0));
      }
    } finally {
      setSaving(false);
    }
  };

  const price = Number(form.price) || 0;
  const sells = finalPrice({ price, discount: form.discount });
  const profit = sells - (Number(form.cost) || 0);

  return (
    <form onSubmit={save} noValidate onKeyDown={enterBlurs} className="mx-auto max-w-5xl space-y-4">
      <Helmet><title>{`All About Craft BD | ${id ? "Edit product" : "New product"}`}</title></Helmet>
      <PageHead title={id ? "Edit product" : "New product"} sub={id ? start.name : "One item, without colours or sizes."}>
        <div className="flex flex-wrap gap-2">
          {id && <Link to={`/products/${id}`} className="btn-line text-sm">View in shop</Link>}
          <Link to={`${LIST}/group/new${id ? `?from=${id}` : ""}`} className="btn-line text-sm">{id ? "Add colours or sizes" : "It has colours or sizes"}</Link>
        </div>
      </PageHead>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <section className="card space-y-2 p-4" aria-labelledby="photos">
            <h2 id="photos" className="text-lg font-bold">Photos</h2>
            <Photos images={form.images} onChange={set("images")} onPick={(e) => upload(picked(e), (url) => setForm((f) => ({ ...f, images: [...f.images, url] })))} />
          </section>
          <section className="card space-y-3 p-4" aria-label="Product">
            <label className="block"><span className="label">Product name</span>
              <input className="field" value={form.name} onChange={typed("name")} enterKeyHint="done" />
            </label>
            <CategoryFields value={form} onChange={(change) => setForm((f) => ({ ...f, ...change }))} />
            <label className="block"><span className="label">Description</span>
              <textarea className="field py-2" rows={3} value={form.description} onChange={typed("description")} />
            </label>
            <details>
              <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Details (long text, optional)</summary>
              <JoditEditor value={form.details} onBlur={set("details")} onChange={() => {}} />
            </details>
          </section>
        </div>
        {/* the two things changed every week come first on a desktop's side, and right after the details on a phone */}
        <section className="card space-y-4 p-4 lg:sticky lg:top-24" aria-label="Stock and price">
          <div><span className="label">Stock</span><StockField value={form.quantity} onChange={set("quantity")} /></div>
          <div className="grid grid-cols-2 gap-2">
            <Num label="Price ৳" value={form.price} onChange={set("price")} />
            <Num label="Cost ৳" value={form.cost} onChange={set("cost")} />
            <Num label="Discount %" mode="decimal" value={form.discount} onChange={set("discount")} />
          </div>
          {price > 0 && (
            <p className="rounded-xl bg-mist p-3 text-sm">Sells at <b>{money(sells)}</b>{form.cost !== "" && <>, {profit >= 0 ? "earning" : "losing"} <b className={profit >= 0 ? "text-emerald-700" : "text-red-600"}>{money(Math.abs(profit))}</b> each</>}</p>
          )}
        </section>
      </div>

      <SaveBar status={uploading ? "Uploading photos" : dirty ? "Not saved yet" : "No changes"} error={error} saving={saving} disabled={uploading > 0 || !dirty} label={id ? "Save" : "Add product"} />
    </form>
  );
}
