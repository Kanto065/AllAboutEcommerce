import { useLocation } from "react-router-dom";
import useDatabaseUser from "./useDatabaseUser";

export const A = "/dashboard/Admin";

/** Whether the signed-in person is a manager, and whether this page belongs to the manager's side of the site.
 *  The rest of the site is the normal shop, for managers too ("View shop"). */
export default function useManager() {
  const [me] = useDatabaseUser();
  const { pathname } = useLocation();
  const admin = me?.role === "admin";
  // the admin pages are the manager's even before the role has loaded (anyone else is sent away from them)
  const manager = /^\/dashboard\/admin(\/|$)/i.test(pathname) || (admin && /^\/dashboard(\/editprofile)?\/?$/.test(pathname));
  return { admin, manager };
}
