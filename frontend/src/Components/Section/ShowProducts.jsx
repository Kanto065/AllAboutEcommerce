import Product from "../Cards/Product";

export default function ShowProducts({products}) {
    return (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {
                products?.map((product, idx) =>
                    <div key={product?._id || idx}>
                        <Product product={product} />
                    </div>
                )
            }
        </div>
    )
}
