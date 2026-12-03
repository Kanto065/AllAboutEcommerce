import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { IoPersonCircle } from "react-icons/io5";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import useAxiosPublic, { uploadPhoto } from "../../Hooks/useAxiosPublic";
import Appearance from "../../Components/Appearance";
import PhotoPick from "../../Components/PhotoPick";
import { SaveBar, picked, useLeaveGuard } from "../../Components/forms";
import { PageHead, Spinner } from "../../Components/ui";

export default function EditProfile() {
  const [me, refetch] = useDatabaseUser();
  if (!me?._id) return <Spinner />;
  return <Form key={me._id} me={me} refetch={refetch} />;
}

function Form({ me, refetch }) {
  const axiosPublic = useAxiosPublic();
  const navigate = useNavigate();
  const start = { name: me.name || "", phone: me.phone || "", location: me.location || "" };
  const [form, setForm] = useState(start);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const preview = useMemo(() => file && URL.createObjectURL(file), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const dirty = Boolean(file) || JSON.stringify(form) !== JSON.stringify(start);
  const leaving = useLeaveGuard(dirty);
  const typed = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    const phone = form.phone.replace(/[\s-]/g, "");
    const bad = !form.name.trim() ? "Write your name."
      : !/^(\+?88)?01\d{9}$/.test(phone) ? "Enter a Bangladeshi mobile number, like 01712345678."
      : !form.location.trim() ? "Write your delivery address." : "";
    setError(bad);
    if (bad) return;
    setSaving(true);
    try {
      const image = file ? await uploadPhoto(axiosPublic, file) : me.image;
      const res = await axiosPublic.patch(`/users/${me._id}`, { ...form, phone, image });
      if (!res.data?.modifiedCount) return setError("Your profile was not saved.");
      leaving.current = true;
      await refetch();
      toast.success("Profile saved");
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.error || "Your profile was not saved.");
    } finally {
      setSaving(false);
    }
  };

  const photo = preview || me.image;
  return (
    <form onSubmit={save} noValidate className="max-w-2xl space-y-4">
      <Helmet><title>All About Craft BD | Edit profile</title></Helmet>
      <PageHead title="Edit profile" sub="Checkout fills these in for you." />
      <section aria-label="Photo" className="card flex items-center gap-4 p-4">
        {photo ? <img src={photo} alt="Your photo" className="h-24 w-24 shrink-0 rounded-full object-cover" /> : <IoPersonCircle aria-hidden="true" className="h-24 w-24 shrink-0 text-ink/25" />}
        <div className="grid min-w-0 flex-1 gap-2">
          <PhotoPick multiple={false} onChange={(e) => setFile(picked(e)[0] || null)}>{photo ? "Change photo" : "Choose a photo"}</PhotoPick>
        </div>
      </section>
      <section aria-label="Details" className="card space-y-4 p-4">
        <label className="block"><span className="label">Name</span>
          <input className="field min-h-12" autoComplete="name" autoCapitalize="words" enterKeyHint="next" value={form.name} onChange={typed("name")} />
        </label>
        <label className="block"><span className="label">Mobile number</span>
          <input className="field min-h-12" type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" placeholder="01XXXXXXXXX" value={form.phone} onChange={typed("phone")} />
        </label>
        <label className="block"><span className="label">Delivery address</span>
          <textarea className="field py-2" rows={3} autoComplete="street-address" placeholder="House, road, area, district" value={form.location} onChange={typed("location")} />
        </label>
        <p className="text-sm text-ink/60">Signed in as <b className="break-all">{me.email}</b></p>
      </section>
      {me.role === "admin" && <Appearance />} {/* a manager's profile page is this one */}
      <SaveBar status={dirty ? "Not saved yet" : "No changes"} error={error} saving={saving} disabled={!dirty} />
    </form>
  );
}
