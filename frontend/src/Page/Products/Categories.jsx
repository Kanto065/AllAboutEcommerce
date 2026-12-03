import { thumb } from "../../img";
import { Link } from "react-router-dom";
import useMainCategories from "../../Hooks/useMainCategories";
import useCategories from "../../Hooks/useCategories";
import useSubCategories from "../../Hooks/useSubCategories";

const row = "no-bar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0";
const pill = (on) => `flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold ${on ? "bg-wine text-white" : "border border-ink/10 bg-surface hover:border-wine hover:text-wine"}`;

// Drill down: main category → category (with pictures) → sub category.
export default function Categories({ mainName, catName, active }) {
  const [mainCategories] = useMainCategories();
  const [categories] = useCategories();
  const [subCategories] = useSubCategories();
  const children = categories?.filter((c) => c.mainCategory === mainName) || [];
  const grandChildren = subCategories?.filter((s) => s.category === catName) || [];
  const mainId = mainCategories?.find((m) => m.name === mainName)?._id;

  if (!mainName) {
    return (
      <nav aria-label="Categories" className={row}>
        {mainCategories?.map((m) => <Link key={m._id} to={`/products?maincategory=${m._id}`} className={pill(false)}>{m.name}</Link>)}
      </nav>
    );
  }

  return (
    <nav aria-label="Categories" className="space-y-3">
      <div className={row}>
        <Link to="/products" className={pill(false)}>All</Link>
        <Link to={`/products?maincategory=${mainId}`} className={pill(!!active.main)}>{mainName}</Link>
      </div>
      {children.length > 0 && (
        <div className={row}>
          {children.map((c) => (
            <Link key={c._id} to={`/products?category=${c._id}`} className="w-20 shrink-0 text-center md:w-24">
              <span className={`block aspect-square overflow-hidden rounded-2xl border-2 bg-surface ${c.name === catName ? "border-wine" : "border-transparent shadow-card"}`}>
                <img src={thumb(c.image)} alt="" loading="lazy" className="h-full w-full object-cover" />
              </span>
              <span className={`mt-1 line-clamp-2 block text-xs font-semibold leading-tight ${c.name === catName ? "text-wine" : ""}`}>{c.name}</span>
            </Link>
          ))}
        </div>
      )}
      {grandChildren.length > 0 && (
        <div className={row}>
          {grandChildren.map((s) => <Link key={s._id} to={`/products?subcategory=${s._id}`} className={pill(active.sub?._id === s._id)}>{s.name}</Link>)}
        </div>
      )}
    </nav>
  );
}
