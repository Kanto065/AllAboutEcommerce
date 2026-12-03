import { Link, Navigate, useOutletContext } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { IoPersonCircle } from "react-icons/io5";
import { MdChevronRight, MdLogout } from "react-icons/md";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import Appearance from "../../Components/Appearance";
import InstallApp from "../../Components/Common/InstallApp";
import { PageHead } from "../../Components/ui";

const row = "flex min-h-14 w-full items-center gap-3 px-4 text-left font-semibold";

export default function Profile() {
  const [me] = useDatabaseUser();
  const { hub, signOut } = useOutletContext();
  if (me?.role === "admin") return <Navigate to="/dashboard/Admin" replace />; // a manager starts at the dashboard
  const rows = [["Mobile", me?.phone], ["Email", me?.email], ["Delivery address", me?.location]];
  return (
    <>
      <Helmet><title>All About Craft BD | Profile</title></Helmet>
      <PageHead title="Profile">
        <Link to="/dashboard/editprofile" className="btn-wine max-lg:hidden">Edit profile</Link>
      </PageHead>
      <section className="card p-4 lg:p-5">
        <div className="flex items-center gap-3 lg:gap-4">
          {me?.image ? <img src={me.image} alt="" className="h-14 w-14 rounded-full object-cover lg:h-20 lg:w-20" /> : <IoPersonCircle className="shrink-0 text-6xl text-ink/25 lg:text-8xl" />}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-bold lg:text-2xl">{me?.name}</p>
            <p className="truncate text-sm text-ink/60 lg:text-base">{me?.email}</p>
            <p className="truncate text-sm text-ink/60 lg:hidden">{me?.phone && me?.location ? `${me.phone} · ${me.location}` : "Add your mobile number and address"}</p>
          </div>
          <Link to="/dashboard/editprofile" className="btn-line shrink-0 px-4 text-sm lg:hidden">Edit</Link>
        </div>
        <dl className="mt-5 divide-y divide-ink/10 max-lg:hidden">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]">
              <dt className="text-ink/60">{label}</dt>
              <dd className="break-words font-semibold">{value || <Link to="/dashboard/editprofile" className="text-wine underline">Add it</Link>}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Appearance className="mt-4" />

      <nav aria-label="Account menu" className="mt-4 space-y-4 lg:hidden">
        {hub.map(([title, items]) => (
          <section key={title}>
            <h2 className="mb-1.5 px-1 text-sm font-bold text-ink/55">{title}</h2>
            <ul className="card divide-y divide-ink/10 overflow-hidden">
              {items.map(([to, label, Icon, count]) => (
                <li key={to}>
                  <Link to={to} className={`${row} active:bg-wine-tint`}>
                    <Icon aria-hidden="true" className="shrink-0 text-2xl text-wine" />
                    <span className="min-w-0 flex-1">{label}</span>
                    {count > 0 && <span className="rounded-full bg-ink/10 px-2.5 text-sm">{count}</span>}
                    <MdChevronRight aria-hidden="true" className="shrink-0 text-2xl text-ink/40" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <InstallApp className="card overflow-hidden" buttonClass={`${row} active:bg-wine-tint`} />
        <button type="button" onClick={signOut} className={`card ${row} text-red-600 active:bg-red-50`}><MdLogout aria-hidden="true" className="text-2xl" /> Sign out</button>
      </nav>
      <div className="mt-4 max-w-xs max-lg:hidden"><InstallApp /></div>
    </>
  );
}
