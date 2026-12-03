import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FaStar } from "react-icons/fa";
import toast from "react-hot-toast";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic, { uploadPhoto } from "../../Hooks/useAxiosPublic";
import Dialog from "../../Components/Dialog";
import PhotoPick from "../../Components/PhotoPick";
import { picked } from "../../Components/forms";
import { thumb } from "../../img";

const FIVE = [1, 2, 3, 4, 5];
const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
const Stars = ({ value }) => (
  <span className="inline-flex gap-0.5" role="img" aria-label={`${value.toFixed(1)} out of 5`}>
    {FIVE.map((n) => <FaStar key={n} aria-hidden="true" className={n <= Math.round(value) ? "text-amber-400" : "text-ink/15"} />)}
  </span>
);

export default function Reviews({ productId }) {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname, hash } = useLocation();
  const [reviews, setReviews] = useState([]);
  const [writing, setWriting] = useState(0); // the stars tapped to open the sheet
  const [all, setAll] = useState(false);

  useEffect(() => {
    setReviews([]);
    axiosPublic.get(`/reviews/${productId}`).then((r) => setReviews(r.data || []), () => {});
  }, [productId, axiosPublic]);

  // a link to "#reviews" arrives before this section exists, so the browser cannot jump there by itself
  useEffect(() => { if (hash === "#reviews") document.getElementById("reviews")?.scrollIntoView(); }, [hash, productId, reviews.length]);

  const average = reviews.length ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length : 0;
  const write = (stars) => (user ? setWriting(stars) : navigate("/login", { state: { from: pathname } }));

  return (
    <section aria-labelledby="reviews" className="space-y-3">
      <h2 id="reviews" className="section-title scroll-mt-24">Reviews</h2>
      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        {reviews.length > 0 ? (
          <p className="flex items-center gap-3"><b className="font-display text-4xl">{average.toFixed(1)}</b><span><Stars value={average} /><span className="block text-sm text-ink/60">{reviews.length} {reviews.length === 1 ? "review" : "reviews"}</span></span></p>
        ) : <p className="text-ink/60">No reviews yet. Be the first.</p>}
        {/* one tap on a star starts the review with it */}
        <div role="group" aria-label="Rate this product" className="flex items-center gap-1">
          {FIVE.map((n) => <button key={n} type="button" aria-label={`Rate ${n} out of 5`} onClick={() => write(n)} className="grid h-11 w-11 place-items-center rounded-full text-2xl text-ink/25 hover:bg-amber-50 hover:text-amber-400"><FaStar /></button>)}
        </div>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {(all ? reviews : reviews.slice(0, 4)).map((r, i) => (
          <li key={r._id || i} className="card flex gap-3 p-4">
            <div className="min-w-0 flex-1">
              <Stars value={Number(r.rating || 0)} />
              <p className="mt-1 break-words">{r.comment}</p>
            </div>
            {r.image && <a href={r.image} target="_blank" rel="noreferrer" className="shrink-0"><img src={thumb(r.image)} alt="Customer photo" loading="lazy" className="h-20 w-20 rounded-xl object-cover" /></a>}
          </li>
        ))}
      </ul>
      {!all && reviews.length > 4 && <button type="button" className="btn-line w-full" onClick={() => setAll(true)}>All {reviews.length} reviews</button>}
      {writing > 0 && <Write productId={productId} stars={writing} onClose={() => setWriting(0)} onSent={(review) => setReviews((list) => [review, ...list])} />}
    </section>
  );
}

function Write({ productId, stars, onClose, onSent }) {
  const axiosPublic = useAxiosPublic();
  const [rating, setRating] = useState(stars);
  const [comment, setComment] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const preview = useMemo(() => file && URL.createObjectURL(file), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const submit = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return setError("Write a few words.");
    setBusy(true);
    try {
      const review = { rating, comment: comment.trim(), image: file ? await uploadPhoto(axiosPublic, file) : null };
      await axiosPublic.post(`/reviews/${productId}`, review);
      onSent(review);
      toast.success("Thanks for your review");
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || "Your review was not sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title="Your review" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="text-center">
          <div className="flex justify-center gap-1" role="radiogroup" aria-label="Your rating">
            {FIVE.map((n) => (
              <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => setRating(n)} className="grid h-14 w-14 place-items-center text-4xl active:scale-90">
                <FaStar className={n <= rating ? "text-amber-400" : "text-ink/15"} />
              </button>
            ))}
          </div>
          <p className="font-semibold">{WORDS[rating]}</p>
        </div>
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} className="field py-2" placeholder="How was it?" aria-label="Your review" />
        {preview && (
          <div className="relative w-28"><img src={preview} alt="Your photo" className="h-28 w-28 rounded-xl object-cover" /><button type="button" className="photo-x" aria-label="Remove photo" onClick={() => setFile(null)}>×</button></div>
        )}
        <div className="grid gap-2"><PhotoPick multiple={false} onChange={(e) => setFile(picked(e)[0] || null)}>{file ? "Choose a different photo" : "Add a photo (optional)"}</PhotoPick></div>
        {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
        <button type="submit" className="btn-wine min-h-12 w-full" disabled={busy}>{busy ? "Sending..." : "Send review"}</button>
      </form>
    </Dialog>
  );
}
