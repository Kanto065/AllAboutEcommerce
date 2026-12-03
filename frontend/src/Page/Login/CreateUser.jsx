import { Link, useLocation } from "react-router-dom";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import AuthCard, { EmailField, PasswordField, Problem, Social, link, useArrive, useAuthForm } from "../../Components/AuthCard";

export default function CreateUser() {
  const { createUser, updateUser } = useAuth();
  const axiosPublic = useAxiosPublic();
  const arrive = useArrive();
  const { state } = useLocation();

  const { busy, error, onSubmit } = useAuthForm(async (f) => {
    if (f.password.length < 6) throw { code: "auth/weak-password" };
    const email = f.email.trim().toLowerCase();
    await createUser(email, f.password);
    await updateUser(f.name);
    await axiosPublic.post("/users", { email, name: f.name, role: "user", carts: [], wishlist: [] });
    await arrive(email);
  });

  return (
    <AuthCard title="Create account" sub="Three fields and you are in.">
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block"><span className="label">Name</span>
          <input name="name" autoComplete="name" autoCapitalize="words" enterKeyHint="next" className="field min-h-12" required />
        </label>
        <EmailField enterKeyHint="next" />
        <PasswordField autoComplete="new-password" enterKeyHint="go" hint="At least 6 characters." />
        <Problem>{error}</Problem>
        <button type="submit" className="btn-wine min-h-12 w-full text-lg" disabled={busy}>{busy ? "Creating..." : "Create account"}</button>
      </form>
      <Social />
      <p className="text-center">Already have an account? <Link to="/login" state={state} className={link}>Sign in</Link></p>
    </AuthCard>
  );
}
