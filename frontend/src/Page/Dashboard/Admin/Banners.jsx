import { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { IoMdAdd } from "react-icons/io";
import { MdCampaign, MdEdit } from "react-icons/md";
import useBanners from "../../../Hooks/useAllBanners";
import useAxiosPublic, { uploadPhoto } from "../../../Hooks/useAxiosPublic";
import Dialog, { ask } from "../../../Components/Dialog";
import PhotoPick from "../../../Components/PhotoPick";
import { picked } from "../../../Components/forms";
import { failed } from "../../../Components/notify";
import { PageHead } from "../../../Components/ui";

export default function Banners() {
  const [banners, refetch] = useBanners();
  const [open, setOpen] = useState(null); // { banner } to change one, { file } to add one

  return (
    <div className="max-w-4xl space-y-6">
      <Helmet><title>All About Craft BD | Banners & notice</title></Helmet>
      <PageHead title="Banners & notice" />
      <Notice />
      <section aria-labelledby="banners" className="space-y-3">
        <div>
          <h2 id="banners" className="text-lg font-bold">Home page banners</h2>
          <p className="text-sm text-ink/60">They take turns at the top of the home page. Wide pictures fit best.</p>
        </div>
        <ul className="grid gap-3 md:grid-cols-2">
          {banners.map((b, i) => (
            <li key={b._id}>
              <button type="button" onClick={() => setOpen({ banner: b })} aria-label={`Change banner ${i + 1}`} className="card relative block w-full overflow-hidden transition hover:-translate-y-0.5">
                <img src={b.image} alt="" className="aspect-[1.86/1] w-full bg-resin-tint object-contain" />
                <span className="absolute left-2 top-2 rounded-full bg-night/80 px-3 py-1 text-xs font-bold text-white">{i + 1} of {banners.length}</span>
                <span aria-hidden="true" className="absolute bottom-2 right-2 grid h-11 w-11 place-items-center rounded-full bg-surface/95 text-xl shadow-card"><MdEdit /></span>
              </button>
            </li>
          ))}
          <li className="grid content-center gap-2">
            <PhotoPick multiple={false} onChange={(e) => { const [file] = picked(e); if (file) setOpen({ file }); }} className="drop min-h-24">
              <IoMdAdd aria-hidden="true" className="text-2xl" /> <b className="text-ink">Add a banner</b>
            </PhotoPick>
          </li>
        </ul>
      </section>
      {open && <BannerSheet {...open} refetch={refetch} onClose={() => setOpen(null)} />}
    </div>
  );
}

// See it before it goes on the shop: a new banner, or the replacement of one.
function BannerSheet({ banner, file: first, refetch, onClose }) {
  const axiosPublic = useAxiosPublic();
  const [file, setFile] = useState(first || null);
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => file && URL.createObjectURL(file), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const run = async (request, done, fail) => {
    setBusy(true);
    try {
      if (!(await request())) return failed(null, fail);
      await refetch();
      toast.success(done);
      onClose();
    } catch (err) {
      failed(err, fail);
    } finally {
      setBusy(false);
    }
  };
  const save = () => run(async () => {
    const image = await uploadPhoto(axiosPublic, file);
    if (!banner) return (await axiosPublic.post("/banners", { image })).data?.insertedId;
    return (await axiosPublic.patch(`/banners/${banner._id}`, { image })).data?.modifiedCount > 0;
  }, banner ? "Banner updated" : "Banner added", "The banner was not saved.");
  const remove = async () => {
    if (await ask({ title: "Delete this banner?", text: "This cannot be undone.", ok: "Delete banner", danger: true }))
      run(async () => (await axiosPublic.delete(`/banners/${banner._id}`)).data?.deletedCount, "Banner deleted", "The banner was not deleted.");
  };

  return (
    <Dialog title={banner ? "Banner" : "New banner"} onClose={onClose}>
      <div className="space-y-3">
        <img src={preview || banner.image} alt="Preview" className="aspect-[1.86/1] w-full rounded-2xl bg-resin-tint object-contain" />
        <div className="grid gap-2">
          <PhotoPick multiple={false} onChange={(e) => { const [f] = picked(e); if (f) setFile(f); }}>{banner && !file ? "Replace the picture" : "Choose a different picture"}</PhotoPick>
        </div>
        <div className="flex gap-2">
          {banner && <button type="button" className="btn text-red-600 hover:bg-red-50" disabled={busy} onClick={remove}>Delete</button>}
          <button type="button" className="btn-wine flex-1" disabled={busy || !file} onClick={save}>{busy ? "Saving" : banner ? "Save" : "Add banner"}</button>
        </div>
      </div>
    </Dialog>
  );
}

// The line that runs under the menu, with a preview of how it reads.
function Notice() {
  const axiosPublic = useAxiosPublic();
  const { data: offer, refetch, isPending } = useQuery({ queryKey: ["offertag"], queryFn: async () => (await axiosPublic.get("/offertag")).data?.[0] || null });
  const [draft, setDraft] = useState(null); // null until typed in
  const [busy, setBusy] = useState(false);
  const text = draft ?? offer?.offer ?? "";
  const changed = draft !== null && draft !== (offer?.offer || "");

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await axiosPublic.patch(`/offertag/${offer._id}`, { updateOffer: text });
      if (!res.data?.modifiedCount) return failed(null, "The notice was not updated.");
      await refetch();
      setDraft(null);
      toast.success("Notice updated");
    } catch (err) {
      failed(err, "The notice was not updated.");
    } finally {
      setBusy(false);
    }
  };

  if (isPending) return <div className="card h-40 animate-pulse" />;
  if (!offer) return <p className="card p-4 text-ink/60">This shop has no notice record yet.</p>;
  return (
    <form onSubmit={save} className="card overflow-hidden">
      <p className="flex items-center gap-2 border-b border-ink/10 bg-mist px-4 py-2 text-sm" aria-hidden="true">
        <MdCampaign className="shrink-0 text-xl text-wine" /><span className="truncate">{text || "No notice is shown"}</span>
      </p>
      <div className="space-y-2 p-4">
        <label className="block"><span className="label">Shop notice</span>
          <textarea rows={3} value={text} onChange={(e) => setDraft(e.target.value)} className="field py-2" placeholder="Shown running under the menu" />
        </label>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-ink/55">{text.length} characters</span>
          <button type="submit" className="btn-wine min-w-36" disabled={busy || !changed || !text.trim()}>{busy ? "Saving" : "Save notice"}</button>
        </div>
      </div>
    </form>
  );
}
