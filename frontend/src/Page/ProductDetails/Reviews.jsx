import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { FaStar } from "react-icons/fa";
import toast from "react-hot-toast";
import useAuth from "../../Hooks/useAuth";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import { failed } from "../../Components/notify";

const Stars = ({ value }) => (
  <span className="inline-flex gap-0.5" aria-label={`${value.toFixed(1)} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => <FaStar key={n} className={n <= Math.round(value) ? "text-amber-400" : "text-ink/15"} />)}
  </span>
);

export default function Reviews({ productId }) {
  const axiosPublic = useAxiosPublic();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [reviews, setReviews] = useState([]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axiosPublic.get(`/reviews/${productId}`).then((r) => setReviews(r.data || []));
  }, [productId, axiosPublic]);

  const average = reviews.length ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length : 0;

  const submit = async (e) => {
    e.preventDefault();
    if (!user) return navigate("/login", { state: { from: pathname } });
    if (!rating) return toast.error("Tap a star to rate first.");
    setBusy(true);
    try {
      let image = null;
      if (file) {
        const body = new FormData();
        body.append("file", file);
        image = (await axiosPublic.post("/upload", body, { headers: { "Content-Type": "multipart/form-data" } })).data.url;
      }
      const review = { rating, comment, image };
      await axiosPublic.post(`/reviews/${productId}`, review);
      setReviews([review, ...reviews]);
      setRating(0);
      setComment("");
      setFile(null);
      e.target.reset();
      toast.success("Thanks for your review");
    } catch (err) {
      failed(err, "Your review was not sent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <div className="space-y-3">
        <h2 className="section-title">Reviews</h2>
        {reviews.length > 0 && <p className="flex items-center gap-2"><Stars value={average} /> {average.toFixed(1)} from {reviews.length}</p>}
        {reviews.length === 0 && <p className="text-ink/60">No reviews yet. Be the first.</p>}
        {reviews.map((r, i) => (
          <article key={r._id || i} className="card p-4">
            <Stars value={Number(r.rating || 0)} />
            <p className="mt-1">{r.comment}</p>
            {r.image && <img src={r.image} alt="Customer photo" loading="lazy" className="mt-2 h-28 w-28 rounded-xl object-cover" />}
          </article>
        ))}
      </div>
      <form onSubmit={submit} className="card h-fit space-y-3 p-5">
        <h3 className="font-display text-xl font-bold">Write a review</h3>
        <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => setRating(n)} className="grid h-11 w-11 place-items-center text-2xl">
              <FaStar className={n <= rating ? "text-amber-400" : "text-ink/15"} />
            </button>
          ))}
        </div>
        <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} className="field py-2" placeholder="How was it?" aria-label="Your review" required />
        <label className="block"><span className="label">Photo (optional)</span><input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} className="field py-2 text-sm" /></label>
        <button className="btn-wine w-full disabled:opacity-50" disabled={busy}>{busy ? "Sending..." : "Send review"}</button>
      </form>
    </section>
  );
}
