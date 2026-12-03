import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import ProductGroupStep1Combined from '../../../Components/Admin/ProductGroupStep1Combined';
import ProductGroupStep3 from '../../../Components/Admin/ProductGroupStep3';
import { ask } from '../../../Components/Dialog';

export default function AddProductGroup({ setAdd, setReload }) {
    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    // Shared information (applies to all variants)
    const [sharedInfo, setSharedInfo] = useState({
        productGroupName: '',
        mainCategory: '',
        category: '',
        subCategory: '',
        description: '',
        details: '',
        groupImages: []
    });

    // Group image files (before upload)
    const [groupImageFiles, setGroupImageFiles] = useState([]);

    // Variants (individual products)
    const [variants, setVariants] = useState([
        {
            name: '',
            price: 0,
            cost: 0,
            quantity: 0,
            discount: 0,
            images: [],
            variantAttributes: {}
        }
    ]);

    const handleNext = () => {
        if (currentStep < 2) {
            setCurrentStep(currentStep + 1);
        }
    };

    const handleBack = () => {
        if (currentStep > 1) {
            setCurrentStep(currentStep - 1);
        }
    };

    const handleCancel = async () => {
        if (await ask({ title: 'Discard this product?', text: 'All unsaved changes will be lost.', ok: 'Discard', cancel: 'Keep editing', danger: true })) {
            setAdd(false);
        }
    };

    return (
        <div className="py-5">
            <Helmet>
                <title>All About Craft BD | Add Product Group</title>
            </Helmet>

            {/* Header */}
            <div className="text-center mb-8">
                <h2 className="section-title">Create Product Group</h2>
                <p className="text-ink/60">Add products with multiple variants</p>
            </div>

            {/* Progress Indicator */}
            <div className="max-w-2xl mx-auto mb-8">
                <div className="flex items-center justify-between">
                    {/* Step 1 */}
                    <div className="flex flex-col items-center flex-1">
                        <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${currentStep >= 1
                                ? 'bg-wine text-white'
                                : 'bg-ink/10 text-ink/60'
                                }`}
                        >
                            1
                        </div>
                        <span className="text-xs mt-2 text-center">Product Info + Variants</span>
                    </div>

                    {/* Line */}
                    <div
                        className={`flex-1 h-1 ${currentStep >= 2 ? 'bg-wine' : 'bg-ink/10'
                            }`}
                    ></div>

                    {/* Step 2 */}
                    <div className="flex flex-col items-center flex-1">
                        <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${currentStep >= 2
                                ? 'bg-wine text-white'
                                : 'bg-ink/10 text-ink/60'
                                }`}
                        >
                            2
                        </div>
                        <span className="text-xs mt-2 text-center">Review & Publish</span>
                    </div>
                </div>
            </div>

            {/* Step Content */}
            <div className="max-w-5xl mx-auto">
                {currentStep === 1 && (
                    <ProductGroupStep1Combined
                        sharedInfo={sharedInfo}
                        setSharedInfo={setSharedInfo}
                        groupImageFiles={groupImageFiles}
                        setGroupImageFiles={setGroupImageFiles}
                        variants={variants}
                        setVariants={setVariants}
                        onNext={handleNext}
                        onCancel={handleCancel}
                    />
                )}

                {currentStep === 2 && (
                    <ProductGroupStep3
                        sharedInfo={sharedInfo}
                        groupImageFiles={groupImageFiles}
                        variants={variants}
                        onBack={handleBack}
                        onCancel={handleCancel}
                        setAdd={setAdd}
                        setReload={setReload}
                        loading={loading}
                        setLoading={setLoading}
                        message={message}
                        setMessage={setMessage}
                    />
                )}
            </div>
        </div>
    );
}
