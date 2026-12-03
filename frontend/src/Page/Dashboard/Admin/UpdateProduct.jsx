import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { api as axios } from "../../../Hooks/useAxiosPublic";
import JoditEditor from 'jodit-react';
import { FaImage } from 'react-icons/fa';
import useAxiosPublic from '../../../Hooks/useAxiosPublic';
import toast from 'react-hot-toast';
import { PageHead, Spinner } from '../../../Components/ui';
import useCategories from '../../../Hooks/useCategories';
import useMainCategories from '../../../Hooks/useMainCategories';
import useSubCategories from '../../../Hooks/useSubCategories';
import ProductGroupStep1Combined from '../../../Components/Admin/ProductGroupStep1Combined';

// Component for editing product groups
function ProductGroupEditForm({ groupData, navigate, axiosPublic }) {
    const [sharedInfo, setSharedInfo] = useState({
        productGroupName: groupData.mainProduct.productGroupName || '',
        mainCategory: groupData.mainProduct.mainCategory,
        category: groupData.mainProduct.category,
        subCategory: groupData.mainProduct.subCategory || '',
        description: groupData.mainProduct.description || '',
        details: groupData.mainProduct.details || ''
    });

    const [variants, setVariants] = useState(
        groupData.variants.map(v => ({
            name: v.name,
            price: v.price,
            cost: v.cost,
            quantity: v.quantity,
            discount: v.discount || 0,
            imageFiles: [],
            existingImages: v.images || [],
            variantAttributes: v.variantAttributes || {},
            _id: v._id,
            isExisting: false
        }))
    );

    const [groupImageFiles, setGroupImageFiles] = useState([]);
    const [existingGroupImages, setExistingGroupImages] = useState(groupData.mainProduct.groupImages || []);

    const [loading, setLoading] = useState(false);

    // Upload single image to server
    const uploadImage = async (file) => {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await axios.post("/upload", formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            return response.data.url;
        } catch (error) {
            console.error('Image upload failed:', error);
            throw new Error('Image upload failed');
        }
    };

    const handleSave = async () => {
        try {
            setLoading(true);

            // Upload new group images
            let uploadedGroupImageUrls = [];
            if (groupImageFiles.length > 0) {
                for (const file of groupImageFiles) {
                    const url = await uploadImage(file);
                    uploadedGroupImageUrls.push(url);
                }
            }
            const finalGroupImages = [...existingGroupImages, ...uploadedGroupImageUrls];

            // Update shared info for all products in group
            await axiosPublic.put(`/products/group/${groupData.productGroupId}`, {
                sharedInfo: { ...sharedInfo, groupImages: finalGroupImages }
            });

            // Update each variant
            for (const variant of variants) {
                // Upload new images first if any
                let uploadedImageUrls = [];
                if (variant.imageFiles && variant.imageFiles.length > 0) {
                    for (const imageFile of variant.imageFiles) {
                        const imageUrl = await uploadImage(imageFile);
                        uploadedImageUrls.push(imageUrl);
                    }
                }

                // Combine existing images with newly uploaded ones
                const allImages = [...(variant.existingImages || []), ...uploadedImageUrls];

                if (variant._id) {
                    // Update existing variant in group
                    await axiosPublic.patch(`/products/variant/${variant._id}`, {
                        name: variant.name,
                        price: variant.price,
                        cost: variant.cost,
                        quantity: variant.quantity,
                        discount: variant.discount,
                        variantAttributes: variant.variantAttributes,
                        images: allImages // Send combined image URLs
                    });
                } else if (variant.isExisting && variant.existingProductId) {
                    // Case 1: Selected existing product -> Move to this group
                    await axiosPublic.patch(`/products/variant/${variant.existingProductId}`, {
                        productGroupId: groupData.productGroupId,
                        isMainProduct: false,
                        name: variant.name,
                        price: variant.price,
                        cost: variant.cost,
                        quantity: variant.quantity,
                        discount: variant.discount,
                        variantAttributes: variant.variantAttributes,
                        images: allImages
                    });
                } else {
                    // Case 2: Brand new variant -> Create it
                    const newVariantData = {
                        name: variant.name,
                        price: variant.price,
                        cost: variant.cost,
                        quantity: variant.quantity,
                        discount: variant.discount,
                        variantAttributes: variant.variantAttributes,
                        productGroupId: groupData.productGroupId,
                        mainCategory: sharedInfo.mainCategory,
                        category: sharedInfo.category,
                        subCategory: sharedInfo.subCategory,
                        images: allImages // Include images for new variant
                    };

                    await axiosPublic.post('/products/variant', newVariantData);
                }
            }

            toast.success('Product group updated successfully');

            navigate('/dashboard/admin/allproducts');
        } catch (error) {
            console.error('Error updating product group:', error);
            toast.error(error.response?.data?.message || 'Failed to update product group');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-6xl mx-auto">
            <PageHead title="Edit product group" sub="Update the shared information and manage its variants." />

            <ProductGroupStep1Combined
                sharedInfo={sharedInfo}
                setSharedInfo={setSharedInfo}
                variants={variants}
                setVariants={setVariants}
                groupImageFiles={groupImageFiles}
                setGroupImageFiles={setGroupImageFiles}
                existingGroupImages={existingGroupImages}
                onRemoveExistingGroupImage={(idx) => setExistingGroupImages(prev => prev.filter((_, i) => i !== idx))}
                onNext={handleSave}
                onCancel={() => navigate('/dashboard/admin/allproducts')}
                isEditMode={true}
                loading={loading}
            />
        </div>
    );
}

export default function UpdateProduct() {
    const axiosPublic = useAxiosPublic();
    const [mainCategories] = useMainCategories();
    const [categories] = useCategories();
    const [subCategories] = useSubCategories();
    const { pname } = useParams();
    const navigate = useNavigate();

    // Form state
    const [formData, setFormData] = useState({
        name: '',
        mainCategory: '',
        category: '',
        subCategory: '',
        price: 0,
        cost: 0,
        quantity: 0,
        discount: 0,
        description: '',
        details: ''
    });

    const [productId, setProductId] = useState('');
    const [existingImages, setExistingImages] = useState([]);
    const [newImages, setNewImages] = useState([]);
    const [imagePreviews, setImagePreviews] = useState([]);
    const [loading, setLoading] = useState(false);
    const [fetchLoading, setFetchLoading] = useState(true);

    // Product group detection
    const [isProductGroup, setIsProductGroup] = useState(false);
    const [groupData, setGroupData] = useState(null);

    // Filter categories based on selected main category
    const filteredCategories = useMemo(() => {
        return categories?.filter(cat => cat?.mainCategory === formData.mainCategory) || [];
    }, [categories, formData.mainCategory]);

    // Filter subcategories based on selected category
    const filteredSubCategories = useMemo(() => {
        return subCategories?.filter(sub => sub?.category === formData.category) || [];
    }, [subCategories, formData.category]);

    // Fetch product data
    useEffect(() => {
        const fetchProductData = async () => {
            try {
                setFetchLoading(true);
                const response = await axiosPublic.get(`/products/${pname}`);
                const product = response.data;

                // Check if product is part of a group
                if (product.productGroupId) {
                    // Fetch full group data - no need to redirect, just load the group editor
                    const groupResponse = await axiosPublic.get(`/products/group/${product.productGroupId}`);
                    setIsProductGroup(true);
                    setGroupData(groupResponse.data);
                    setProductId(product._id);
                } else {
                    // Standalone product - use existing form
                    setIsProductGroup(false);
                    setFormData({
                        name: product?.name || '',
                        mainCategory: product?.mainCategory || '',
                        category: product?.category || '',
                        subCategory: product?.subCategory || '',
                        price: product?.price || 0,
                        cost: product?.cost || 0,
                        quantity: product?.quantity || 0,
                        discount: product?.discount || 0,
                        description: product?.description || '',
                        details: product?.details || ''
                    });

                    setProductId(product?._id);
                    setExistingImages(product?.images || []);
                }
            } catch (error) {
                console.error('Failed to fetch product:', error);
                toast.error('Failed to load product data');
            } finally {
                setFetchLoading(false);
            }
        };

        fetchProductData();
    }, [pname, axiosPublic, navigate]);

    const handleChange = (field, value) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleNewImageChange = (e) => {
        const files = Array.from(e.target.files);
        setNewImages(prev => [...prev, ...files]);

        // Create previews
        const previews = files.map(file => URL.createObjectURL(file));
        setImagePreviews(prev => [...prev, ...previews]);
    };

    const handleRemoveExistingImage = (index) => {
        setExistingImages(prev => prev.filter((_, i) => i !== index));
    };

    const handleRemoveNewImage = (index) => {
        setNewImages(prev => prev.filter((_, i) => i !== index));
        setImagePreviews(prev => prev.filter((_, i) => i !== index));
    };

    const uploadImage = async (file) => {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await axios.post("/upload", formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });
            return response.data.url;
        } catch (error) {
            console.error('Image upload failed:', error);
            throw new Error('Image upload failed');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            // Upload new images
            const uploadedNewImages = [];
            for (const image of newImages) {
                const imageURL = await uploadImage(image);
                uploadedNewImages.push(imageURL);
            }

            // Combine existing and new images
            const allImages = [...existingImages, ...uploadedNewImages];

            if (allImages.length === 0) {
                toast.error('Please add at least one image');
                setLoading(false);
                return;
            }

            // Create updated product
            const updatedProduct = {
                name: formData.name,
                mainCategory: formData.mainCategory,
                category: formData.category,
                subCategory: formData.subCategory || '',
                price: parseInt(formData.price),
                cost: parseInt(formData.cost),
                quantity: parseInt(formData.quantity),
                discount: parseFloat(formData.discount),
                description: formData.description,
                details: formData.details || '',
                images: allImages
            };

            const response = await axiosPublic.patch(`/updateProduct/${productId}`, updatedProduct);

            if (response?.data?.modifiedCount > 0) {
                toast.success('Product Updated Successfully!');
                navigate('/dashboard/admin/allproducts');
            } else {
                toast('No changes were made to the product');
            }
        } catch (error) {
            console.error('Error updating product:', error);
            toast.error(error.response?.data?.message || 'An error occurred while updating the product');
        } finally {
            setLoading(false);
        }
    };

    if (fetchLoading) return <Spinner />;

    return (
        <div className="py-5">
            <Helmet>
                <title>All About Craft BD | Update Product</title>
            </Helmet>

            {isProductGroup ? (
                /* Product Group Edit Form */
                <ProductGroupEditForm
                    groupData={groupData}
                    navigate={navigate}
                    axiosPublic={axiosPublic}
                />
            ) : (
                /* Standalone Product Edit Form */
                <form onSubmit={handleSubmit} className="card mx-auto max-w-5xl space-y-6 p-4 md:p-6">
                    <div>
                        <h3 className="text-2xl font-bold mb-4">Update Product</h3>
                        <p className="text-ink/60 mb-6">
                            Update product information. For products with variants, edit them individually.
                        </p>
                    </div>

                    {/* Product Name */}
                    <div>
                        <label className="label">
                            Product Name <span className="text-red-600">*</span>
                        </label>
                        <input
                            type="text"
                            className="field"
                            value={formData.name}
                            onChange={(e) => handleChange('name', e.target.value)}
                            required
                            placeholder="Enter product name"
                        />
                    </div>

                    {/* Categories */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div>
                            <label className="label">
                                Main Category <span className="text-red-600">*</span>
                            </label>
                            <select
                                className="field"
                                value={formData.mainCategory}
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

                        <div>
                            <label className="label">
                                Category <span className="text-red-600">*</span>
                            </label>
                            <select
                                className="field"
                                value={formData.category}
                                onChange={(e) => {
                                    handleChange('category', e.target.value);
                                    handleChange('subCategory', '');
                                }}
                                required
                                disabled={!formData.mainCategory}
                            >
                                <option value="">Select Category</option>
                                {filteredCategories?.map((category, idx) => (
                                    <option key={idx} value={category?.name}>
                                        {category?.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="label">
                                Sub Category <span className="text-ink/60">(Optional)</span>
                            </label>
                            <select
                                className="field"
                                value={formData.subCategory}
                                onChange={(e) => handleChange('subCategory', e.target.value)}
                                disabled={!formData.category}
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

                    {/* Pricing */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div>
                            <label className="label">
                                Price (৳) <span className="text-red-600">*</span>
                            </label>
                            <input
                                type="number"
                                inputMode="numeric"
                                className="field"
                                value={formData.price}
                                onChange={(e) => handleChange('price', e.target.value)}
                                required
                                min="0"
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
                                value={formData.cost}
                                onChange={(e) => handleChange('cost', e.target.value)}
                                required
                                min="0"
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
                                value={formData.quantity}
                                onChange={(e) => handleChange('quantity', e.target.value)}
                                required
                                min="0"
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
                                value={formData.discount}
                                onChange={(e) => handleChange('discount', e.target.value)}
                                min="0"
                                max="100"
                            />
                        </div>
                    </div>

                    {/* Profit Margin Display */}
                    {formData.price > 0 && formData.cost > 0 && (
                        <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl">
                            <p className="text-sm text-emerald-700">
                                Profit Margin: <strong>{((formData.price - formData.cost) / formData.price * 100).toFixed(1)}%</strong> (৳{formData.price - formData.cost} per unit)
                            </p>
                        </div>
                    )}

                    {/* Existing Images */}
                    {existingImages.length > 0 && (
                        <div>
                            <label className="label">
                                Current Images ({existingImages.length})
                            </label>
                            <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
                                {existingImages.map((image, idx) => (
                                    <div key={idx} className="relative group">
                                        <img
                                            src={image}
                                            alt={`Existing ${idx + 1}`}
                                            className="w-full h-20 object-cover rounded-xl border border-ink/15"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveExistingImage(idx)}
                                            className="photo-x"
                                            aria-label="Remove image"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* New Images */}
                    <div>
                        <label className="label">
                            Add New Images
                        </label>

                        {imagePreviews.length > 0 && (
                            <div className="grid grid-cols-3 md:grid-cols-5 gap-2 mb-3">
                                {imagePreviews.map((preview, idx) => (
                                    <div key={idx} className="relative group">
                                        <img
                                            src={preview}
                                            alt={`New ${idx + 1}`}
                                            className="w-full h-20 object-cover rounded-xl border border-ink/15"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveNewImage(idx)}
                                            className="photo-x"
                                            aria-label="Remove image"
                                        >
                                            ×
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Upload Button with Dashed Border */}
                        <label className="drop">
                            <FaImage className="text-ink/60" />
                            <span className="text-sm text-ink/60">
                                {imagePreviews.length > 0 ? 'Add More Images' : 'Upload Images'}
                            </span>
                            <input
                                type="file"
                                className="sr-only"
                                accept="image/*"
                                multiple
                                onChange={handleNewImageChange}
                            />
                        </label>
                        <p className="text-sm text-ink/60 mt-1">
                            Upload additional images or replace existing ones.
                        </p>
                    </div>

                    {/* Description */}
                    <div>
                        <label className="label">
                            Description <span className="text-red-600">*</span>
                        </label>
                        <textarea
                            className="field py-2"
                            rows={4}
                            value={formData.description}
                            onChange={(e) => handleChange('description', e.target.value)}
                            required
                            placeholder="Enter a brief description of the product"
                        />
                    </div>

                    {/* Details */}
                    <div>
                        <label className="label">
                            Detailed Information <span className="text-ink/60">(Optional)</span>
                        </label>
                        <JoditEditor
                            value={formData.details}
                            onBlur={(newContent) => handleChange('details', newContent)}
                            tabIndex={1}
                            onChange={() => { }}
                        />
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap justify-between gap-2 border-t border-ink/10 pt-4">
                        <button
                            type="button"
                            onClick={() => navigate('/dashboard/admin/allproducts')}
                            className="btn-line"
                            disabled={loading}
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
                                    Updating...
                                </>
                            ) : (
                                'Update Product'
                            )}
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
}
