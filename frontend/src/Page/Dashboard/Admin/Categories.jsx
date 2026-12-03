import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { IoMdAdd } from "react-icons/io";
import { IoSearch } from "react-icons/io5";
import { MdCategory } from "react-icons/md";
import useAxiosPublic, { uploadPhoto } from "../../../Hooks/useAxiosPublic";
import useAllProducts from "../../../Hooks/useAllProducts";
import useMainCategories from "../../../Hooks/useMainCategories";
import useCategories from "../../../Hooks/useCategories";
import useSubCategories from "../../../Hooks/useSubCategories";
import Dialog, { ask } from "../../../Components/Dialog";
import PhotoPick from "../../../Components/PhotoPick";
import { PickerField } from "../../../Components/Picker";
import { picked } from "../../../Components/forms";
import { failed } from "../../../Components/notify";
import { Empty, PageHead, Photo } from "../../../Components/ui";

const A = "/dashboard/Admin";
// the three levels are the same screen
const LEVELS = {
  main: { tab: "Main", title: "Main categories", one: "main category", path: "allmaincategories", endpoint: "maincategories", field: "mainCategory" },
  category: { tab: "Categories", title: "Categories", one: "category", path: "allcategories", endpoint: "categories", field: "category", parent: { key: "mainCategory", label: "Main category", level: "main" } },
  sub: { tab: "Sub", title: "Sub categories", one: "sub category", path: "allsubcategories", endpoint: "subcategories", field: "subCategory", parent: { key: "category", label: "Category", level: "category" } },
};

export default function Categories({ level }) {
  const all = { main: useMainCategories(), category: useCategories(), sub: useSubCategories() };
  const { title, one, endpoint, field, parent } = LEVELS[level];
  const [items, refetch] = all[level];
  const [products] = useAllProducts(false);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null); // {} = adding, an item = editing it

  const used = (name) => products.filter((p) => p[field] === name).length;
  const found = items.filter((i) => `${i.name} ${parent ? i[parent.key] : ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const groups = new Map();
  for (const item of found) {
    const key = parent ? item[parent.key] || "Not placed" : "";
    groups.set(key, [...(groups.get(key) || []), item]);
  }
  const add = (className) => <button type="button" className={`btn-wine ${className}`} onClick={() => setEditing({})}><IoMdAdd aria-hidden="true" className="text-xl" /> Add {one}</button>;

  return (
    <>
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <PageHead title={title} sub={`${items.length} in total`}>{add("max-lg:hidden")}</PageHead>
      <div className="mb-4 space-y-2">
        <nav aria-label="Category level" className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1 shadow-card sm:max-w-md">
          {Object.entries(LEVELS).map(([key, l]) => (
            <NavLink key={key} to={`${A}/${l.path}`} replace className={({ isActive }) => `grid min-h-11 place-items-center rounded-full text-sm font-semibold ${isActive ? "bg-ink text-surface" : "hover:text-wine"}`}>{l.tab}</NavLink>
          ))}
        </nav>
        {items.length > 6 && (
          <label className="relative block">
            <IoSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
            <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`Search ${title.toLowerCase()}`} className="field rounded-full pl-11" />
          </label>
        )}
      </div>
      {!found.length && <Empty icon={<MdCategory />} title={items.length ? "Nothing matches" : `No ${title.toLowerCase()} yet`} action="" />}
      <div className="space-y-5">
        {[...groups].map(([heading, list]) => (
          <section key={heading} aria-label={heading || title}>
            {heading && <h2 className="mb-2 text-sm font-bold text-ink/60">{heading}</h2>}
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 xl:grid-cols-6">
              {list.map((item) => (
                <li key={item._id}>
                  <button type="button" onClick={() => setEditing(item)} aria-label={`Edit ${item.name}`} className="card flex h-full w-full flex-col overflow-hidden text-left transition hover:-translate-y-0.5">
                    <Photo src={item.image} className="aspect-square w-full" />
                    <span className="block p-2">
                      <span className="line-clamp-2 break-words text-sm font-semibold leading-snug">{item.name || "Unnamed"}</span>
                      <span className="block text-xs text-ink/55">{used(item.name)} {used(item.name) === 1 ? "item" : "items"}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="buy-bar sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[150] mt-4 lg:hidden">{add("min-h-12 w-full shadow-card")}</div>
      {editing && <CategoryForm key={editing._id || "new"} item={editing} one={one} endpoint={endpoint} parent={parent} options={parent && all[parent.level][0]} used={editing._id ? used(editing.name) : 0} refetch={refetch} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryForm({ item, one, endpoint, parent, options, used, refetch, onClose }) {
  const axiosPublic = useAxiosPublic();
  const isNew = !item._id;
  const [name, setName] = useState(item.name || "");
  const [above, setAbove] = useState((parent && item[parent.key]) || "");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useMemo(() => file && URL.createObjectURL(file), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const changed = isNew || file || name !== item.name || (parent && above !== item[parent.key]);

  const submit = async (e) => {
    e.preventDefault();
    const bad = isNew && !file ? "Add a photo." : !name.trim() ? "Give it a name." : parent && !above ? `Choose the ${parent.label.toLowerCase()}.` : "";
    setError(bad);
    if (bad) return;
    setBusy(true);
    const fail = isNew ? "The category was not added." : "The category was not saved.";
    try {
      // a new picture only when one was picked
      const image = file ? await uploadPhoto(axiosPublic, file) : item.image;
      const payload = { name: name.trim(), ...(parent && { [parent.key]: above }), image };
      const res = isNew ? await axiosPublic.post(`/${endpoint}`, payload) : await axiosPublic.patch(`/${endpoint}/${item._id}`, payload);
      if (!(isNew ? res.data?.insertedId : res.data?.modifiedCount > 0)) return setError(fail);
      await refetch();
      toast.success(isNew ? "Category added" : "Category saved");
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || fail);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const text = used ? `${used} ${used === 1 ? "item uses" : "items use"} this name and will keep it, but shoppers cannot browse to it. This cannot be undone.` : "This cannot be undone.";
    if (!(await ask({ title: `Delete "${item.name}"?`, text, ok: "Delete", danger: true }))) return;
    try {
      const res = await axiosPublic.delete(`/${endpoint}/${item._id}`);
      if (!res.data?.deletedCount) return;
      await refetch();
      toast.success("Category deleted");
      onClose();
    } catch (err) {
      failed(err, "The category was not deleted.");
    }
  };

  return (
    <Dialog title={isNew ? `New ${one}` : `Edit ${one}`} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="flex items-start gap-3">
          <Photo src={preview || item.image} className="h-28 w-28 rounded-2xl" />
          <div className="grid min-w-0 flex-1 gap-2">
            <PhotoPick multiple={false} onChange={(e) => setFile(picked(e)[0] || null)}>{item.image || file ? "Change photo" : "Choose photo"}</PhotoPick>
          </div>
        </div>
        <label className="block"><span className="label">Name</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} enterKeyHint="done" autoCapitalize="words" />
        </label>
        {parent && <PickerField label={parent.label} value={above} items={(options || []).map((o) => ({ key: o.name, label: o.name, image: o.image }))} onChange={setAbove} />}
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
        <div className="flex gap-2">
          {!isNew && <button type="button" className="btn text-red-600 hover:bg-red-50" onClick={remove}>Delete</button>}
          <button type="submit" className="btn-wine flex-1" disabled={busy || !changed}>{busy ? "Saving" : isNew ? "Add" : "Save"}</button>
        </div>
      </form>
    </Dialog>
  );
}
