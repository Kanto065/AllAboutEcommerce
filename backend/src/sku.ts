export const generateSlug = (text: string): string =>
  text.toLowerCase().trim().replace(/\s+/g, "-").replace(/[^\w-]+/g, "").replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");

/** CATEGORY-TIMESTAMP-INDEX, e.g. RESIN-ART-1737880800000-1 */
export const generateSKU = (mainCategory: string, timestamp: number, index: number): string =>
  `${generateSlug(mainCategory).toUpperCase()}-${timestamp}-${index}`;

export const generateProductGroupId = (): string => `grp-${Date.now()}`;
