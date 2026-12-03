import { useEffect, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQueryClient } from "@tanstack/react-query";
import JoditEditor from "jodit-react";
import toast from "react-hot-toast";
import { IoMdAdd, IoMdClose, IoMdRemove } from "react-icons/io";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useAllProducts from "../../../Hooks/useAllProducts";
import useMainCategories from "../../../Hooks/useMainCategories";
import useCategories from "../../../Hooks/useCategories";
import useSubCategories from "../../../Hooks/useSubCategories";
import Dialog, { ask } from "../../../Components/Dialog";
import PhotoPick from "../../../Components/PhotoPick";
import { failed } from "../../../Components/notify";
import { Chip, Empty, PageHead, Spinner, finalPrice, money } from "../../../Components/ui";
import { thumb } from "../../../img";
import { movedRow, newRow, nameOf, rebase, rowProblem, savedRow, saveRequest, sharedFrom } from "../../../groupDraft";

const LIST = "/dashboard/Admin/allProducts";
const FILTERS = [["", "All", () => true], ["out", "Sold out", (q) => q < 1], ["low", "Low", (q) => q > 0 && q < 5]];
// camera and chat apps name files by number or date; those make useless option names
const nameFromFile = (file) => {
  const base = file.name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").trim();
  return /^(img|dsc|pxl|screenshot|whatsapp|photo|image|received|fb|messenger)\b|^(img|dsc|pxl)[\s-]?\d|^[\d\s().-]+$|^[0-9a-f-]{16,}$/i.test(base) ? "" : base;
};

/** /allProducts/group/new (optionally ?from=<product id>) and /allProducts/group/:groupId */
export default function ProductEditor() {
  const { groupId } = useParams();
  const [params] = useSearchParams();
  const from = params.get("from");
  const axiosPublic = useAxiosPublic();
  const [start, setStart] = useState(null);

  useEffect(() => {
    let live = true;
    setStart(null);
    (async () => {
      if (groupId) {
        const { data } = await axiosPublic.get(`/products/group/${encodeURIComponent(groupId)}`);
        return { shared: sharedFrom(data.mainProduct, data.variants), rows: data.variants.map(savedRow) };
      }
      const { data } = from ? await axiosPublic.get(`/products/${encodeURIComponent(from)}`) : {};
      return data?._id && !data.productGroupId ? { shared: sharedFrom(data), rows: [movedRow(data)] } : { shared: sharedFrom(), rows: [] };
    })().then((s) => live && setStart(s), () => live && setStart(false));
    return () => { live = false; };
  }, [groupId, from, axiosPublic]);

  if (start === null) return <Spinner />;
  if (start === false) return <Empty title="Could not open this product" text="It may have been deleted. Check your connection and try again." to={LIST} action="Back to products" />;
  return <Editor key={groupId || `new-${from}`} groupId={groupId} start={start} />;
}

