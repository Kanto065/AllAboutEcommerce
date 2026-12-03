import { useState } from "react";
import Categories from "./Categories";
import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import ShowProducts from "../../Components/Section/ShowProducts";
import useAllProducts from "../../Hooks/useAllProducts";

export default function Products() {
  const [allProducts] = useAllProducts();
  const [sortProducts, setSortProducts] = useState([]);
  const [presentMainCategory, setPresentMainCategory] = useState("");
  const [presentCategory, setPresentCategory] = useState("");
  const [presentSubCategory, setPresentSubCategory] = useState("");
  const [isPresentCategory, setIsPresentCategory] = useState("");

  // Function to get the query parameters from the URL
  function useQuery() {
    return new URLSearchParams(useLocation().search);
  }

  // Retrieve the 'category' parameter from the query string
  const query = useQuery();
  const mainCategoryParam = query.get("maincategory");
  const categoryParam = query.get("category");
  const subCategoryParam = query.get("subcategory");

  useEffect(() => {
    setPresentMainCategory(mainCategoryParam); // Set the category from the URL
    setPresentCategory(categoryParam); // Set the category from the URL
    setPresentSubCategory(subCategoryParam); // Set the category from the URL
  }, [mainCategoryParam, categoryParam, subCategoryParam]);
  useEffect(() => {
    if (presentCategory || presentMainCategory || presentSubCategory) {
      let filterProducts = allProducts?.filter(
        (product) =>
          product?.category == isPresentCategory ||
          product?.mainCategory == isPresentCategory ||
          product?.subCategory == isPresentCategory
      );
      setSortProducts(filterProducts);
    } else {
      setSortProducts(allProducts);
    }
  }, [allProducts, presentCategory, presentMainCategory, presentSubCategory,isPresentCategory]);

  return (
    <main className="wrap min-h-screen py-6">
      <Categories quaries={{ presentMainCategory, presentCategory, presentSubCategory, setIsPresentCategory }} />
      <h1 className="section-title mb-5 mt-6">
        {presentCategory || presentMainCategory || presentSubCategory ? isPresentCategory : "All products"}
      </h1>
      <ShowProducts products={sortProducts || []} />
      {sortProducts?.length === 0 && (
        <p className="py-16 text-center text-ink/60">No products in this category yet.</p>
      )}
    </main>
  );
}
