import useCategories from "../../../Hooks/useCategories";
import useSubCategories from "../../../Hooks/useSubCategories";
import CategoryManager from "./CategoryManager";

export default function SubCategories() {
  const [subCategories, refetch] = useSubCategories();
  const [categories] = useCategories();
  return <CategoryManager title="Sub categories" endpoint="subcategories" items={subCategories} refetch={refetch}
    parent={{ key: "category", label: "Category", options: categories }} />;
}