function Editor({ groupId, start }) {
  const axiosPublic = useAxiosPublic();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [shared, setShared] = useState(start.shared);
  const [rows, setRows] = useState(start.rows);
  const [defaults, setDefaults] = useState(() => {
    const first = start.rows[0];
    return { price: first?.price || "", cost: first?.cost || "", discount: first?.discount || "", size: "" };
  });
  const [filter, setFilter] = useState("");
  const [find, setFind] = useState("");
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const [photosOf, setPhotosOf] = useState(null); // row key
  const [moving, setMoving] = useState(false);
  const leaving = useRef(false);

  const request = saveRequest(groupId, shared, rows);
  const dirty = uploading > 0 || request.options.length > 0 || request.remove.length > 0 || JSON.stringify(shared) !== JSON.stringify(start.shared);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname);
  const asking = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked" || asking.current) return;
    asking.current = true;
    // a moment's wait: after the phone's Back button the router is still putting this page back
    setTimeout(async () => {
      const leave = await ask({ title: "Leave without saving?", text: "Your changes to this product will be lost.", ok: "Leave", cancel: "Keep editing", danger: true });
      asking.current = false;
      leave ? blocker.proceed() : blocker.reset();
    }, 100);
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const info = (key, value) => setShared((s) => ({ ...s, [key]: value }));
  const patch = (key, change) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...(typeof change === "function" ? change(r) : change) } : r)));

  // one upload at a time keeps a phone's connection and memory calm
  const upload = async (files, done) => {
    setUploading((n) => n + files.length);
    for (const file of files) {
      try {
        const body = new FormData();
        body.append("file", file);
        const { data } = await axiosPublic.post("/upload", body);
        done(data.url, file);
      } catch (err) {
        failed(err, `Could not upload ${file.name}.`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };
  const picked = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    return files;
  };
  const defaultsNow = useRef(defaults);
  defaultsNow.current = defaults;
  const showAll = () => { setFilter(""); setFind(""); };
  const addPhotos = (e) => {
    showAll();
    upload(picked(e), (url, file) => setRows((all) => [...all, newRow({ ...defaultsNow.current, label: nameFromFile(file), images: [url] })]));
  };

  const apply = (size) => {
    const values = Object.fromEntries(["price", "cost", "discount"].filter((k) => defaults[k] !== "").map((k) => [k, defaults[k]]));
    const hit = (r) => !r.removed && (size === undefined || r.size.trim().toLowerCase() === size.toLowerCase());
    const n = rows.filter(hit).length;
    if (!Object.keys(values).length) return toast.error("Type a default price, cost or discount first.");
    setRows((all) => all.map((r) => (hit(r) ? { ...r, ...values } : r)));
    toast.success(n ? `Applied to ${n} ${n === 1 ? "option" : "options"}. Not saved yet.` : "No option has that size.");
  };

  const copy = (row) => setRows((all) => {
    const at = all.findIndex((r) => r.key === row.key);
    const twin = newRow({ label: row.label, price: row.price, cost: row.cost, discount: row.discount, images: row.images });
    return [...all.slice(0, at + 1), twin, ...all.slice(at + 1)];
  });

  const remove = async (row) => {
    if (!row.id) {
      // not saved here yet; still ask, so a stray tap does not lose the photo and typing
      if (!row.moveIn && !(await ask({ title: "Remove this new option?", ok: "Remove", danger: true }))) return;
      return setRows((all) => all.filter((r) => r.key !== row.key));
    }
    const action = await ask({
      title: `Remove "${row.orig.name}"?`,
      text: "Delete: the option is gone for good.\nMake separate: it stays in the shop as its own product.\nNothing happens until you press Save.",
      actions: [{ value: "detach", label: "Make separate product", className: "btn-wine" }, { value: "delete", label: "Delete", className: "btn-danger" }],
    });
    if (action) patch(row.key, { removed: action });
  };

  const save = async (e) => {
    e.preventDefault();
    setTried(true);
    setError("");
    const missing = !shared.productGroupName.trim() ? "Give the product a name." : !shared.mainCategory ? "Choose a main category." : "";
    if (missing) return setError(missing);
    const bad = rows.find(rowProblem);
    if (bad) {
      showAll();
      setTimeout(() => document.getElementById(`row-${bad.key}`)?.scrollIntoView({ block: "center" }));
      return setError(`${nameOf(bad) || "A new option"}: ${rowProblem(bad)}`);
    }
    if (!rows.some((r) => !r.removed)) return setError("A product needs at least one option. To remove it all, delete it from the product list.");
    setSaving(true);
    try {
      await axiosPublic.post("/products/group/save", request);
      leaving.current = true;
      await queryClient.invalidateQueries({ queryKey: ["allProducts"] });
      toast.success("Saved");
      navigate(LIST);
    } catch (err) {
      setError(err.response?.data?.message || "Could not save. Check your connection and try again.");
      if (err.response?.status === 409 && groupId) {
        const now = await axiosPublic.get(`/products/group/${encodeURIComponent(groupId)}`).catch(() => null);
        if (now) setRows((all) => rebase(all, now.data.variants));
      }
    } finally {
      setSaving(false);
    }
  };

  const live = rows.filter((r) => !r.removed);
  const sizes = [...new Set(live.map((r) => r.size.trim()).filter(Boolean))];
  // filters judge the saved stock, so a row does not vanish while its number is being typed
  const matches = (r, check) => !r.orig || check(Number(r.orig.quantity) || 0);
  const test = FILTERS.find((f) => f[0] === filter)[2];
  const shown = rows.filter((r) => matches(r, test) && nameOf(r).toLowerCase().includes(find.trim().toLowerCase()));
  const total = live.reduce((s, r) => s + Math.max(0, Number(r.quantity) || 0), 0);
  const changed = request.options.length + request.remove.length;
  const photoRow = rows.find((r) => r.key === photosOf);

  return (
    <form onSubmit={save} noValidate className="mx-auto max-w-3xl space-y-4"
      // the keyboard's Go key closes the keyboard; only the Save button saves
      onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); e.target.blur(); } }}>
      <Helmet><title>{`All About Craft BD | ${groupId ? "Edit product" : "New product"}`}</title></Helmet>
      <PageHead title={groupId ? "Edit product" : "New product with options"} sub={`${live.length} ${live.length === 1 ? "option" : "options"}, ${total} in stock`}>
        <Link to={LIST} className="btn-line">All products</Link>
      </PageHead>

      <section className="card space-y-3 p-4" aria-label="Product">
        <label className="block"><span className="label">Product name</span>
          <input className="field w-full" value={shared.productGroupName} onChange={(e) => info("productGroupName", e.target.value)} placeholder="e.g. Alcohol Ink" />
        </label>
        <Categories shared={shared} setShared={setShared} />
        <label className="block"><span className="label">Description</span>
          <textarea className="field w-full py-2" rows={3} value={shared.description} onChange={(e) => info("description", e.target.value)} />
        </label>
        <details>
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Details (long text)</summary>
          <JoditEditor value={shared.details} onBlur={(v) => info("details", v)} onChange={() => {}} />
        </details>
        <div>
          <span className="label">Shared photos (shown with every option)</span>
          <Photos images={shared.groupImages} onChange={(groupImages) => info("groupImages", groupImages)} onPick={(e) => upload(picked(e), (url) => setShared((s) => ({ ...s, groupImages: [...s.groupImages, url] })))} />
        </div>
      </section>

      <section className="card space-y-3 p-4" aria-labelledby="defaults">
        <div>
          <h2 id="defaults" className="text-lg font-bold">Defaults</h2>
          <p className="text-sm text-ink/60">New options start with these.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Num label="Default price ৳" value={defaults.price} onChange={(v) => setDefaults((d) => ({ ...d, price: v }))} />
          <Num label="Default cost ৳" value={defaults.cost} onChange={(v) => setDefaults((d) => ({ ...d, cost: v }))} />
          <Num label="Default discount %" mode="decimal" value={defaults.discount} onChange={(v) => setDefaults((d) => ({ ...d, discount: v }))} />
          <label className="block min-w-0"><span className="label">Default size / group</span>
            <input className="field w-full" list="sizes" value={defaults.size} onChange={(e) => setDefaults((d) => ({ ...d, size: e.target.value }))} placeholder="optional" />
          </label>
        </div>
        <datalist id="sizes">{sizes.map((s) => <option key={s} value={s} />)}</datalist>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-line text-sm" onClick={() => apply()}>Apply prices to all</button>
          {defaults.size.trim() && <button type="button" className="btn-line text-sm" onClick={() => apply(defaults.size.trim())}>Apply prices to size {defaults.size.trim()}</button>}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="options">
        <h2 id="options" className="text-lg font-bold">Options</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <PhotoPick onChange={addPhotos}>
            <IoMdAdd aria-hidden="true" className="shrink-0 text-xl" /> <span><b className="text-ink">Add photos</b>: each becomes an option</span>
          </PhotoPick>
          <button type="button" className="drop" onClick={() => setMoving(true)}><span><b className="text-ink">Move in</b> a product already in the shop</span></button>
        </div>
        {rows.length > 5 && (
          <div className="space-y-2">
            <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find an option" aria-label="Find an option" className="field w-full rounded-full" />
            <div className="flex flex-wrap gap-2">
              {FILTERS.map(([key, label, check]) => <Chip key={key} active={filter === key} onClick={() => setFilter(key)}>{label} {rows.filter((r) => matches(r, check)).length}</Chip>)}
            </div>
          </div>
        )}
        <ul className="space-y-3">
          {shown.map((row) => (
            <Row key={row.key} row={row} problem={tried ? rowProblem(row) : ""} patch={patch} onCopy={copy} onRemove={remove} onPhotos={setPhotosOf} />
          ))}
        </ul>
        {!shown.length && <p className="card p-6 text-center text-ink/60">{rows.length ? "No option matches." : "No options yet. Add photos to start."}</p>}
      </section>

      <div className="buy-bar save-bar sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[150] space-y-2 rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink/10 lg:bottom-3">
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-ink/60" aria-live="polite">
            {uploading > 0 ? `Uploading ${uploading} ${uploading === 1 ? "photo" : "photos"}` : changed ? `${changed} ${changed === 1 ? "option" : "options"} changed` : dirty ? "Product details changed" : "No changes"}
          </p>
          <button type="submit" className="btn-wine min-w-32" disabled={saving || uploading > 0 || !dirty}>{saving ? "Saving" : "Save"}</button>
        </div>
      </div>

      {photoRow && (
        <Dialog title={nameOf(photoRow) || "New option"} onClose={() => setPhotosOf(null)}>
          <Photos images={photoRow.images} onChange={(images) => patch(photoRow.key, { images })}
            onPick={(e) => upload(picked(e), (url) => patch(photoRow.key, (r) => ({ images: [...r.images, url] })))} />
          <p className="mt-2 text-sm text-ink/60">The first photo is the one shoppers see on the option.</p>
          <form method="dialog"><button className="btn-wine mt-3 w-full">Done</button></form>
        </Dialog>
      )}
      {moving && <MoveIn taken={rows.map((r) => r.moveIn)} onClose={() => setMoving(false)} onPick={(p) => { setRows((all) => [...all, movedRow(p)]); showAll(); setMoving(false); }} />}
    </form>
  );
}

