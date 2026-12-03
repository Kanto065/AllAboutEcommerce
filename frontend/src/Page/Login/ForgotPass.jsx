import { useState } from "react";
import { Link } from "react-router-dom";
import useAuth from "../../Hooks/useAuth";
import AuthCard from "../../Components/AuthCard";

export default function ForgotPass() {
  const { forgotPassword } = useAuth();
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await forgotPassword(new FormData(e.target).get("email"));
      setMessage({ ok: true, text: "Check your inbox (and spam) for the reset link." });
    } catch (error) {
      setMessage({ ok: false, text: error.code === "auth/user-not-found" ? "No account uses this email." : error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Reset password" sub="We will email you a reset link.">
      <form onSubmit={submit} className="space-y-4">
        <label className="block"><span className="label">Email</span><input name="email" type="email" autoComplete="email" className="field" required /></label>
        <button className="btn-wine w-full disabled:opacity-50" disabled={busy}>{busy ? "Sending..." : "Send reset link"}</button>
        {message && <p role="alert" className={`text-center font-medium ${message.ok ? "text-emerald-700" : "text-red-600"}`}>{message.text}</p>}
      </form>
      <p className="text-center"><Link to="/login" className="font-semibold text-wine underline touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">Back to sign in</Link></p>
    </AuthCard>
  );
}
