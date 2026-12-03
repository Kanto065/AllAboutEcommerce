import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import Swal from "sweetalert2";
import toast from "react-hot-toast";
import { IoPersonCircle, IoSearch } from "react-icons/io5";
import useAxiosPublic from "../../../Hooks/useAxiosPublic";
import useAuth from "../../../Hooks/useAuth";
import { failed } from "../../../Components/notify";
import { Chip, PageHead } from "../../../Components/ui";

export default function AllUsers() {
  const axiosPublic = useAxiosPublic();
  const { user: me } = useAuth();
  const [q, setQ] = useState("");
  const [adminsOnly, setAdminsOnly] = useState(false);
  const [limit, setLimit] = useState(30);
  const { data: users = [], refetch } = useQuery({ queryKey: ["users"], queryFn: async () => (await axiosPublic.get("/users")).data });

  const term = q.trim().toLowerCase();
  const list = users.filter((u) => (!adminsOnly || u.role === "admin") && (!term || [u.name, u.email, u.phone].some((v) => String(v || "").toLowerCase().includes(term))));

  const changeRole = async (u) => {
    const status = u.role === "admin" ? "user" : "admin";
    const { isConfirmed } = await Swal.fire({
      title: status === "admin" ? "Make this person an admin?" : "Remove admin access?",
      text: u.email, icon: "warning", showCancelButton: true, confirmButtonText: "Yes, change", confirmButtonColor: "#7d2249",
    });
    if (!isConfirmed) return;
    try {
      await axiosPublic.patch(`/updateUserRole/${u.email}`, { status });
      await refetch();
      toast.success("Role updated");
    } catch (err) {
      failed(err);
    }
  };

  return (
    <>
      <Helmet><title>All About Craft BD | Users</title></Helmet>
      <PageHead title="Users" sub={`${users.length} accounts`} />
      <div className="mb-4 flex gap-2">
        <label className="relative block flex-1">
          <IoSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/45" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by name, email or phone" aria-label="Find users" className="field rounded-full pl-11" />
        </label>
        <Chip active={adminsOnly} onClick={() => setAdminsOnly(!adminsOnly)}>Admins</Chip>
      </div>
      <ul className="card divide-y divide-ink/10">
        {list.slice(0, limit).map((u) => (
          <li key={u._id} className="flex flex-wrap items-center gap-3 p-3">
            {u.image ? <img src={u.image} alt="" loading="lazy" className="h-11 w-11 rounded-full object-cover" /> : <IoPersonCircle className="text-[44px] text-ink/30" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{u.name || "No name"}</p>
              <p className="truncate text-sm text-ink/60">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
            </div>
            {u.role === "admin" && <span className="rounded-full bg-wine-tint px-3 py-1 text-xs font-bold text-wine">Admin</span>}
            {u.email?.toLowerCase() !== me?.email?.toLowerCase() && (
              <button type="button" onClick={() => changeRole(u)} className="btn-line text-sm">{u.role === "admin" ? "Remove admin" : "Make admin"}</button>
            )}
          </li>
        ))}
      </ul>
      {list.length > limit && <button type="button" className="btn-line mt-4 w-full" onClick={() => setLimit(limit + 30)}>Show more ({list.length - limit} left)</button>}
    </>
  );
}
