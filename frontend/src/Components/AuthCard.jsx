import { Helmet } from "react-helmet-async";

export default function AuthCard({ title, sub, children }) {
  return (
    <main className="wrap flex min-h-[70svh] items-start justify-center py-8">
      <Helmet><title>{`All About Craft BD | ${title}`}</title></Helmet>
      <div className="card w-full max-w-md space-y-4 p-6 md:p-8">
        <div className="text-center">
          <img src="/icons/mark.png" alt="" className="mx-auto h-16 w-16" />
          <h1 className="section-title">{title}</h1>
          {sub && <p className="text-ink/60">{sub}</p>}
        </div>
        {children}
      </div>
    </main>
  );
}

export function Social({ onGoogle, onFacebook }) {
  return (
    <>
      <div className="grid gap-2">
        <button type="button" onClick={onGoogle} className="btn-line w-full"><img className="h-5" src="/images/logo&icons/google.png" alt="" /> Continue with Google</button>
        <button type="button" onClick={onFacebook} className="btn-line w-full"><img className="h-5" src="/images/logo&icons/facebook.png" alt="" /> Continue with Facebook</button>
      </div>
      <div className="flex items-center gap-3 text-sm text-ink/45"><hr className="flex-1" />or with email<hr className="flex-1" /></div>
    </>
  );
}
