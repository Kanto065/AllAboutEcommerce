import { thumb } from "../../img";
import { useEffect, useRef, useState } from "react";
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
import { AddStepper, Chip, Spinner, Stepper, Empty, finalPrice, money } from "../../Components/ui";
import Reviews from "./Reviews";
import Gallery, { Viewer } from "./Gallery";
import { groupTitle, inStockFirst, optionLabel, sizeOf, withoutSize } from "../../groups";

// every option's photos, then the photos the whole product shares
function slidesFor(options, product) {
  const own = options.flatMap((option) => (option.images || []).map((src) => ({ key: `${option._id}${src}`, src, option })));
  const shared = (product?.groupImages || []).filter((src) => !own.some((s) => s.src === src)).map((src) => ({ key: src, src }));
  return [...own, ...shared];
}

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
  const [at, setAt] = useState(0); // the photo the gallery shows
  const [picked, setPicked] = useState({}); // variant id -> quantity
  const [filter, setFilter] = useState("");
  const [size, setSize] = useState(null); // chosen size or group; null follows the opened option
  const [full, setFull] = useState(false); // full-screen viewer
  const [away, setAway] = useState(false); // gallery scrolled out of sight
  const watched = useRef(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setProduct(undefined);
    setPicked({});
    setAt(0);
    setFilter("");
    setSize(null);
    setFull(false);
    (async () => {
      const { data } = await axiosPublic.get(`/products/${encodeURIComponent(name)}`);
      let list = data ? [data] : [];
      if (data?.productGroupId) {
        const res = await axiosPublic.get(`/products/${data._id}/with-variants`);
        if (res.data?.variants?.length) list = res.data.variants;
      }
      if (!live) return;
      const opened = list.find((v) => v._id === data?._id) || list[0] || null;
      setVariants(list);
      setCurrent(opened);
      const sized = new Set(list.map(sizeOf)).size > 1;
      const mine = sized ? list.filter((v) => sizeOf(v) === sizeOf(opened)) : list;
      setAt(Math.max(0, slidesFor(list.length > 1 ? inStockFirst(mine) : mine, data).findIndex((s) => s.option?._id === opened?._id)));
      setProduct(data || null);
    })().catch(() => live && setProduct(null));
    return () => { live = false; };
  }, [name, axiosPublic]);

  useEffect(() => {
    const el = watched.current;
    if (!el) return;
    const watcher = new IntersectionObserver(([e]) => setAway(!e.isIntersecting), { rootMargin: "-120px 0px 0px 0px" });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [product]);

  if (product === undefined) return <Spinner />;
  if (!product || !current) return <div className="wrap py-10"><Empty icon={<MdOutlineShoppingBag />} title="We could not find this product" /></div>;

  const many = variants.length > 1;
  const stock = Number(current.quantity) || 0;
  const qty = picked[current._id] || 0;
  const setQty = (v, n) => setPicked((p) => ({ ...p, [v._id]: Math.max(0, Math.min(Number(v.quantity) || 0, n)) }));

  const title = many ? groupTitle(variants) : current.name;
  // with two or more sizes (or groups) the buttons filter the photos, so the labels leave the size out
  const sizes = [...new Set(variants.map(sizeOf))];
  const bySize = many && sizes.length > 1;
  const chosenSize = size ?? sizeOf(current);
  const label = (v) => optionLabel(bySize ? withoutSize(v.name, sizeOf(v)) : v.name, title);

  // What "Add to cart" and "Buy now" act on: the chosen options, or the quantity of a product without options.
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
  const inSize = bySize ? variants.filter((v) => sizeOf(v) === chosenSize) : variants;
  const ordered = many ? inStockFirst(inSize) : inSize;
  const shown = ordered.filter((v) => v.name?.toLowerCase().includes(filter.toLowerCase()));
  const slides = slidesFor(ordered, product).map((s) => ({ ...s, alt: s.option ? (many ? label(s.option) : s.option.name) : title }));
  // swiping to a photo shows its name and price and marks its tile; it never adds anything
  const swiped = (i) => { setAt(i); if (slides[i]?.option) setCurrent(slides[i].option); };
  const slideTo = (v) => {
    setCurrent(v);
    if (slides[at]?.option?._id !== v._id) setAt(Math.max(0, slides.findIndex((s) => s.option?._id === v._id)));
  };
  const view = (v) => { slideTo(v); setFull(true); };
  const add = (v, n) => { setQty(v, n); slideTo(v); };
  const switchSize = (s) => {
    const first = inStockFirst(variants.filter((v) => sizeOf(v) === s))[0];
    setSize(s);
    setFilter("");
    setCurrent(first);
    setAt(0);
  };
  const pickedIn = (s) => variants.reduce((sum, v) => sum + (sizeOf(v) === s ? picked[v._id] || 0 : 0), 0);

  return (
    <main className="wrap space-y-10 py-4 pb-10 lg:pb-12">
      <Helmet><title>{`${current.name} | All About Craft BD`}</title></Helmet>
      <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-ink/60">
        <Link to="/products" className="hover:text-wine touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">All products</Link>
        {category && <><span className="self-center">/</span><Link to={`/products?maincategory=${category._id}`} className="hover:text-wine touch:inline-flex touch:min-h-11 touch:min-w-11 touch:items-center">{category.name}</Link></>}
      </nav>

      <div className="!mt-3 grid items-start gap-6 lg:grid-cols-2 lg:gap-10">
        <section ref={watched} className="min-w-0 lg:sticky lg:top-36" aria-label="Photos">
          {slides.length ? <Gallery key={`${product._id}-${chosenSize}`} slides={slides} at={Math.min(at, slides.length - 1)} onAt={swiped} onOpen={() => setFull(true)} />
            : <div className="card grid aspect-square place-items-center text-ink/45">No photo</div>}
        </section>

        <section className="min-w-0 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-2xl font-extrabold leading-tight md:text-4xl">{current.name}</h1>
            <div className="flex shrink-0 gap-2">
              <Wish id={current._id} />
              <button type="button" onClick={share} aria-label="Share" className="grid h-11 w-11 place-items-center rounded-full bg-surface text-xl shadow-card"><IoShareSocialOutline /></button>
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
                  <p className="text-sm text-ink/60">Tap a photo to see it full screen.</p>
                </div>
                {inSize.length > 8 && <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find an option" aria-label="Find an option" className="field w-44 rounded-full" />}
              </div>
              {bySize && (
                <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Size or group">
                  {sizes.map((s) => (
                    <Chip key={s} active={s === chosenSize} onClick={() => switchSize(s)}>
                      {s || "Other"}{pickedIn(s) > 0 && ` (${pickedIn(s)} chosen)`}
                    </Chip>
                  ))}
                </div>
              )}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.75rem,1fr))] gap-2">
                {shown.map((v) => {
                  const left = Number(v.quantity) || 0;
                  return (
                    <li key={v._id} aria-current={v._id === current._id ? "true" : undefined} className={`flex min-w-0 flex-col gap-1 rounded-2xl border-2 bg-surface p-1 ${picked[v._id] > 0 ? "border-wine" : "border-transparent shadow-card"} ${v._id === current._id ? "ring-2 ring-resin" : ""}`}>
                      <button type="button" onClick={() => view(v)} aria-label={`See ${label(v)} full screen`} className={`relative block w-full ${left < 1 ? "opacity-45" : ""}`}>
                        <img src={thumb(v.images?.[0])} alt="" loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
                        <MdZoomIn aria-hidden="true" className="absolute bottom-1 right-1 h-7 w-7 rounded-full bg-surface/85 p-1" />
                      </button>
                      <p className="line-clamp-2 break-words px-0.5 text-sm font-semibold leading-tight">{label(v)}</p>
                      <p className="mt-auto px-0.5 text-sm">
                        <span className="font-semibold text-wine">{money(finalPrice(v))}</span>
                        {left > 0 && left < 5 && <span className="text-amber-800"> · {left} left</span>}
                      </p>
                      <AddStepper value={picked[v._id] || 0} max={left} onChange={(n) => add(v, n)} label={label(v)} />
                    </li>
                  );
                })}
              </ul>
              {!shown.length && <p className="py-4 text-center text-ink/60">No option matches.</p>}
            </div>
          )}

          {!many && stock > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold">Quantity</span>
              <Stepper value={qty || 1} min={1} max={stock} onChange={(n) => setQty(current, n)} />
            </div>
          )}

          {full && slides.length > 0 && (
            <Viewer slides={slides} at={Math.min(at, slides.length - 1)} onAt={swiped} onClose={() => setFull(false)} label={many ? label : (v) => v.name} picked={picked} onPick={many ? setQty : undefined} />
          )}

          <div className="buy-bar fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[190] flex gap-2 border-t border-ink/10 bg-surface p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
            {many && away && (
              <button type="button" onClick={() => view(current)} aria-label={`Chosen: ${label(current)}, see full screen`} className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border-2 border-resin lg:hidden">
                <img key={current._id} src={thumb(current.images?.[0])} alt="" className="buy-thumb h-full w-full object-cover" />
              </button>
            )}
            <button type="button" onClick={addToCart} disabled={busy || !lines.length} className="btn-wine flex-[2] px-3 text-base disabled:opacity-50">
              <MdOutlineShoppingBag className="shrink-0 text-xl max-[419px]:hidden" />
              {lines.length ? `Add ${many || count > 1 ? `${count} ` : ""}to cart · ${money(total)}` : soldOut ? "Sold out" : "Nothing chosen yet"}
            </button>
            {lines.length > 0 && <SingleOrder items={lines} className="flex-1 px-3" />}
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
