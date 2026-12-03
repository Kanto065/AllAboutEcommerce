import useMainCategories from "../../../Hooks/useMainCategories";
import CategoryManager from "./CategoryManager";

export default function MainCategories() {
  const [mainCategories, refetch] = useMainCategories();
  return <CategoryManager title="Main categories" endpoint="maincategories" items={mainCategories} refetch={refetch} />;
}
