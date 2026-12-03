import { thumb } from "../../img";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useAxiosPublic from "../../Hooks/useAxiosPublic";

export default function TopSell() {
  const axiosPublic = useAxiosPublic();
  const [items, setItems] = useState([]);

  useEffect(() => {
    axiosPublic.get(`/topsells/Featured`).then((res) => setItems(res?.data || []));
  }, [axiosPublic]);

  if (!items.length) return null;

  return (
    <section className="bg-resin-dark py-10 text-white md:py-16">
      <div className="wrap">
        <h2 className="section-title mb-5">Featured items</h2>
        <div className="no-bar -mx-4 flex snap-x scroll-pl-4 gap-4 overflow-x-auto px-4 md:mx-0 md:scroll-pl-0 md:px-0">
          {items.map((p) => (
            <Link key={p?._id} to={`/products/${p?._id}`} className="group w-[72%] shrink-0 snap-start sm:w-[42%] lg:w-[23.5%]">
              <span className="block aspect-[4/5] overflow-hidden rounded-2xl bg-surface">
                <img className="h-full w-full object-cover transition duration-500 group-hover:scale-105" src={thumb(p?.images?.[0])} alt={p?.name} loading="lazy" />
              </span>
              <span className="mt-3 line-clamp-2 block text-lg font-semibold">{p?.name}</span>
              <span className="text-sm text-white/75 group-hover:underline">View details</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
