import { thumb } from "../../img";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import DOMPurify from "dompurify";
import { IoShareSocialOutline } from "react-icons/io5";
import { MdLocalShipping, MdPayments, MdOutlineChat, MdOutlineShoppingBag, MdZoomIn } from "react-icons/md";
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
import Dialog from "../../Components/Dialog";
import { groupTitle, inStockFirst, optionLabel } from "../../groups";

const isVideo = (url) => /\.(mp4|webm|ogg|mov)$/i.test(url || "");
const Media = ({ src, className, alt = "", width = 400, ...rest }) =>
  isVideo(src) ? <video src={src} className={className} muted loop autoPlay playsInline {...rest} /> : <img src={thumb(src, width)} alt={alt} className={className} {...rest} />;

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
  const [zoom, setZoom] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setProduct(undefined);
    setPicked({});
    setPhoto(0);
    setFilter("");
    setZoom(null);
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

  const title = many ? groupTitle(variants) : current.name;
  const label = (v) => optionLabel(v.name, title);
  const addOne = (v) => {
    choose(v);
    setPicked((p) => ({ ...p, [v._id]: Math.max(0, Math.min(Number(v.quantity) || 0, (p[v._id] || 0) + 1)) }));
  };

  // What "Add to cart" and "Buy now" act on: the tapped options, or the quantity of a product without options.
  const chosen = variants.filter((v) => picked[v._id] > 0);
  const soldOut = many ? variants.every((v) => v.quantity < 1) : stock < 1;
  const lines = (many ? chosen : stock > 0 ? [current] : []).map((v) => ({
    productId: v._id, name: v.name, price: v.price, discount: v.discount, image: v.images?.[0],
    quantity: picked[v._id] || 1, code: "CODE1",
  }));
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const total = lines.reduce((s, l) => s + finalPrice(l) * l.quantity, 0);

  const addToCart = async () => {
    if (!user) return navigate("/login", { state: { from: pathname } });
    setBusy(true);
    try {
      for (const l of lines) {
        await axiosPublic.post(`/cart`, { email: user.email, productId: l.productId, quantity: l.quantity, code: l.code });
        setPicked((p) => ({ ...p, [l.productId]: 0 })); // so a retry after a failure cannot add it twice
      }
      addedToCart(count > 1 ? `${count} items added` : "Added to your cart");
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
  const shown = inStockFirst(variants.filter((v) => v.name?.toLowerCase().includes(filter.toLowerCase())));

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
            <Media src={photos[photo]} width={900} alt={current.name} className="h-full w-full object-contain" />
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
                <div>
                  <h2 className="text-lg font-bold">{title}: {variants.length} options</h2>
                  <p className="text-sm text-ink/60">Tap a photo to add one. Tap again for more.</p>
                </div>
                {variants.length > 8 && <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find an option" aria-label="Find an option" className="field w-44 rounded-full" />}
              </div>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {shown.map((v) => (
                  <li key={v._id} className={`relative min-w-0 rounded-2xl border-2 bg-white ${picked[v._id] > 0 || v._id === current._id ? "border-wine" : "border-transparent shadow-card"}`}>
                    <button type="button" onClick={() => addOne(v)} aria-label={v.quantity < 1 ? `${label(v)}, sold out` : `Add one ${label(v)}, ${money(finalPrice(v))}`}
                      className={`block w-full p-1 text-left ${v.quantity < 1 ? "opacity-45" : ""}`}>
                      <img src={thumb(v.images?.[0])} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                      <span className="mt-1 line-clamp-2 break-words text-sm font-semibold leading-tight">{label(v)}</span>
                      <span className="block text-sm text-wine">{v.quantity < 1 ? "Sold out" : money(finalPrice(v))}</span>
                    </button>
                    <button type="button" onClick={() => { choose(v); setZoom(v); }} aria-label={`See ${label(v)} larger`}
                      className="absolute left-1 top-1 grid h-11 w-11 place-items-center rounded-full bg-white/85 text-lg shadow-card"><MdZoomIn /></button>
                    {picked[v._id] > 0 && <span className="pointer-events-none absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-wine px-1 text-sm font-bold text-white">{picked[v._id]}</span>}
                  </li>
                ))}
              </ul>
              {!shown.length && <p className="py-4 text-center text-ink/60">No option matches.</p>}
            </div>
          )}

          {!many && stock > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold">Quantity</span>
              <Stepper value={qty || 1} min={1} max={stock} onChange={setQty} />
            </div>
          )}

          {chosen.length > 0 && many && (
            <ul className="card divide-y divide-ink/10 px-4">
              {chosen.map((v) => (
                <li key={v._id} className="flex items-center justify-between gap-3 py-2">
                  <button type="button" onClick={() => choose(v)} className="min-h-11 min-w-0 flex-1 truncate text-left font-medium hover:text-wine">{label(v)}</button>
                  <Stepper value={picked[v._id]} min={0} max={Number(v.quantity) || 0} onChange={(n) => setPicked((p) => ({ ...p, [v._id]: n }))} label={`Quantity of ${label(v)}`} />
                </li>
              ))}
            </ul>
          )}

          {zoom && (
            <Dialog title={label(zoom)} onClose={() => setZoom(null)}>
              <img src={thumb(zoom.images?.[0], 900)} alt={zoom.name} className="max-h-[60dvh] w-full rounded-xl object-contain" />
              <button type="button" disabled={zoom.quantity < 1} onClick={() => { addOne(zoom); setZoom(null); }} className="btn-wine mt-4 w-full disabled:opacity-50">
                {zoom.quantity < 1 ? "Sold out" : `Add one · ${money(finalPrice(zoom))}`}
              </button>
            </Dialog>
          )}

          <div className="buy-bar fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[190] flex gap-2 border-t border-ink/10 bg-white p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
            <button type="button" onClick={addToCart} disabled={busy || !lines.length} className="btn-wine flex-[2] text-base disabled:opacity-50">
              <MdOutlineShoppingBag className="text-xl" />
              {lines.length ? `Add ${count > 1 ? `${count} ` : ""}to cart · ${money(total)}` : soldOut ? "Sold out" : "Tap a photo to choose"}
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
