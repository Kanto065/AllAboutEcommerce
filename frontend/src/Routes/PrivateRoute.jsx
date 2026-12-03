/* eslint-disable react/prop-types */
import { Navigate, useLocation } from "react-router-dom";
import useAuth from "../Hooks/useAuth";
import useDatabaseUser from "../Hooks/useDatabaseUser";
import { Spinner } from "../Components/ui";

export default function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  const [me] = useDatabaseUser();
  const { pathname } = useLocation();

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" state={{ from: pathname }} replace />;
  if (pathname.toLowerCase().startsWith("/dashboard/admin")) {
    if (!me?.email) return <Spinner />;
    if (me.role !== "admin") return <Navigate to="/dashboard" replace />;
  }
  return children;
}
