import { FaFacebook, FaFacebookMessenger, FaPhoneAlt } from "react-icons/fa";

export default function Trust() {
  return (
    <section className="wrap">
      <div className="grid gap-6 rounded-3xl bg-wine p-6 text-white md:grid-cols-[1.4fr_1fr] md:items-center md:p-12">
        <div>
          <h2 className="section-title">56K makers follow us on Facebook</h2>
          <p className="mt-2 text-white/80">100% recommend across 31 reviews. Ask us about resin, molds, pigments and dry flowers.</p>
        </div>
        <div className="grid gap-3">
          <a className="btn bg-white text-wine hover:bg-coral-tint" href="https://m.me/AllaboutcraftBD" target="_blank" rel="noreferrer"><FaFacebookMessenger /> Message on Messenger</a>
          <a className="btn border border-white/40 hover:bg-white/10" href="https://www.facebook.com/AllaboutcraftBD" target="_blank" rel="noreferrer"><FaFacebook /> Visit our page</a>
          <a className="btn border border-white/40 hover:bg-white/10" href="tel:+8801332043604"><FaPhoneAlt /> +880 1332-043604</a>
          <a className="btn border border-white/40 hover:bg-white/10" href="tel:+8801771503121"><FaPhoneAlt /> +880 1771-503121</a>
        </div>
      </div>
    </section>
  );
}