function Num({ label, value, onChange, mode = "numeric" }) {
  return (
    <label className="block min-w-0"><span className="label">{label}</span>
      <input className="field w-full" type="number" inputMode={mode} min="0" step="1" value={value} onChange={(e) => onChange(e.target.value)} onWheel={(e) => e.target.blur()} />
    </label>
  );
}

function Row({ row, problem, patch, onCopy, onRemove, onPhotos }) {
  const name = nameOf(row) || "new option";
  const set = (field) => (value) => patch(row.key, { [field]: value, note: "" });
  const qty = Number(row.quantity) || 0;
  const step = "grid h-14 w-14 shrink-0 select-none place-items-center rounded-full bg-white text-2xl shadow-card active:scale-90 disabled:opacity-30";

  if (row.removed) {
    return (
      <li className="card flex items-center gap-3 p-3 ring-2 ring-red-300">
        <p className="min-w-0 flex-1 break-words text-sm"><b>{row.orig.name}</b> {row.removed === "delete" ? "will be deleted" : "will become a separate product"} when you save.</p>
        <button type="button" className="btn-line text-sm" onClick={() => patch(row.key, { removed: undefined })}>Undo</button>
      </li>
    );
  }

  return (
    <li id={`row-${row.key}`} aria-label={name} className={`card space-y-3 p-3 ${problem ? "ring-2 ring-red-400" : ""}`}>
      <div className="flex gap-3">
        <button type="button" onClick={() => onPhotos(row.key)} aria-label={`Photos of ${name}`} className="relative h-24 w-24 shrink-0 self-start overflow-hidden rounded-xl bg-mist">
          {row.images[0] ? <img src={thumb(row.images[0])} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="text-sm">No photo</span>}
          <span className="absolute inset-x-0 bottom-0 bg-ink/70 text-xs font-semibold text-white">{row.images.length === 1 ? "1 photo" : `${row.images.length} photos`}</span>
        </button>
        <div className="min-w-0 flex-1 space-y-2">
          <label className="block"><span className="label">Name{!row.id && <span className="ml-2 rounded-full bg-resin-tint px-2 text-xs text-resin-dark">{row.moveIn ? "moving in" : "new"}</span>}</span>
            <input className="field w-full" value={row.label} onChange={(e) => set("label")(e.target.value)} placeholder="e.g. Red" />
          </label>
          <label className="block"><span className="label">Size / group</span>
            <input className="field w-full" list="sizes" value={row.size} onChange={(e) => set("size")(e.target.value)} placeholder="optional" />
          </label>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Num label="Price ৳" value={row.price} onChange={set("price")} />
        <Num label="Cost ৳" value={row.cost} onChange={set("cost")} />
        <Num label="Discount %" mode="decimal" value={row.discount} onChange={set("discount")} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Stock</span>
          <div className="flex items-center gap-1 rounded-full bg-mist p-1" role="group" aria-label={`Stock of ${name}`}>
            <button type="button" className={step} aria-label="One less in stock" disabled={qty <= 0} onClick={() => set("quantity")(String(qty - 1))}><IoMdRemove /></button>
            <input className="field h-14 w-16 px-1 text-center text-xl font-bold" type="number" inputMode="numeric" min="0" step="1" aria-label={`Stock count of ${name}`} value={row.quantity} onChange={(e) => set("quantity")(e.target.value)} onWheel={(e) => e.target.blur()} />
            <button type="button" className={step} aria-label="One more in stock" onClick={() => set("quantity")(String(Math.max(0, qty + 1)))}><IoMdAdd /></button>
          </div>
        </div>
        {Number(row.discount) > 0 && row.price !== "" && <span className="text-sm text-ink/60">sells at {money(finalPrice(row))}</span>}
      </div>
      {(problem || row.note) && <p className="text-sm font-semibold text-red-600">{problem || row.note}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-line px-4 text-sm" onClick={() => onCopy(row)}>Copy for another size</button>
        <button type="button" className="btn px-4 text-sm text-red-600 hover:bg-red-50" onClick={() => onRemove(row)} aria-label={`Remove ${name}`}>Remove</button>
      </div>
    </li>
  );
}

function Photos({ images, onChange, onPick }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {images.map((src, i) => (
        <div key={src} className="relative aspect-square">
          <img src={thumb(src)} alt={`Photo ${i + 1}`} className="h-full w-full rounded-xl object-cover" />
          <button type="button" className="photo-x" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(images.filter((x) => x !== src))}><IoMdClose /></button>
        </div>
      ))}
      <PhotoPick onChange={onPick} className="drop aspect-square flex-col p-2">
        <IoMdAdd aria-hidden="true" className="text-2xl" /> Add photo
      </PhotoPick>
    </div>
  );
}

