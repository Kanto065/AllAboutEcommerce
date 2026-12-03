// Pieces of the sign-in, sign-up and password screens.
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import useAuth from "../Hooks/useAuth";
import useAxiosPublic from "../Hooks/useAxiosPublic";

export default function AuthCard({ title, sub, children }) {
  return (
    <main className="auth mx-auto min-h-[70svh] w-full max-w-md px-5 py-6 md:py-12">
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <div className="space-y-5 md:rounded-3xl md:bg-surface md:p-8 md:shadow-card">
        <header className="flex items-center gap-3">
          <img src="/icons/mark.png" alt="" className="h-14 w-14 shrink-0" />
          <div>
            <h1 className="font-display text-3xl font-bold leading-tight">{title}</h1>
            {sub && <p className="text-ink/60">{sub}</p>}
          </div>
        </header>
        {children}
      </div>
    </main>
  );
}

const REASONS = {
  "auth/invalid-credential": "The email or password is not right.",
  "auth/wrong-password": "The email or password is not right.",
  "auth/user-not-found": "No account uses this email.",
  "auth/invalid-email": "That email address is not complete.",
  "auth/email-already-in-use": "This email already has an account. Sign in instead.",
  "auth/weak-password": "Use at least 6 characters.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
};
/** What went wrong, in plain words; "" when the person simply closed the Google or Facebook window. */
export const reason = (error) => (/popup-closed|cancelled-popup/.test(error?.code) ? "" : REASONS[error?.code] || error?.message || "Something went wrong. Please try again.");

/** Where to go once signed in: back to where they were headed, else a manager to the dashboard and a shopper to the shop. */
export function useArrive() {
  const axiosPublic = useAxiosPublic();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  return async (email) => {
    toast.success("You are signed in");
    if (from) return navigate(from);
    const me = await axiosPublic.get(`/Users/${email}`).catch(() => null);
    navigate(me?.data?.role === "admin" ? "/dashboard/Admin" : "/");
  };
}

/** Google and Facebook: the same on sign-in and sign-up. */
export function Social() {
  const { googleLogin, facebookLogin } = useAuth();
  const axiosPublic = useAxiosPublic();
  const arrive = useArrive();
  const go = async (provider) => {
    try {
      const { user } = await provider();
      const { email, photoURL: image, displayName: name } = user || {};
      await axiosPublic.post("/users", { email, image, name, role: "user", carts: [], wishlist: [] });
      await arrive(email);
    } catch (error) {
      if (reason(error)) toast.error(reason(error));
    }
  };
  return (
    <>
      <div className="flex items-center gap-3 text-sm text-ink/45"><hr className="flex-1" />or continue with<hr className="flex-1" /></div>
      <div className="grid grid-cols-2 gap-2">
        {[["Google", "google", googleLogin], ["Facebook", "facebook", facebookLogin]].map(([label, file, provider]) => (
          <button key={label} type="button" onClick={() => go(provider)} aria-label={`Continue with ${label}`} className="btn-line min-h-12 px-3">
            <img className="h-5" src={`/images/logo&icons/${file}.png`} alt="" /> {label}
          </button>
        ))}
      </div>
    </>
  );
}

export function EmailField(props) {
  return (
    <label className="block"><span className="label">Email</span>
      <input name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck="false" className="field min-h-12" required {...props} />
    </label>
  );
}

export function PasswordField({ hint, ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label className="label" htmlFor="password">Password</label>
      <div className="relative">
        <input id="password" name="password" type={shown ? "text" : "password"} autoCapitalize="none" className="field min-h-12 pr-20" required {...props} />
        <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 min-w-16 rounded-r-xl text-sm font-bold text-wine">{shown ? "Hide" : "Show"}</button>
      </div>
      {hint && <p className="mt-1 text-sm text-ink/60">{hint}</p>}
    </div>
  );
}

/** A form's own error line and busy state: submit(fields) may throw; the message shows above the button. */
export function useAuthForm(submit) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await submit(Object.fromEntries(new FormData(e.target)));
    } catch (err) {
      setError(reason(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, onSubmit };
}

export const link = "font-semibold text-wine underline touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center";
export const Problem = ({ children }) => children ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{children}</p> : null;
