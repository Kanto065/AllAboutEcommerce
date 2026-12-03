import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import toast from "react-hot-toast";
import { IoPersonCircle, IoSearch } from "react-icons/io5";
import { MdChevronRight, MdErrorOutline, MdListAlt, MdPeopleOutline } from "react-icons/md";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useAuth from "../../../Hooks/useAuth";
import Contact from "../../../Components/Contact";
import Dialog, { ask } from "../../../Components/Dialog";
import { failed } from "../../../Components/notify";
import { Chip, Empty, PageHead, Spinner } from "../../../Components/ui";

const Face = ({ user, className = "h-12 w-12 text-5xl" }) => (user.image
  ? <img src={user.image} alt="" loading="lazy" className={`shrink-0 rounded-full object-cover ${className}`} />
  : <IoPersonCircle aria-hidden="true" className={`shrink-0 text-ink/25 ${className}`} />);
const AdminTag = () => <span className="shrink-0 rounded-full bg-wine-tint px-3 py-1 text-xs font-bold text-wine">Admin</span>;

export default function AllUsers() {
  const axiosPublic = useAxiosPublic();
  const [q, setQ] = useState("");
  const [adminsOnly, setAdminsOnly] = useState(false);
  const [limit, setLimit] = useState(30);
  const [open, setOpen] = useState(null); // user id
  const { data: users = [], refetch, isPending, isError } = useQuery({ queryKey: ["users"], queryFn: async () => (await axiosPublic.get("/users")).data });

  const term = q.trim().toLowerCase();
  const admins = users.filter((u) => u.role === "admin");
  // the team first, then the newest accounts
  const list = [...admins, ...users.filter((u) => u.role !== "admin").reverse()]
    .filter((u) => (!adminsOnly || u.role === "admin") && (!term || [u.name, u.email, u.phone].some((v) => String(v || "").toLowerCase().includes(term))));
  const shown = users.find((u) => u._id === open);

  return (
    <>
      <Helmet><title>All About Craft BD | Users</title></Helmet>
      <PageHead title="Users" sub={`${users.length} accounts`} />
      <div className="max-w-3xl">
        <div className="mb-3 space-y-2">
          <label className="relative block">
            <IoSearch aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
            <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email or phone" aria-label="Find users" className="field rounded-full pl-11" />
          </label>
          <div className="flex gap-2">
            <Chip active={!adminsOnly} onClick={() => setAdminsOnly(false)}>Everyone {users.length}</Chip>
            <Chip active={adminsOnly} onClick={() => setAdminsOnly(true)}>Admins {admins.length}</Chip>
          </div>
        </div>
        {isPending ? <Spinner />
          : isError && !users.length ? <div role="alert" className="card flex flex-col items-center gap-3 p-8"><MdErrorOutline className="text-4xl text-red-600" /><p>Could not load the accounts.</p><button type="button" className="btn-wine" onClick={() => refetch()}>Try again</button></div>
          : !list.length ? <Empty icon={<MdPeopleOutline />} title="Nobody matches" action="" />
          : (
            <ul className="card divide-y divide-ink/10 overflow-hidden">
              {list.slice(0, limit).map((u) => (
                <li key={u._id}>
                  <button type="button" onClick={() => setOpen(u._id)} className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left hover:bg-wine-tint">
                    <Face user={u} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{u.name || "No name"}</span>
                      <span className="block truncate text-sm text-ink/60">{u.phone ? `${u.phone} · ${u.email}` : u.email}</span>
                    </span>
                    {u.role === "admin" && <AdminTag />}
                    <MdChevronRight aria-hidden="true" className="shrink-0 text-2xl text-ink/35" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        {list.length > limit && <button type="button" className="btn-line mt-3 w-full" onClick={() => setLimit(limit + 30)}>Show more ({list.length - limit} left)</button>}
      </div>
      {shown && <Person user={shown} refetch={refetch} onClose={() => setOpen(null)} />}
    </>
  );
}

// Role changes live behind the person, not on every row, so nobody is promoted by a stray tap.
function Person({ user, refetch, onClose }) {
  const axiosPublic = useAxiosPublic();
  const { user: me } = useAuth();
  const [busy, setBusy] = useState(false);
  const admin = user.role === "admin";
  const self = user.email?.toLowerCase() === me?.email?.toLowerCase();

  const changeRole = async () => {
    const title = admin ? "Remove admin access?" : "Make this person an admin?";
    if (!(await ask({ title, text: user.email, ok: "Yes, change" }))) return;
    setBusy(true);
    try {
      await axiosPublic.patch(`/updateUserRole/${user.email}`, { status: admin ? "user" : "admin" });
      await refetch();
      toast.success("Role updated");
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={user.name || "No name"} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Face user={user} className="h-16 w-16 text-6xl" />
          <p className="min-w-0 flex-1 break-words text-sm">{user.email}{user.phone && <span className="block">{user.phone}</span>}{user.location && <span className="block text-ink/60">{user.location}</span>}</p>
          {admin && <AdminTag />}
        </div>
        <Contact name={user.name} phone={user.phone} email={user.email} />
        <Link to={`/dashboard/Admin/orders?q=${encodeURIComponent(user.email)}`} className="btn-line w-full"><MdListAlt aria-hidden="true" className="text-xl" /> Their orders</Link>
        {self ? <p className="text-center text-sm text-ink/60">This is you. Another admin can change your access.</p>
          : <button type="button" onClick={changeRole} disabled={busy} className={`w-full ${admin ? "btn border border-red-200 text-red-600" : "btn-wine"}`}>{admin ? "Remove admin" : "Make admin"}</button>}
      </div>
    </Dialog>
  );
}
