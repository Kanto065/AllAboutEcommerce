import useCategories from "../../../Hooks/useCategories";
import useMainCategories from "../../../Hooks/useMainCategories";
import CategoryManager from "./CategoryManager";

export default function Categories() {
  const [categories, refetch] = useCategories();
  const [mainCategories] = useMainCategories();
  return <CategoryManager title="Categories" endpoint="categories" items={categories} refetch={refetch}
    parent={{ key: "mainCategory", label: "Main category", options: mainCategories }} />;
}
