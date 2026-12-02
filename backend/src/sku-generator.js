/**
 * SKU Generator Utility
 * Generates unique SKU codes for products
 * Format: CATEGORY-TIMESTAMP-INDEX
 * Example: RESIN-ART-1737880800000-1
 */

/**
 * Generate a slug from a string (for category names)
 * @param {string} text - Text to convert to slug
 * @returns {string} - Slugified text
 */
const generateSlug = (text) => {
    return text
        .toString()
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-')        // Replace spaces with -
        .replace(/[^\w\-]+/g, '')    // Remove all non-word chars
        .replace(/\-\-+/g, '-')      // Replace multiple - with single -
        .replace(/^-+/, '')          // Trim - from start of text
        .replace(/-+$/, '');         // Trim - from end of text
};

/**
 * Generate SKU for a product
 * @param {string} mainCategory - Main category name
 * @param {number} timestamp - Timestamp for group ID
 * @param {number} index - Index of variant in group (1-based)
 * @returns {string} - Generated SKU
 */
const generateSKU = (mainCategory, timestamp, index) => {
    const categorySlug = generateSlug(mainCategory).toUpperCase();
    return `${categorySlug}-${timestamp}-${index}`;
};

/**
 * Generate product group ID
 * @returns {string} - Generated group ID
 */
const generateProductGroupId = () => {
    return `grp-${Date.now()}`;
};

/**
 * Generate product slug from name
 * @param {string} name - Product name
 * @returns {string} - URL-friendly slug
 */
const generateProductSlug = (name) => {
    return generateSlug(name);
};

module.exports = {
    generateSKU,
    generateProductGroupId,
    generateProductSlug,
    generateSlug
};
