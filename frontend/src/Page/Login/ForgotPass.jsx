import { useState } from "react";
import { Link } from "react-router-dom";
import { MdMarkEmailRead } from "react-icons/md";
import useAuth from "../../Hooks/useAuth";
import AuthCard, { EmailField, Problem, link, useAuthForm } from "../../Components/AuthCard";

export default function ForgotPass() {
  const { forgotPassword } = useAuth();
  const [sentTo, setSentTo] = useState("");
  const { busy, error, onSubmit } = useAuthForm(async ({ email }) => {
    await forgotPassword(email.trim());
    setSentTo(email.trim());
  });

  return (
    <AuthCard title="Reset password" sub="We email you a link to set a new one.">
      {sentTo ? (
        <div role="status" className="space-y-3 rounded-2xl bg-emerald-50 p-5 text-center">
          <MdMarkEmailRead aria-hidden="true" className="mx-auto text-5xl text-emerald-700" />
          <p className="font-display text-xl font-bold">Check your inbox</p>
          <p className="break-words text-sm">The reset link went to <b>{sentTo}</b>. Look in spam too.</p>
          <button type="button" className="btn-line w-full" onClick={() => setSentTo("")}>Use a different email</button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <EmailField enterKeyHint="send" />
          <Problem>{error}</Problem>
          <button type="submit" className="btn-wine min-h-12 w-full text-lg" disabled={busy}>{busy ? "Sending..." : "Send reset link"}</button>
        </form>
      )}
      <p className="text-center"><Link to="/login" className={link}>Back to sign in</Link></p>
    </AuthCard>
  );
}
