// The cart as a shopper meets it when the shop has moved on: grouped options, short and sold out lines, empty.
import { ADMIN, ALICE, api, expect, productNamed, resetShop, test } from "./test.js";

test.beforeEach(async ({ request }) => resetShop(request));

const add = async (request, name, quantity) => api(request, "POST", "/cart", ALICE, { email: ALICE, productId: (await productNamed(request, name))._id, quantity });
const restock = async (request, name, quantity) => {
  const p = await productNamed(request, name);
  await api(request, "PATCH", `/updateProduct/${p._id}`, ADMIN, { quantity, stockSeen: p.quantity });
};

test("groups options, holds checkout until short and sold out lines are fixed", async ({ page, request }) => {
  await add(request, "Alcohol Ink Red", 2);
  await add(request, "Alcohol Ink Blue", 1);
  await add(request, "Gold Leaf", 3);
  await add(request, "UV Resin", 1);
  await restock(request, "Gold Leaf", 1);
  await restock(request, "UV Resin", 0);
  await page.goto("/dashboard/cart");
  const ink = page.getByRole("region", { name: "Alcohol Ink" });
  await expect(ink.getByRole("listitem")).toHaveText([/Red.*৳154/, /Blue.*৳77/]);
  const checkout = page.getByRole("button", { name: "Checkout", exact: true });
  await expect(checkout).toBeDisabled();
  await page.getByRole("button", { name: "Only 1 left. Use 1" }).click();
  await page.getByRole("button", { name: "Remove UV Resin", exact: true }).click();
  await expect(checkout).toBeEnabled();
});

test("an empty cart offers what was saved for later", async ({ page, request }) => {
  await api(request, "POST", "/wishlist", ALICE, { email: ALICE, productId: (await productNamed(request, "Gold Leaf"))._id });
  await page.goto("/dashboard/cart");
  await expect(page.getByText("Your cart is empty")).toBeVisible();
  await page.getByRole("button", { name: "Add Gold Leaf to cart" }).click();
  await expect(page.getByRole("button", { name: "Remove Gold Leaf", exact: true })).toBeVisible();
});
