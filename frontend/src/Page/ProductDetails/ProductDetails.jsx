import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import DOMPurify from "dompurify";
import { IoShareSocialOutline } from "react-icons/io5";
import { MdLocalShipping, MdPayments, MdOutlineChat, MdOutlineShoppingBag } from "react-icons/md";
import toast from "react-hot-toast";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import useCart from "../../Hooks/useCart";
import useMainCategories from "../../Hooks/useMainCategories";
import Wish from "../../Components/Icons/Wish";
import SingleOrder from "../../Components/PopUp/SingleOrder";
import { addedToCart, failed } from "../../Components/notify";
import { Spinner, Stepper, Empty, finalPrice, money } from "../../Components/ui";
import Reviews from "./Reviews";

const isVideo = (url) => /\.(mp4|webm|ogg|mov)$/i.test(url || "");
const Media = ({ src, className, alt = "", ...rest }) =>
  isVideo(src) ? <video src={src} className={className} muted loop autoPlay playsInline {...rest} /> : <img src={src} alt={alt} className={className} {...rest} />;

export default function ProductDetails() {
  const axiosPublic = useAxiosPublic();
  const { name } = useParams();
  const { user } = useAuth();
  const [, refetchCart] = useCart();
  const [mainCategories] = useMainCategories();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [product, setProduct] = useState(undefined);
  const [variants, setVariants] = useState([]);
  const [current, setCurrent] = useState(null);
  const [photo, setPhoto] = useState(0);
  const [picked, setPicked] = useState({}); // variant id -> quantity
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setProduct(undefined);
    setPicked({});
    setPhoto(0);
    setFilter("");
    (async () => {
      const { data } = await axiosPublic.get(`/products/${encodeURIComponent(name)}`);
      let list = data ? [data] : [];
      if (data?.productGroupId) {
        const res = await axiosPublic.get(`/products/${data._id}/with-variants`);
        if (res.data?.variants?.length) list = res.data.variants;
      }
      if (!live) return;
      setVariants(list);
      setCurrent(list.find((v) => v._id === data?._id) || list[0] || null);
      setProduct(data || null);
    })().catch(() => live && setProduct(null));
    return () => { live = false; };
  }, [name, axiosPublic]);

  if (product === undefined) return <Spinner />;
  if (!product || !current) return <div className="wrap py-10"><Empty icon={<MdOutlineShoppingBag />} title="We could not find this product" /></div>;

  const many = variants.length > 1;
  const photos = [...new Set([...(current.images || []), ...(product.groupImages || [])])];
  const stock = Number(current.quantity) || 0;
  const qty = picked[current._id] || 0;
  const setQty = (n) => setPicked((p) => ({ ...p, [current._id]: Math.max(0, Math.min(stock, n)) }));
  const choose = (v) => { setCurrent(v); setPhoto(0); };

  // What "Add to cart" and "Buy now" act on: everything with a quantity, else one of what is on screen.
  const chosen = variants.filter((v) => picked[v._id] > 0);
  const lines = (chosen.length ? chosen : stock > 0 ? [current] : []).map((v) => ({
    productId: v._id, name: v.name, price: v.price, discount: v.discount, image: v.images?.[0],
    quantity: picked[v._id] || 1, code: "CODE1",
  }));
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const total = lines.reduce((s, l) => s + finalPrice(l) * l.quantity, 0);

  const addToCart = async () => {
    if (!user) return navigate("/login", { state: { from: pathname } });
    setBusy(true);
    try {
      for (const l of lines) await axiosPublic.post(`/cart`, { email: user.email, productId: l.productId, quantity: l.quantity, code: l.code });
      addedToCart(count > 1 ? `${count} items added` : "Added to your cart");
      setPicked({});
    } catch (err) {
      failed(err, "Could not add to cart.");
    } finally {
      refetchCart();
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: current.name, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); toast.success("Link copied"); }
    } catch { /* share sheet closed */ }
  };

  const category = mainCategories?.find((c) => c.name === current.mainCategory);
  const details = DOMPurify.sanitize(current.details || product.details || "");
  const shown = variants.filter((v) => v.name?.toLowerCase().includes(filter.toLowerCase()));

  return (
    <main className="wrap space-y-10 py-4 pb-10 lg:pb-12">
      <Helmet><title>{`${current.name} | All About Craft BD`}</title></Helmet>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-ink/60">
        <Link to="/products" className="hover:text-wine touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">All products</Link>
        {category && <><span className="self-center">/</span><Link to={`/products?maincategory=${category._id}`} className="hover:text-wine touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">{category.name}</Link></>}
      </nav>

      <div className="!mt-3 grid items-start gap-6 lg:grid-cols-2 lg:gap-10">
        <section className="min-w-0 lg:sticky lg:top-36" aria-label="Photos">
          <div className="card aspect-square overflow-hidden">
            <Media src={photos[photo]} alt={current.name} className="h-full w-full object-contain" />
          </div>
          {photos.length > 1 && (
            <div className="no-bar mt-3 flex gap-2 overflow-x-auto">
              {photos.map((src, i) => (
                <button type="button" key={src} onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`} className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-white ${i === photo ? "border-wine" : "border-transparent"}`}>
                  <Media src={src} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-2xl font-extrabold leading-tight md:text-4xl">{current.name}</h1>
            <div className="flex shrink-0 gap-2">
              <Wish id={current._id} />
              <button type="button" onClick={share} aria-label="Share" className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl shadow-card"><IoShareSocialOutline /></button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-display text-4xl font-extrabold text-wine">{money(finalPrice(current))}</p>
            {current.discount > 0 && <><del className="text-lg text-ink/45">{money(current.price)}</del><span className="rounded-full bg-wine px-3 py-0.5 text-sm font-bold text-white">{current.discount}% off</span></>}
            <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${stock < 1 ? "bg-red-100 text-red-700" : stock < 5 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
              {stock < 1 ? "Sold out" : stock < 5 ? `Only ${stock} left` : "In stock"}
            </span>
          </div>
          {current.description && <p className="text-ink/75">{current.description}</p>}

          {many && (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Choose from {variants.length} options</h2>
                {variants.length > 8 && <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find an option" aria-label="Find an option" className="field w-44 rounded-full" />}
              </div>
              <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto p-0.5 sm:grid-cols-4">
                {shown.map((v) => (
                  <button type="button" key={v._id} onClick={() => choose(v)} aria-pressed={v._id === current._id}
                    className={`relative rounded-2xl border-2 bg-white p-1 text-left ${v._id === current._id ? "border-wine" : "border-transparent shadow-card"} ${v.quantity < 1 ? "opacity-45" : ""}`}>
                    <img src={v.images?.[0]} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                    <span className="mt-1 block truncate text-sm font-semibold">{v.name}</span>
                    <span className="block text-sm text-wine">{v.quantity < 1 ? "Sold out" : money(finalPrice(v))}</span>
                    {picked[v._id] > 0 && <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-wine px-1 text-sm font-bold text-white">{picked[v._id]}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {stock > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold">{many ? `Quantity of ${current.name}` : "Quantity"}</span>
              <Stepper value={qty || (chosen.length ? 0 : 1)} min={chosen.length ? 0 : 1} max={stock} onChange={setQty} />
            </div>
          )}

          {chosen.length > 0 && many && (
            <ul className="card divide-y divide-ink/10 px-4">
              {chosen.map((v) => (
                <li key={v._id} className="flex items-center justify-between gap-3 py-2">
                  <button type="button" onClick={() => choose(v)} className="flex-1 truncate text-left font-medium hover:text-wine">{v.name} × {picked[v._id]}</button>
                  <button type="button" onClick={() => setPicked((p) => ({ ...p, [v._id]: 0 }))} className="min-h-11 text-sm text-ink/60 underline">Remove</button>
                </li>
              ))}
            </ul>
          )}

          <div className="buy-bar fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[190] flex gap-2 border-t border-ink/10 bg-white p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
            <button type="button" onClick={addToCart} disabled={busy || !lines.length} className="btn-wine flex-[2] text-base disabled:opacity-50">
              <MdOutlineShoppingBag className="text-xl" />
              {lines.length ? `Add to cart · ${money(total)}` : "Sold out"}
            </button>
            {lines.length > 0 && <SingleOrder items={lines} className="flex-1" />}
          </div>

          <ul className="card grid gap-3 p-4 text-sm sm:grid-cols-3">
            <li className="flex gap-2"><MdLocalShipping className="shrink-0 text-xl text-wine" /> Delivery ৳80 in Dhaka, ৳150 outside</li>
            <li className="flex gap-2"><MdPayments className="shrink-0 text-xl text-wine" /> Cash on delivery</li>
            <li><a href="https://m.me/AllaboutcraftBD" target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:text-wine touch:min-h-11"><MdOutlineChat className="shrink-0 text-xl text-wine" /> Ask us on Messenger</a></li>
          </ul>
        </section>
      </div>

      {details && (
        <section>
          <h2 className="section-title mb-3">Details</h2>
          <div className="card rich overflow-x-auto p-5" dangerouslySetInnerHTML={{ __html: details }} />
        </section>
      )}
      <Reviews productId={product._id} />
    </main>
  );
}
