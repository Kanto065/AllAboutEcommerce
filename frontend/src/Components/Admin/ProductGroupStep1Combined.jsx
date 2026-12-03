import { useState, useEffect, useMemo } from 'react';
import JoditEditor from 'jodit-react';
import { IoMdAdd, IoMdClose } from 'react-icons/io';
import toast from 'react-hot-toast';
import { ask } from '../Dialog';
import useAxiosPublic from '../../Hooks/useAxiosPublic';
import useMainCategories from '../../Hooks/useMainCategories';
import useCategories from '../../Hooks/useCategories';
import useSubCategories from '../../Hooks/useSubCategories';
import VariantCard from './VariantCard';

export default function ProductGroupStep1Combined({
    sharedInfo,
    setSharedInfo,
    variants,
    setVariants,
    groupImageFiles,
    setGroupImageFiles,
    onNext,
    onCancel,
    isEditMode = false,
    existingGroupImages = [],
    onRemoveExistingGroupImage,
    loading = false
}) {
    const axiosPublic = useAxiosPublic();
    const [mainCategories] = useMainCategories();
    const [categories] = useCategories();
    const [subCategories] = useSubCategories();
    const [activeTab, setActiveTab] = useState(0);

    // Filter categories based on selected main category
    const filteredCategories = useMemo(() => {
        return categories?.filter(cat => cat?.mainCategory === sharedInfo.mainCategory) || [];
    }, [categories, sharedInfo.mainCategory]);

    // Filter subcategories based on selected category
    const filteredSubCategories = useMemo(() => {
        return subCategories?.filter(sub => sub?.category === sharedInfo.category) || [];
    }, [subCategories, sharedInfo.category]);

    const handleChange = (field, value) => {
        setSharedInfo(prev => ({ ...prev, [field]: value }));
    };

    const handleVariantChange = (index, updatedVariant) => {
        const newVariants = [...variants];
        newVariants[index] = updatedVariant;
        setVariants(newVariants);
    };

    const handleAddVariant = () => {
        const newVariants = [
            ...variants,
            {
                name: '',
                price: 0,
                cost: 0,
                quantity: 0,
                discount: 0,
                imageFiles: [],
                variantAttributes: {}
            }
        ];
        setVariants(newVariants);
        setActiveTab(newVariants.length - 1); // Switch to new tab
    };



    const handleRemoveVariant = async (index) => {
        if (variants.length === 1) {
            toast.error('You must have at least one variant!');
            return;
        }

        // Ask which of the two ways to remove it
        const choice = await ask({
            title: 'What would you like to do?',
            text: `"${variants[index].name || `Variant ${index + 1}`}"\n\nDelete product: permanently remove the variant.\nRemove from group: keep it as a standalone product.`,
            actions: [
                { value: 'standalone', label: 'Remove from group', className: 'btn-wine' },
                { value: 'delete', label: 'Delete product', className: 'btn-danger' },
            ],
        });

        if (choice === 'delete') {
            // Delete product completely
            const variant = variants[index];

            // Only call API if in edit mode and variant has an ID
            if (isEditMode && variant._id) {
                try {
                    const response = await axiosPublic.delete(`/deleteProduct/${variant._id}`);

                    if (response.data.deletedCount > 0) {
                        // Remove from UI after successful deletion
                        const newVariants = variants.filter((_, i) => i !== index);
                        setVariants(newVariants);
                        if (activeTab >= newVariants.length) {
                            setActiveTab(newVariants.length - 1);
                        }

                        toast.success('Variant has been deleted permanently.');
                    }
                } catch (error) {
                    console.error('Error deleting variant:', error);
                    toast.error('Failed to delete variant. Please try again.');
                }
            } else {
                // In create mode, just remove from UI (no backend product yet)
                const newVariants = variants.filter((_, i) => i !== index);
                setVariants(newVariants);
                if (activeTab >= newVariants.length) {
                    setActiveTab(newVariants.length - 1);
                }

                toast.success('Variant has been removed.');
            }
        } else if (choice === 'standalone') {
            // Remove from group - convert to standalone product
            const variant = variants[index];

            // Only call API if in edit mode and variant has an ID
            if (isEditMode && variant._id) {
                try {
                    const response = await axiosPublic.post(`/products/variant/${variant._id}/convert-to-standalone`);

                    if (response.data.success) {
                        // Remove from UI after successful conversion
                        const newVariants = variants.filter((_, i) => i !== index);
                        setVariants(newVariants);
                        if (activeTab >= newVariants.length) {
                            setActiveTab(newVariants.length - 1);
                        }

                        toast.success('Variant converted to standalone product successfully.');
                    }
                } catch (error) {
                    console.error('Error converting variant to standalone:', error);
                    toast.error('Failed to convert variant to standalone product. Please try again.');
                }
            } else {
                // In create mode, just remove from UI (no backend product yet)
                const newVariants = variants.filter((_, i) => i !== index);
                setVariants(newVariants);
                if (activeTab >= newVariants.length) {
                    setActiveTab(newVariants.length - 1);
                }

                toast.success('Variant removed from group.');
            }
        }
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        // Validate shared info
        if (!sharedInfo.mainCategory || !sharedInfo.category || !sharedInfo.description) {
            toast.error('Please fill in all required fields in Product Group Information!');
            return;
        }

        // Validate variants
        const hasEmptyNames = variants.some(v => !v.name || v.name.trim() === '');
        if (hasEmptyNames) {
            toast.error('Please fill in all variant names!');
            return;
        }

        // Check images only for new variants (existing products already have images)
        const hasNoImages = variants.some(v => {
            // Skip check if variant has existing images
            if (v.existingImages && v.existingImages.length > 0) {
                return false;
            }
            // For new variants, check if they have uploaded images
            return !v.imageFiles || v.imageFiles.length === 0;
        });
        if (hasNoImages) {
            toast.error('Please upload at least one image for each variant!');
            return;
        }

        const hasInvalidPricing = variants.some(v => v.price <= 0 || v.cost < 0);
        if (hasInvalidPricing) {
            toast.error('Please enter valid prices and costs for all variants!');
            return;
        }

        const hasInvalidQuantity = variants.some(v => v.quantity < 0);
        if (hasInvalidQuantity) {
            toast.error('Please enter valid quantities for all variants!');
            return;
        }

        onNext();
    };

    // Calculate totals
    const totalQuantity = variants.reduce((sum, v) => sum + (parseInt(v.quantity) || 0), 0);
    const prices = variants.map(v => parseFloat(v.price) || 0).filter(p => p > 0);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Product Group Information Section */}
            <div className="card p-4 md:p-6">
                <h3 className="text-2xl font-bold mb-2">Product Group Information</h3>
                <p className="text-ink/60 mb-6">
                    This information will be shared across all variants in this product group.
                </p>

                {/* Product Group Name */}
                <div className="mb-6">
                    <label className="label">
                        Product Group Name <span className="text-red-600">*</span>
                    </label>
                    <input
                        type="text"
                        className="field"
                        value={sharedInfo.productGroupName}
                        onChange={(e) => handleChange('productGroupName', e.target.value)}
                        placeholder="e.g., Alcohol Ink - Blue"
                        required
                    />
                    <p className="text-sm text-ink/60 mt-1">
                        Enter the full product group name including variant details
                    </p>
                </div>

                {/* Categories Section */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
                    {/* Main Category */}
                    <div>
                        <label className="label">
                            Main Category <span className="text-red-600">*</span>
                        </label>
                        <select
                            className="field"
                            value={sharedInfo.mainCategory}
                            onChange={(e) => {
                                handleChange('mainCategory', e.target.value);
                                handleChange('category', '');
                                handleChange('subCategory', '');
                            }}
                            required
                        >
                            <option value="">Select Main Category</option>
                            {mainCategories?.map((category, idx) => (
                                <option key={idx} value={category?.name}>
                                    {category?.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Category */}
                    <div>
                        <label className="label">
                            Category <span className="text-red-600">*</span>
                        </label>
                        <select
                            className="field"
                            value={sharedInfo.category}
                            onChange={(e) => {
                                handleChange('category', e.target.value);
                                handleChange('subCategory', '');
                            }}
                            required
                            disabled={!sharedInfo.mainCategory}
                        >
                            <option value="">Select Category</option>
                            {filteredCategories?.map((category, idx) => (
                                <option key={idx} value={category?.name}>
                                    {category?.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Sub Category */}
                    <div>
                        <label className="label">
                            Sub Category <span className="text-ink/60">(Optional)</span>
                        </label>
                        <select
                            className="field"
                            value={sharedInfo.subCategory}
                            onChange={(e) => handleChange('subCategory', e.target.value)}
                            disabled={!sharedInfo.category}
                        >
                            <option value="">Select Sub Category</option>
                            {filteredSubCategories?.map((category, idx) => (
                                <option key={idx} value={category?.name}>
                                    {category?.name}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Description */}
                <div className="mb-6">
                    <label className="label">
                        Description <span className="text-red-600">*</span>
                    </label>
                    <textarea
                        className="field py-2"
                        rows={4}
                        value={sharedInfo.description}
                        onChange={(e) => handleChange('description', e.target.value)}
                        required
                        placeholder="Enter a brief description of the product group"
                    />
                    <p className="text-sm text-ink/60 mt-1">
                        This description will be shown for all variants in this group.
                    </p>

                    {/* Product Group Images */}
                    <div className="mb-6">
                        <label className="label">
                            Product Group Images <span className="text-red-600">*</span>
                        </label>
                        <label className="drop flex-col p-6">
                            <input
                                type="file"
                                multiple
                                accept="image/*"
                                onChange={(e) => {
                                    const files = Array.from(e.target.files);
                                    setGroupImageFiles(prev => [...prev, ...files]);
                                }}
                                className="sr-only"
                            />
                            <span className="text-base font-semibold text-ink">Upload images</span>
                            <span>You can pick several for this product group</span>
                        </label>
                        {(existingGroupImages?.length > 0 || (groupImageFiles && groupImageFiles.length > 0)) && (
                            <div className="mt-4 grid grid-cols-4 gap-2">
                                {/* Existing Images */}
                                {existingGroupImages?.map((url, idx) => (
                                    <div key={`existing-${idx}`} className="relative">
                                        <img
                                            src={url}
                                            alt={`Existing Group ${idx + 1}`}
                                            className="w-full h-24 object-cover rounded-xl border"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => onRemoveExistingGroupImage && onRemoveExistingGroupImage(idx)}
                                            className="photo-x"
                                            aria-label="Remove image"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}

                                {/* New Images */}
                                {groupImageFiles?.map((file, idx) => (
                                    <div key={`new-${idx}`} className="relative">
                                        <img
                                            src={URL.createObjectURL(file)}
                                            alt={`New Group ${idx + 1}`}
                                            className="w-full h-24 object-cover rounded-xl border"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newFiles = groupImageFiles.filter((_, i) => i !== idx);
                                                setGroupImageFiles(newFiles);
                                            }}
                                            className="photo-x"
                                            aria-label="Remove image"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                        <p className="text-sm text-ink/60 mt-2">
                            Upload at least 1 image for the product group
                        </p>
                    </div>
                </div>

                {/* Details (Rich Text Editor) */}
                <div>
                    <label className="label">
                        Detailed Information <span className="text-ink/60">(Optional)</span>
                    </label>
                    <JoditEditor
                        value={sharedInfo.details}
                        onBlur={(newContent) => handleChange('details', newContent)}
                        tabIndex={1}
                        onChange={() => { }}
                    />
                    <p className="text-sm text-ink/60 mt-1">
                        Add detailed product information, specifications, usage instructions, etc.
                    </p>
                </div>
            </div>

            {/* Product Variants Section with Tabs */}
            <div className="card p-4 md:p-6">
                <h3 className="text-2xl font-bold mb-4">Product Variants</h3>

                {/* Summary Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-mist rounded-xl mb-6">
                    <div>
                        <p className="text-sm text-ink/60">Total Variants</p>
                        <p className="text-xl font-bold text-wine">{variants.length}</p>
                    </div>
                    <div>
                        <p className="text-sm text-ink/60">Total Quantity</p>
                        <p className="text-2xl font-bold text-emerald-600">{totalQuantity}</p>
                    </div>
                    <div>
                        <p className="text-sm text-ink/60">Price Range</p>
                        <p className="text-xl font-bold text-wine">
                            {minPrice === maxPrice ? `৳${minPrice}` : `৳${minPrice} - ৳${maxPrice}`}
                        </p>
                    </div>
                    <div>
                        <p className="text-sm text-ink/60">Low Stock Alert</p>
                        <p className={`text-2xl font-bold ${totalQuantity < 10 ? 'text-red-600' : 'text-ink/45'}`}>
                            {totalQuantity < 10 ? 'Yes' : 'No'}
                        </p>
                    </div>
                </div>

                {/* Tabs with Add Variant Button */}
                <div className="mb-4 flex flex-wrap gap-2">
                    {variants.map((variant, index) => (
                        <div key={index} className={`flex max-w-full items-center rounded-full ${activeTab === index ? 'bg-ink text-white' : 'border border-ink/10 bg-white'}`}>
                            <button type="button" onClick={() => setActiveTab(index)} aria-pressed={activeTab === index} className="min-w-0 truncate rounded-full px-4 text-sm font-semibold">
                                {variant.name || `Variant ${index + 1}`}
                            </button>
                            {variants.length > 1 && (
                                <button type="button" onClick={() => handleRemoveVariant(index)} aria-label={`Remove ${variant.name || `variant ${index + 1}`}`} className="icon-btn">
                                    <IoMdClose size={18} />
                                </button>
                            )}
                        </div>
                    ))}
                    <button type="button" onClick={handleAddVariant} className="btn-line text-sm">
                        <IoMdAdd className="text-xl" /> Add variant
                    </button>
                </div>

                {/* Active Variant Card */}
                <div>
                    {variants.map((variant, index) => (
                        <div
                            key={index}
                            className={activeTab === index ? 'block' : 'hidden'}
                        >
                            <VariantCard
                                variant={variant}
                                index={index}
                                isMain={index === 0}
                                mainCategory={sharedInfo.mainCategory}
                                category={sharedInfo.category}
                                excludeProductIds={variants.filter(v => v.existingProductId).map(v => v.existingProductId)}
                                onChange={handleVariantChange}
                                onRemove={handleRemoveVariant}
                                canRemove={variants.length > 1}
                            />
                        </div>
                    ))}
                </div>
            </div>

            {/* Action Buttons */}
            <div className="card flex flex-wrap justify-between gap-2 p-4">
                <button
                    type="button"
                    onClick={onCancel}
                    className="btn-line"
                >
                    Cancel
                </button>
                <button
                    type="submit"
                    className="btn-wine"
                    disabled={loading}
                >
                    {loading ? (
                        <>
                            {isEditMode ? 'Saving...' : 'Processing...'}
                        </>
                    ) : (
                        isEditMode ? 'Save Changes' : 'Next: Review & Publish →'
                    )}
                </button>
            </div>
        </form>
    );
}

