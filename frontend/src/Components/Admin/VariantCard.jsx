import { useState } from 'react';
import { FaImage, FaTrash } from 'react-icons/fa';
import ProductSearchDropdown from './ProductSearchDropdown';
import { ask } from '../Dialog';

export default function VariantCard({ variant, index, isMain, mainCategory, category, excludeProductIds = [], onChange, onRemove, canRemove }) {
    const [imagePreviewsLocal, setImagePreviewsLocal] = useState([]);

    const handleFieldChange = (field, value) => {
        onChange(index, { ...variant, [field]: value });
    };

    const handleImageChange = (e) => {
        const files = Array.from(e.target.files);

        // Create preview URLs
        const previews = files.map(file => URL.createObjectURL(file));
        setImagePreviewsLocal(prev => [...prev, ...previews]);

        // Add files to variant
        const currentImages = variant.imageFiles || [];
        const updatedFiles = [...currentImages, ...files];
        onChange(index, { ...variant, imageFiles: updatedFiles });
    };

    const handleRemoveNewImage = (imageIndex) => {
        const currentFiles = variant.imageFiles || [];
        const newFiles = currentFiles.filter((_, i) => i !== imageIndex);

        const newPreviews = imagePreviewsLocal.filter((_, i) => i !== imageIndex);
        setImagePreviewsLocal(newPreviews);

        onChange(index, { ...variant, imageFiles: newFiles });
    };

    const handleRemoveExistingImage = (imageIndex) => {
        const currentImages = variant.existingImages || [];
        const newImages = currentImages.filter((_, i) => i !== imageIndex);
        onChange(index, { ...variant, existingImages: newImages });
    };

    const handleAttributeChange = (key, value) => {
        const newAttributes = { ...variant.variantAttributes, [key]: value };
        onChange(index, { ...variant, variantAttributes: newAttributes });
    };

    const handleAddAttribute = async () => {
        const key = await ask({ title: 'Add attribute', input: 'Attribute name, e.g. color or size', ok: 'Add' });
        if (key) {
            handleAttributeChange(key, '');
        }
    };

    const handleRemoveAttribute = (key) => {
        const newAttributes = { ...variant.variantAttributes };
        delete newAttributes[key];
        onChange(index, { ...variant, variantAttributes: newAttributes });
    };

    // Calculate profit margin
    const profitMargin = variant.price && variant.cost
        ? ((variant.price - variant.cost) / variant.price * 100).toFixed(1)
        : 0;



    return (
        <div className="card p-4 md:p-6">
            {/* Header */}
            <div className="flex justify-between items-center mb-4">
                <h4 className="text-xl font-bold flex items-center gap-2">
                    Variant {index + 1}
                </h4>
            </div>

            {/* Variant Source Toggle - Only show if categories are provided */}
            {mainCategory && category && (
                <div className="mb-4 p-3 bg-mist rounded-xl border border-ink/10">
                    <label className="label">Variant Source:</label>
                    <div className="flex flex-wrap gap-x-4">
                        <label className="flex min-h-11 cursor-pointer items-center">
                            <input
                                type="radio"
                                name={`variant-source-${index}`}
                                value="new"
                                checked={!variant.isExisting}
                                onChange={() => {
                                    onChange(index, {
                                        name: '',
                                        price: 0,
                                        cost: 0,
                                        quantity: 0,
                                        discount: 0,
                                        imageFiles: [],
                                        variantAttributes: {},
                                        isExisting: false
                                    });
                                }}
                                className="mr-2"
                            />
                            <span className="text-sm">Create New Variant</span>
                        </label>
                        <label className="flex min-h-11 cursor-pointer items-center">
                            <input
                                type="radio"
                                name={`variant-source-${index}`}
                                value="existing"
                                checked={variant.isExisting === true}
                                onChange={() => {
                                    onChange(index, { ...variant, isExisting: true });
                                }}
                                className="mr-2"
                            />
                            <span className="text-sm">Select Existing Product</span>
                        </label>
                    </div>

                    {variant.isExisting && (
                        <div className="mt-3">
                            <ProductSearchDropdown
                                mainCategory={mainCategory}
                                category={category}
                                onSelect={(product) => {
                                    onChange(index, {
                                        ...variant,
                                        name: product.name,
                                        price: product.price,
                                        cost: product.cost,
                                        quantity: product.quantity,
                                        discount: product.discount || 0,
                                        existingImages: product.images,
                                        isExisting: true,
                                        existingProductId: product._id
                                    });
                                }}
                                excludeIds={excludeProductIds}
                            />
                        </div>
                    )}
                </div>
            )}

            {/* Product Name */}
            <div className="mb-4">
                <label className="label">
                    Product Name <span className="text-red-600">*</span>
                </label>
                <input
                    type="text"
                    className="field"
                    value={variant.name}
                    onChange={(e) => handleFieldChange('name', e.target.value)}
                    required
                    placeholder="e.g., Alcohol Ink - Blue"
                />
                <p className="text-xs text-ink/60 mt-1">Enter the full product name including variant details</p>
            </div>

            {/* Pricing Section */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                <div>
                    <label className="label">
                        Price (৳) <span className="text-red-600">*</span>
                    </label>
                    <input
                        type="number"
                        inputMode="numeric"
                        className="field"
                        value={variant.price}
                        onChange={(e) => handleFieldChange('price', e.target.value)}
                        required
                        min="0"
                        placeholder="80"
                    />
                </div>

                <div>
                    <label className="label">
                        Cost (৳) <span className="text-red-600">*</span>
                    </label>
                    <input
                        type="number"
                        inputMode="numeric"
                        className="field"
                        value={variant.cost}
                        onChange={(e) => handleFieldChange('cost', e.target.value)}
                        required
                        min="0"
                        placeholder="35"
                    />
                </div>

                <div>
                    <label className="label">
                        Quantity <span className="text-red-600">*</span>
                    </label>
                    <input
                        type="number"
                        inputMode="numeric"
                        className="field"
                        value={variant.quantity}
                        onChange={(e) => handleFieldChange('quantity', e.target.value)}
                        required
                        min="0"
                        placeholder="10"
                    />
                </div>

                <div>
                    <label className="label">
                        Discount (%)
                    </label>
                    <input
                        type="number"
                        inputMode="decimal"
                        className="field"
                        value={variant.discount}
                        onChange={(e) => handleFieldChange('discount', e.target.value)}
                        min="0"
                        max="100"
                        placeholder="0"
                    />
                </div>
            </div>

            {/* Profit Margin Display */}
            {variant.price > 0 && variant.cost > 0 && (
                <div className="mb-4 p-2 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <p className="text-sm text-emerald-700">
                        Profit Margin: <strong>{profitMargin}%</strong> (৳{variant.price - variant.cost} per unit)
                    </p>
                </div>
            )}

            {/* Images Section */}
            <div className="mb-4">
                <label className="label">
                    Product Images <span className="text-red-600">*</span>
                </label>

                {/* Existing Images (for selected existing products) */}
                {variant.existingImages && variant.existingImages.length > 0 && (
                    <div className="mb-3">
                        <p className="text-xs text-ink/60 mb-2 bg-wine-tint p-2 rounded-xl border border-wine-tint">
                            Existing Product Images
                        </p>
                        <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
                            {variant.existingImages.map((img, idx) => (
                                <div key={idx} className="relative group">
                                    <img
                                        src={img}
                                        alt={`Existing ${idx + 1}`}
                                        className="w-full h-20 object-cover rounded-xl border-2 border-resin/40"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveExistingImage(idx)}
                                        className="photo-x"
                                        aria-label="Remove image"
                                    >
                                        <FaTrash className="text-xs" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Image Previews */}
                {imagePreviewsLocal.length > 0 && (
                    <div className="grid grid-cols-3 md:grid-cols-5 gap-2 mb-3">
                        {imagePreviewsLocal.map((preview, idx) => (
                            <div key={idx} className="relative group">
                                <img
                                    src={preview}
                                    alt={`Preview ${idx + 1}`}
                                    className="w-full h-20 object-cover rounded-xl border border-ink/15"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleRemoveNewImage(idx)}
                                    className="photo-x"
                                    aria-label="Remove image"
                                >
                                    <FaTrash className="text-xs" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {/* Upload Button */}
                <label className="drop">
                    <FaImage className="text-ink/60" />
                    <span className="text-sm text-ink/60">
                        {imagePreviewsLocal.length > 0 ? 'Add More Images' : 'Upload Images'}
                    </span>
                    <input
                        type="file"
                        className="sr-only"
                        accept="image/*"
                        multiple
                        onChange={handleImageChange}
                    />
                </label>
                <p className="text-xs text-ink/60 mt-1">
                    Upload multiple images for this variant.
                </p>
            </div>

            {/* Variant Attributes */}
            <div className="mb-4">
                <div className="flex justify-between items-center mb-2">
                    <label className="text-sm font-medium">Variant Attributes</label>
                    <button
                        type="button"
                        onClick={handleAddAttribute}
                        className="btn-line text-sm"
                    >
                        + Add Attribute
                    </button>
                </div>

                {Object.keys(variant.variantAttributes || {}).length > 0 ? (
                    <div className="space-y-2">
                        {Object.entries(variant.variantAttributes || {}).map(([key, value]) => (
                            <div key={key} className="flex gap-2">
                                <input
                                    type="text"
                                    className="field w-1/3 min-w-0 bg-mist"
                                    value={key}
                                    disabled
                                    placeholder="Attribute name"
                                />
                                <input
                                    type="text"
                                    className="field min-w-0 flex-1"
                                    value={value}
                                    onChange={(e) => handleAttributeChange(key, e.target.value)}
                                    placeholder="Value"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleRemoveAttribute(key)}
                                    className="icon-btn text-red-600 hover:bg-red-50 hover:text-red-600"
                                    aria-label={`Remove ${key}`}
                                >
                                    <FaTrash />
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-ink/60 italic">
                        No attributes added. Click "Add Attribute" to add variant-specific attributes like color, size, etc.
                    </p>
                )}
            </div>
        </div>
    );
}
