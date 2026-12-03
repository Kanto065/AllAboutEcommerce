import { useState } from "react";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { FiEdit2, FiTrash2 } from "react-icons/fi";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import Dialog, { ask } from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";
import { PageHead } from "../../../Components/ui";

// Main categories, categories and sub categories are the same screen.
// parent: { key, label, options } for the level above, when there is one.
export default function CategoryManager({ title, endpoint, items = [], refetch, parent }) {
  const axiosPublic = useAxiosPublic();
  const [editing, setEditing] = useState(null); // {} = adding, an item = editing it

  const remove = async (item) => {
    if (!(await ask({ title: `Delete "${item.name}"?`, text: "This cannot be undone.", ok: "Delete", danger: true }))) return;
    try {
      const res = await axiosPublic.delete(`/${endpoint}/${item._id}`);
      if (res.data?.deletedCount) {
        toast.success("Category deleted");
        refetch();
      }
    } catch (err) {
      failed(err, "Failed to delete category");
    }
  };

  return (
    <>
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <PageHead title={title} sub={`${items.length} in total`}>
        <button type="button" className="btn-wine" onClick={() => setEditing({})}>Add one</button>
      </PageHead>
      <ul className="card divide-y divide-ink/10">
        {items.map((item) => (
          <li key={item._id} className="flex items-center gap-3 p-3">
            <img src={item.image} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words font-semibold">{item.name || "Unnamed"}</p>
              {parent && <p className="truncate text-sm text-ink/60">{parent.label}: {typeof item[parent.key] === "string" ? item[parent.key] : "Unknown"}</p>}
            </div>
            <button type="button" className="icon-btn" aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}><FiEdit2 /></button>
            <button type="button" className="icon-btn hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${item.name}`} onClick={() => remove(item)}><FiTrash2 /></button>
          </li>
        ))}
        {items.length === 0 && <li className="p-8 text-center text-ink/60">Nothing here yet.</li>}
      </ul>
      {editing && <CategoryForm item={editing} endpoint={endpoint} parent={parent} refetch={refetch} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryForm({ item, endpoint, parent, refetch, onClose }) {
  const axiosPublic = useAxiosPublic();
  const isNew = !item._id;
  const [name, setName] = useState(item.name || "");
  const [above, setAbove] = useState((parent && item[parent.key]) || "");
  const [icon, setIcon] = useState(null);
  const [busy, setBusy] = useState(false);
  const options = parent?.options?.map((o) => o.name) || [];
  if (above && !options.includes(above)) options.unshift(above);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const fail = isNew ? "Failed to add category" : "Failed to update category";
    try {
      let image = isNew ? "" : item.icon;
      if (icon) {
        const body = new FormData();
        body.append("file", icon);
        image = (await axiosPublic.post("/upload", body, { headers: { "Content-Type": "multipart/form-data" } })).data.url;
      }
      const payload = { name, ...(parent && { [parent.key]: above }), image };
      const res = isNew ? await axiosPublic.post(`/${endpoint}`, payload) : await axiosPublic.patch(`/${endpoint}/${item._id}`, payload);
      if (isNew ? res?.data?.insertedId : res?.data?.modifiedCount > 0) {
        toast.success(isNew ? "Category added" : "Category updated");
        refetch();
        onClose();
      } else {
        toast.error(fail);
      }
    } catch (error) {
      console.error(fail, error);
      toast.error(fail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={isNew ? "Add category" : "Edit category"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block"><span className="label">Name</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="block"><span className="label">{isNew ? "Image" : "New image (optional)"}</span>
          <input type="file" accept="image/*" className="field py-2 text-sm" onChange={(e) => setIcon(e.target.files[0])} required={isNew} />
        </label>
        {parent && (
          <label className="block"><span className="label">{parent.label}</span>
            <select className="field" value={above} onChange={(e) => setAbove(e.target.value)} required>
              <option value="" disabled>Select {parent.label.toLowerCase()}</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        )}
        <button type="submit" className="btn-wine w-full" disabled={busy}>{busy ? "Saving..." : isNew ? "Add" : "Save changes"}</button>
      </form>
    </Dialog>
  );
}
