// The shopper's own screens: profile, reviews, orders, sign-up, and a wrong address.
import { ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

test.beforeEach(async ({ request }) => resetShop(request));

test("saves the profile that checkout fills in", async ({ page, request }) => {
  await page.goto("/dashboard/editprofile");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeDisabled();
  await page.getByLabel("Mobile number").fill("123");
  await page.getByLabel("Delivery address").fill("House 9, Sylhet");
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Bangladeshi mobile number");
  await page.getByLabel("Mobile number").fill("01812 345678");
  await save.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const me = await api(request, "GET", `/users/${ALICE}`, ALICE);
  expect([me.name, me.phone, me.location]).toEqual(["Alice", "01812345678", "House 9, Sylhet"]);
});

test("rates a product from a star and follows an order", async ({ page, request }) => {
  const resin = await productNamed(request, "UV Resin");
  await page.goto(`/products/${resin._id}`);
  await page.getByRole("button", { name: "Rate 4 out of 5" }).click();
  const sheet = page.getByRole("dialog", { name: "Your review" });
  await sheet.getByRole("textbox", { name: "Your review" }).fill("Very clear.");
  await sheet.getByRole("button", { name: "Send review" }).click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(page.getByText("Very clear.")).toBeVisible();
  expect((await api(request, "GET", `/reviews/${resin._id}`))[0].rating).toBe(4);

  await api(request, "POST", `/singleOrder/${ALICE}`, ALICE, { name: "Alice", phone: "01712345678", address: "House 1, Dhaka", deliveryFee: 80, items: [{ productId: resin._id, orderedQuantity: 1 }] });
  await page.goto("/dashboard/purchase");
  const order = page.locator("article");
  await expect(order).toContainText("৳508");
  await order.getByText("Items and delivery").click();
  await expect(order.getByText("House 1, Dhaka")).toBeVisible();
  await alive(page);
});

test.describe("signed out", () => {
  test.use({ as: "" });
  test("creates an account, with the password shown on request", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Name").fill("Nila");
    await page.getByLabel("Email").fill("Nila@shop.test");
    const password = page.getByLabel("Password");
    await password.fill("123");
    await page.getByRole("button", { name: "Show" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("alert")).toContainText("at least 6");
    await password.fill("123456");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/$/);
  });
  test("is told when an address leads nowhere", async ({ page }) => {
    await page.goto("/nowhere");
    await expect(page.getByText("There is no page here")).toBeVisible();
  });
});