function Categories({ shared, setShared }) {
  const [mains] = useMainCategories();
  const [categories] = useCategories();
  const [subs] = useSubCategories();
  const levels = [
    ["mainCategory", "Main category", mains, { category: "", subCategory: "" }],
    ["category", "Category", categories.filter((c) => c.mainCategory === shared.mainCategory), { subCategory: "" }],
    ["subCategory", "Sub category", subs.filter((c) => c.category === shared.category), {}],
  ];
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {levels.map(([key, label, list, below]) => {
        const names = list.map((c) => c.name);
        if (shared[key] && !names.includes(shared[key])) names.push(shared[key]); // never silently drop a saved value
        return (
          <label key={key} className="block min-w-0"><span className="label">{label}</span>
            <select className="field w-full" value={shared[key]} onChange={(e) => setShared((s) => ({ ...s, ...below, [key]: e.target.value }))}>
              <option value="">{key === "mainCategory" ? "Choose" : "None"}</option>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        );
      })}
    </div>
  );
}

function MoveIn({ taken, onPick, onClose }) {
  const [products] = useAllProducts(false);
  const [q, setQ] = useState("");
  const found = products.filter((p) => !p.productGroupId && !taken.includes(p._id) && p.name?.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Dialog title="Move a product in" onClose={onClose}>
      <p className="mb-2 text-sm text-ink/60">It becomes an option here and takes this product&apos;s category and description.</p>
      <input type="search" className="field w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by name" aria-label="Find a product" />
      <ul className="mt-2 divide-y divide-ink/10">
        {found.slice(0, 30).map((p) => (
          <li key={p._id}>
            <button type="button" onClick={() => onPick(p)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left hover:text-wine">
              <img src={thumb(p.images?.[0])} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 break-words font-medium">{p.name}</span>
              <span className="text-right text-sm text-ink/60">{money(p.price)}<br />{p.quantity} in stock</span>
            </button>
          </li>
        ))}
        {!found.length && <li className="py-6 text-center text-ink/60">No separate product matches.</li>}
      </ul>
    </Dialog>
  );
}
