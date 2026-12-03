import { useEffect, useState, useRef, useCallback } from "react";
import Product from "../../Components/Cards/Product";
import useAxiosPublic from "../../Hooks/useAxiosPublic";

export default function Products() {
  const axiosPublic = useAxiosPublic();
  const [typ, setTyp] = useState("All");
  const [showProducts, setShowProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true); // State to track if more products are available
  const observer = useRef();

  const lastProductRef = useCallback(
    (node) => {
      if (loading || !hasMore) return;
      if (observer.current) observer.current.disconnect();
      observer.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
          setPage((prevPage) => prevPage + 1);
        }
      });
      if (node) observer.current.observe(node);
    },
    [loading, hasMore]
  );

  useEffect(() => {
    setLoading(true);
    const fetchProducts = async () => {
      try {
        const res = await axiosPublic.get(
          `/products?page=${page}&limit=10&type=${typ}&mainOnly=true`
        );
        if (res?.data.length < 10) {
          setHasMore(false);
        }

        // Filter out any duplicate products based on _id
        setShowProducts((prevProducts) => {
          // The API already returns one product per variant group (mainOnly=true).
          const newProducts = res?.data || [];
          const existingIds = new Set(prevProducts.map(p => p._id));
          const uniqueNewProducts = newProducts.filter(p => !existingIds.has(p._id));
          return [...prevProducts, ...uniqueNewProducts];
        });
      } catch (error) {
        console.error("Error fetching products:", error);
      } finally {
        setLoading(false);
      }
    };

    if (hasMore) {
      fetchProducts();
    }
  }, [axiosPublic, typ, page, hasMore]);

  useEffect(() => {
    // Reset products and pagination state when type changes
    setShowProducts([]);
    setPage(1);
    setHasMore(true);
  }, [typ]);

  return (
    <section className="wrap">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 className="section-title">Only for you</h2>
        <div className="no-bar flex gap-2 overflow-x-auto">
          {["All", "Flash Sale", "New arrivals"].map((t) => (
            <button
              key={t}
              onClick={() => setTyp(t)}
              aria-pressed={typ === t}
              className={`min-h-11 shrink-0 rounded-full px-5 font-semibold transition ${typ === t ? "bg-ink text-white" : "bg-white text-ink shadow-card hover:text-wine"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {showProducts?.map((product, index) => (
          <div key={product._id} ref={showProducts.length === index + 1 ? lastProductRef : null}>
            <Product product={product} />
          </div>
        ))}
        {loading && [0, 1].map((n) => <div key={n} className="aspect-[3/4] animate-pulse rounded-2xl bg-white" />)}
      </div>
      {!loading && showProducts.length === 0 && <p className="py-10 text-center text-ink/60">Nothing here yet. Try "All".</p>}
    </section>
  );
}
