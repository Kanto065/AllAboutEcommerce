import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { IoPersonCircle } from "react-icons/io5";
import useDatabaseUser from "../../Hooks/useDatabaseUser";
import InstallApp from "../../Components/Common/InstallApp";
import { PageHead } from "../../Components/ui";

export default function Profile() {
  const [me] = useDatabaseUser();
  const rows = [["Mobile", me?.phone], ["Email", me?.email], ["Delivery address", me?.location]];
  return (
    <>
      <Helmet><title>All About Craft BD | Profile</title></Helmet>
      <PageHead title="Profile">
        <Link to="/dashboard/editprofile" className="btn-wine">Edit profile</Link>
      </PageHead>
      <section className="card p-5">
        <div className="flex items-center gap-4">
          {me?.image ? <img src={me.image} alt="" className="h-20 w-20 rounded-full object-cover" /> : <IoPersonCircle className="text-8xl text-ink/25" />}
          <div className="min-w-0">
            <p className="font-display text-2xl font-bold">{me?.name}</p>
            <p className="truncate text-ink/60">{me?.email}</p>
          </div>
        </div>
        <dl className="mt-5 divide-y divide-ink/10">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr]">
              <dt className="text-ink/60">{label}</dt>
              <dd className="break-words font-semibold">{value || <Link to="/dashboard/editprofile" className="text-wine underline touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">Add it</Link>}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="mt-4 sm:max-w-xs"><InstallApp /></div>
    </>
  );
}
