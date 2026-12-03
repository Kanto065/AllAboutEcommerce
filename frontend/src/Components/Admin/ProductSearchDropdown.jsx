import { useState, useEffect } from 'react';
import { FiSearch } from 'react-icons/fi';
import useAxiosPublic from '../../Hooks/useAxiosPublic';

export default function ProductSearchDropdown({
    mainCategory,
    category,
    onSelect,
    excludeIds = []
}) {
    const axiosPublic = useAxiosPublic();
    const [search, setSearch] = useState('');
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState(null);

    useEffect(() => {
        fetchProducts();
    }, [mainCategory, category, search]);

    const fetchProducts = async () => {
        if (!mainCategory || !category) return;

        setLoading(true);
        try {
            const params = new URLSearchParams({
                mainCategory,
                category,
                ...(search && { search })
            });

            const response = await axiosPublic.get(`/products/available-for-group?${params}`);

            if (response.data.success) {
                // Filter out excluded IDs
                const filtered = response.data.products.filter(
                    p => !excludeIds.includes(p._id)
                );
                setProducts(filtered);
            }
        } catch (error) {
            console.error('Error fetching products:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSelect = (product) => {
        setSelectedProduct(product);
        onSelect(product);
    };

    return (
        <div className="space-y-3">
            {/* Search Input */}
            <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-ink/45" />
                <input
                    type="search"
                    enterKeyHint="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Search products in ${mainCategory} > ${category}...`}
                    className="field !pl-10"
                />
            </div>

            {/* Product List */}
            <div className="max-h-64 overflow-y-auto border border-ink/15 rounded-xl">
                {loading ? (
                    <div className="p-4 text-center text-ink/60">
                        Loading products...
                    </div>
                ) : products.length === 0 ? (
                    <div className="p-4 text-center">
                        <p className="text-ink/60 mb-2">No products available in this category</p>
                        <p className="text-xs text-ink/45">
                            Category: {mainCategory} &gt; {category}
                        </p>
                        <p className="text-xs text-ink/45 mt-1">
                            (Products already in groups are excluded)
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="p-2 bg-mist border-b border-ink/10 text-xs text-ink/60">
                            Found {products.length} product{products.length !== 1 ? 's' : ''}
                        </div>
                        <div className="divide-y divide-ink/10">
                            {products.map((product) => (
                                <button
                                    key={product._id}
                                    type="button"
                                    onClick={() => handleSelect(product)}
                                    className={`w-full p-3 text-left hover:bg-wine-tint transition ${selectedProduct?._id === product._id ? 'bg-wine-tint' : ''
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        {/* Product Image */}
                                        <img
                                            src={product.images?.[0] || '/placeholder.png'}
                                            alt={product.name}
                                            className="h-14 w-14 shrink-0 object-cover rounded-xl"
                                        />

                                        {/* Product Info */}
                                        <div className="min-w-0 flex-1">
                                            <h4 className="font-medium text-ink line-clamp-1">
                                                {product.name}
                                            </h4>
                                            <div className="flex flex-wrap items-center gap-x-3 mt-1 text-sm text-ink/60">
                                                <span>Price: ৳{product.price}</span>
                                                <span>Cost: ৳{product.cost}</span>
                                                <span className={product.quantity < 10 ? 'text-amber-700' : ''}>
                                                    Stock: {product.quantity}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Select Indicator */}
                                        {selectedProduct?._id === product._id && (
                                            <div className="text-wine font-medium">
                                                Selected
                                            </div>
                                        )}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Selected Product Summary */}
            {
                selectedProduct && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                        <p className="text-sm font-medium text-emerald-800">
                            Selected: {selectedProduct.name}
                        </p>
                        <p className="text-xs text-emerald-700 mt-1">
                            You can edit the fields below before adding to the group
                        </p>
                    </div>
                )
            }
        </div >
    );
}
