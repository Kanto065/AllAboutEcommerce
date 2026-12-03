// The one place the shop's money rules live on the server. frontend/src/money.js follows the same rules and
// test/money.test.ts checks the two never drift apart.
export const DELIVERY_FEES = [80, 150] as const;

/** Price of one unit after discount, in whole taka. Rounding per unit keeps every line and total adding up. */
export const unitPrice = (price: number, discount = 0): number => Math.round((price * (100 - discount)) / 100);

export function orderTotals(items: { price: number; discount?: number; orderedQuantity: number }[], deliveryFee: number) {
  const subtotal = items.reduce((sum, i) => sum + unitPrice(i.price, i.discount) * i.orderedQuantity, 0);
  return { subtotal, total: subtotal + deliveryFee };
}
