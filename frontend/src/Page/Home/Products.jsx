import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Product from "../../Components/Cards/Product";
import useAllProducts from "../../Hooks/useAllProducts";
import useAxiosPublic from "../../Hooks/useAxiosPublic";
import { Chip } from "../../Components/ui";
import { productCards } from "../../groups";

// Lists the shop owner fills under Dashboard > Featured. A tab only shows when its list has products.
const LISTS = ["Flash Sale", "New arrivals"];
const PAGE = 12;

export default function Products() {
  const axiosPublic = useAxiosPublic();
  const [all] = useAllProducts(false);
  const { data: lists = {} } = useQuery({
    queryKey: ["homeLists"],
    queryFn: async () => Object.fromEntries(await Promise.all(LISTS.map(async (t) => [t, (await axiosPublic.get(`/topsells/${t}`)).data]))),
  });
  const [tab, setTab] = useState("All");
  const [limit, setLimit] = useState(PAGE);
  const end = useRef(null);
  const products = tab === "All" ? productCards(all) : lists[tab] || [];
  const more = limit < products.length;

  // draw more cards as the customer nears the bottom
  useEffect(() => {
    if (!more) return;
    const watcher = new IntersectionObserver(([e]) => e.isIntersecting && setLimit((n) => n + PAGE), { rootMargin: "600px" });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [more, limit]);

  const tabs = ["All", ...LISTS.filter((t) => lists[t]?.length)];

  return (
    <section className="wrap">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 className="section-title">Only for you</h2>
        {tabs.length > 1 && (
          <div className="no-bar flex gap-2 overflow-x-auto">
            {tabs.map((t) => <Chip key={t} active={tab === t} onClick={() => { setTab(t); setLimit(PAGE); }}>{t}</Chip>)}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {products.slice(0, limit).map((p) => <Product key={p._id} product={p} />)}
        {!all.length && [0, 1].map((n) => <div key={n} className="aspect-[3/4] animate-pulse rounded-2xl bg-mist" />)}
      </div>
      {more && <div ref={end} className="h-10" />}
    </section>
  );
}
