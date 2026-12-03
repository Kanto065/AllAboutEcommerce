import { thumb } from "../../img";
import { Link } from "react-router-dom";
import useMainCategories from "../../Hooks/useMainCategories";

export default function MainCategories() {
  const [mainCategories] = useMainCategories([]);

  return (
    <section className="wrap">
      <h2 className="section-title mb-4">Shop by category</h2>
      <div className="no-bar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-5 md:gap-5 md:px-0 lg:grid-cols-7">
        {mainCategories?.map((c) => (
          <Link key={c?._id} to={`/products?maincategory=${c?._id}`} className="group w-24 shrink-0 snap-start text-center md:w-auto">
            <span className="block aspect-square overflow-hidden rounded-3xl bg-surface shadow-card">
              <img className="h-full w-full object-cover transition duration-300 group-hover:scale-105" src={thumb(c?.image)} alt="" loading="lazy" />
            </span>
            <span className="mt-2 line-clamp-2 block text-sm font-semibold leading-tight group-hover:text-wine">{c?.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
