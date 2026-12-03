import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import AuthCard, { EmailField, PasswordField, Problem, Social, link, useArrive, useAuthForm } from "../../Components/AuthCard";

export default function Login() {
  const { userLogin, setUserLocation } = useAuth();
  const axiosPublic = useAxiosPublic();
  const arrive = useArrive();
  const { state } = useLocation();
  useEffect(() => { if (state) setUserLocation(state); }, [state, setUserLocation]);

  const { busy, error, onSubmit } = useAuthForm(async (f) => {
    const email = f.email.trim().toLowerCase();
    await userLogin(email, f.password);
    await axiosPublic.post("/users", { email, role: "user", carts: [], wishlist: [] }); // makes the record if it is missing
    await arrive(email);
  });

  return (
    <AuthCard title="Sign in" sub="See your cart, orders and wishlist.">
      <form onSubmit={onSubmit} className="space-y-4">
        <EmailField enterKeyHint="next" />
        <PasswordField autoComplete="current-password" enterKeyHint="go" />
        <p className="-mt-2 text-right text-sm"><Link to="/forget" className={link}>Forgot password?</Link></p>
        <Problem>{error}</Problem>
        <button type="submit" className="btn-wine min-h-12 w-full text-lg" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
      </form>
      <Social />
      <p className="text-center">New here? <Link to="/signup" state={state} className={link}>Create an account</Link></p>
    </AuthCard>
  );
}
