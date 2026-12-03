import { Helmet } from "react-helmet-async";
import { MdFavoriteBorder } from "react-icons/md";
import useWish from "../../../Hooks/useWish";
import Product from "../../../Components/Cards/Product";
import { Empty, PageHead } from "../../../Components/ui";

export default function Wish() {
  const [wish] = useWish();
  return (
    <>
      <Helmet><title>All About Craft BD | Wishlist</title></Helmet>
      <PageHead title="Wishlist" sub={wish.length ? `${wish.length} saved` : null} />
      {wish.length === 0 ? (
        <Empty icon={<MdFavoriteBorder />} title="Nothing saved yet" text="Tap the heart on any product to keep it here." />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:gap-5 xl:grid-cols-3">
          {wish.map((p) => <Product key={p._id} product={{ ...p, productGroupId: undefined }} />)}
        </div>
      )}
    </>
  );
}
