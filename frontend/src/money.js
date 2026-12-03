// The shop's money rules. backend/src/money.ts follows the same ones; the backend tests compare the two.
export const DELIVERY_AREAS = [{ fee: 80, label: "Inside Dhaka" }, { fee: 150, label: "Outside Dhaka" }];

// one unit after discount, in whole taka, so every line and total adds up
export const finalPrice = (p) => Math.round((Number(p?.price || 0) * (100 - Number(p?.discount || 0))) / 100);
export const money = (n) => `৳${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
