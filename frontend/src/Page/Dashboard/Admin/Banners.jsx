import { useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import useBanners from "../../../Hooks/useAllBanners";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import { ask } from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";
import { PageHead } from "../../../Components/ui";
import Offers from "./Offers";

export default function Banners() {
  const axiosPublic = useAxiosPublic();
  const [banners, refetch] = useBanners();
  const [add, setAdd] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const uploadImage = async (file) => {
    const formData = new FormData();
    formData.append("file", file);
    const response = await axiosPublic.post("/upload", formData, { headers: { "Content-Type": "multipart/form-data" } });
    return response.data.url;
  };

  const run = async (request, done) => {
    setBusy(true);
    try {
      if (await request()) {
        toast.success(done);
        refetch();
      }
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };

  const handleBanner = async () => {
    if (!add) return toast.error("Please select a file before uploading.");
    if (!(await ask({ title: "Add this banner?", text: add.name, ok: "Add banner" }))) return;
    run(async () => {
      const res = await axiosPublic.post(`/banners`, { image: await uploadImage(add) });
      if (!res.data?.insertedId) return false;
      setAdd(null);
      input.current.value = "";
      return true;
    }, "Banner added");
  };

  const handleDelete = async (id) => {
    if (!(await ask({ title: "Delete this banner?", text: "This cannot be undone.", ok: "Delete banner", danger: true }))) return;
    run(async () => (await axiosPublic.delete(`/banners/${id}`)).data?.deletedCount, "Banner deleted");
  };

  const handleUpdate = async (id, target) => {
    const file = target.files[0];
    target.value = ""; // so the same file can be picked again
    if (!file || !(await ask({ title: "Replace this banner?", text: file.name, ok: "Replace" }))) return;
    run(async () => (await axiosPublic.patch(`/banners/${id}`, { image: await uploadImage(file) })).data?.modifiedCount > 0, "Banner updated");
  };

  return (
    <div className="space-y-5">
      <Helmet><title>All About Craft BD | Banners</title></Helmet>
      <PageHead title="Banners & notice" />
      <Offers />
      <section className="card space-y-3 p-4 md:p-5">
        <label className="block"><span className="label">New banner</span>
          <input ref={input} type="file" accept="image/*" className="field py-2 text-sm" onChange={(e) => setAdd(e.target.files[0])} />
        </label>
        <button type="button" onClick={handleBanner} className="btn-wine" disabled={busy}>{busy ? "Please wait..." : "Add banner"}</button>
      </section>
      <ul className="space-y-4">
        {banners?.map((banner) => (
          <li key={banner?._id} className="card overflow-hidden">
            <img className="aspect-[1.86/1] w-full bg-mist object-contain md:aspect-[2.3/1]" src={banner?.image} alt="Banner" />
            <div className="flex flex-wrap justify-end gap-2 p-3">
              <button type="button" onClick={() => handleDelete(banner?._id)} className="btn-line text-red-600" disabled={busy}>Delete</button>
              <label className={`btn-wine relative cursor-pointer focus-within:ring-2 focus-within:ring-resin focus-within:ring-offset-2 ${busy ? "pointer-events-none opacity-50" : ""}`}>
                Replace image
                <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => handleUpdate(banner?._id, e.target)} />
              </label>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
