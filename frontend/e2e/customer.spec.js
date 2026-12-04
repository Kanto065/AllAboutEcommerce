import { ADMIN, ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

test.describe.configure({ mode: "serial" }); // one shopper, one story: each step builds on the last
test.beforeAll(async ({ request }) => resetShop(request));

const line = (page, name) => page.getByRole("listitem").filter({ has: page.getByRole("button", { name: `Remove ${name}`, exact: true }) });
const sum = (page, label) => page.locator("dl > div").filter({ hasText: label }).locator("dd");
const bottom = (page) => page.locator(".buy-bar > button.btn-wine");

async function fillDelivery(page, phone) {
  await expect(page.getByLabel("Full name")).toHaveValue("Alice"); // the saved profile has arrived
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByLabel("Delivery address").fill("House 1, Road 2, Dhaka");
}

test("adds a single item from its home card and View cart keeps the page alive", async ({ page }) => {
  await page.goto("/");
  await alive(page);
  const card = page.locator("article").filter({ hasText: "Alcohol Ink" }).first();
  await expect(card.getByRole("link", { name: "Choose" })).toBeVisible();
  await expect(card.getByRole("button", { name: /to cart/ })).toHaveCount(0); // several options: nothing is added blind
  await page.getByRole("button", { name: "Add UV Resin to cart" }).click();
  await page.getByRole("button", { name: "View cart" }).click();
  await expect(page).toHaveURL(/\/dashboard\/cart$/);
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await expect(line(page, "UV Resin")).toContainText("৳428"); // 450 less 5% is 427.5: whole taka
  await alive(page);
});

test("searches an option and chooses several with one control each", async ({ page }) => {
  await page.goto("/products");
  await page.getByRole("searchbox", { name: "Search products" }).fill("blue");
  await expect(page.getByText("1 of 4 options match")).toBeVisible();
  await page.getByRole("link", { name: "Alcohol Ink", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Alcohol Ink Blue" })).toBeVisible();
  await alive(page);

  // tapping a photo only shows it
  await page.getByRole("button", { name: "See Red full screen" }).click();
  const preview = page.getByRole("dialog", { name: "Photos" });
  await expect(preview.getByRole("img", { name: "Red" }).first()).toBeVisible();
  await preview.getByRole("button", { name: "Done" }).click();
  await expect(preview).toHaveCount(0);
  await expect(bottom(page)).toHaveText("Nothing chosen yet");
  await expect(bottom(page)).toBeDisabled();

  await expect(page.getByRole("button", { name: "Pink is sold out" })).toBeDisabled();
  await page.getByRole("button", { name: "Add Red", exact: true }).click();
  const red = page.getByRole("group", { name: "Quantity of Red" });
  await red.getByRole("button", { name: "More" }).click();
  await expect(red).toContainText("2");
  await expect(page.getByRole("button", { name: "Add Red", exact: true })).toHaveCount(0); // the button became the stepper

  // keyboard: Add turns into a stepper and keeps the focus, up to the stock and back to Add
  await page.getByRole("button", { name: "Add Blue", exact: true }).focus();
  await page.keyboard.press("Enter");
  const blue = page.getByRole("group", { name: "Quantity of Blue" });
  await expect(blue.getByRole("button", { name: "More" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(blue).toContainText("3");
  await expect(blue.getByRole("button", { name: "More" })).toBeDisabled(); // only 3 in stock
  await blue.getByRole("button", { name: "Less" }).click();
  await blue.getByRole("button", { name: "Less" }).click();
  await blue.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("button", { name: "Add Blue", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add Blue", exact: true }).click();

  for (const button of await red.getByRole("button").all()) {
    const box = await button.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByRole("group", { name: /^Quantity of Red/ })).toHaveCount(1); // no second list of the same thing

  await expect(bottom(page)).toHaveText("Add 3 to cart · ৳231"); // 3 x 77 (85 less 10% is 76.5)
  await bottom(page).click();
  await expect(page.getByText("3 items added")).toBeVisible();
  await page.getByRole("button", { name: "View cart" }).click();
  await expect(page).toHaveURL(/\/dashboard\/cart$/);
  await expect(line(page, "Alcohol Ink Red")).toContainText("৳154");
});

test("size buttons filter the photos and keep what was chosen in each", async ({ page, request }) => {
  await page.goto(`/products/${(await productNamed(request, "Art Resin Clear 500g"))._id}`);
  const sizes = page.getByRole("group", { name: "Size or group" });
  await expect(page.getByRole("button", { name: "Add Clear", exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Add Clear", exact: true }).click();
  await sizes.getByRole("button", { name: "1kg" }).click();
  await page.getByRole("button", { name: "Add Clear", exact: true }).click();
  await expect(sizes.getByRole("button", { name: "500g (1 chosen)" })).toBeVisible();
  await expect(bottom(page)).toHaveText("Add 2 to cart · ৳1,900");
});

test("changes the cart, refuses a bad phone and orders inside Dhaka", async ({ page }) => {
  await page.goto("/dashboard/cart");
  await expect(sum(page, "Items")).toHaveText("৳659"); // 428 + 154 + 77
  await line(page, "Alcohol Ink Red").getByRole("button", { name: "More" }).click();
  await expect(line(page, "Alcohol Ink Red")).toContainText("৳231");
  await expect(sum(page, "Items")).toHaveText("৳736");
  await page.getByRole("button", { name: "Remove UV Resin", exact: true }).click();
  await expect(line(page, "UV Resin")).toHaveCount(0);
  await expect(sum(page, "Items")).toHaveText("৳308");

  // checkout is its own step over the cart; the phone's Back button returns to the cart
  const checkout = page.getByRole("dialog", { name: "Checkout" });
  const open = () => page.getByRole("button", { name: "Checkout", exact: true }).click();
  await open();
  await page.goBack();
  await expect(page.locator("dialog")).toHaveCount(0);
  await open();
  await fillDelivery(page, "12345");
  await expect(sum(checkout, "Delivery")).toHaveText("৳80");
  await expect(sum(checkout, "Total")).toHaveText("৳388");
  await checkout.getByText("Outside Dhaka").click();
  await expect(sum(checkout, "Total")).toHaveText("৳458");
  await expect(checkout.getByRole("button", { name: "Place order" })).toContainText("৳458");
  await checkout.getByText("Inside Dhaka").click();
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page.getByRole("alert")).toContainText("Bangladeshi mobile number");
  await expect(page).toHaveURL(/\/dashboard\/cart$/);

  await page.getByLabel("Mobile number").fill("01712-345678");
  await page.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/dashboard\/purchase$/);
  await expect(page.getByText("Your order is placed")).toBeVisible();
  const order = page.locator("article").first();
  await expect(order).toContainText("Alcohol Ink Red");
  await expect(order.locator("dl > div").filter({ hasText: "Delivery" })).toContainText("৳80");
  await expect(order.locator("dl > div").filter({ hasText: "Total" })).toContainText("৳388");
});

test("buys now outside Dhaka and the stock goes down", async ({ page, request }) => {
  const resin = await productNamed(request, "UV Resin");
  await page.goto(`/products/${resin._id}`);
  await page.getByRole("group", { name: "Quantity", exact: true }).getByRole("button", { name: "More" }).click();
  await expect(bottom(page)).toHaveText("Add 2 to cart · ৳856");
  await page.getByRole("button", { name: "Buy now" }).click();
  const checkout = page.getByRole("dialog", { name: "Checkout" });
  // the address given on the first order was remembered: shown to confirm, and still changeable
  const to = checkout.getByRole("region", { name: "Deliver to" });
  await expect(to).toContainText("House 1, Road 2, Dhaka");
  await expect(checkout.getByLabel("Mobile number")).toBeHidden();
  await to.getByRole("button", { name: "Change" }).click();
  await checkout.getByLabel("Mobile number").fill("+8801712345678");
  await checkout.getByText("Outside Dhaka").click();
  await expect(sum(checkout, "Items")).toHaveText("৳856");
  await expect(sum(checkout, "Delivery")).toHaveText("৳150");
  await expect(sum(checkout, "Total")).toHaveText("৳1,006");
  await checkout.getByRole("button", { name: "Place order" }).click();
  await expect(page).toHaveURL(/\/dashboard\/purchase$/);
  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.locator("article").filter({ hasText: "UV Resin" })).toContainText("৳1,006");

  const stock = async (name) => (await productNamed(request, name)).quantity;
  expect([await stock("Alcohol Ink Red"), await stock("Alcohol Ink Blue"), await stock("UV Resin")]).toEqual([2, 2, 8]);

  await page.goto(`/products/${(await productNamed(request, "Alcohol Ink Red"))._id}`);
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "See Red full screen" }) })).toContainText("2 left");
});

test.describe("signed out", () => {
  test.use({ as: "" });
  test("is asked to sign in before anything goes in the cart", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add Gold Leaf to cart" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("an email with a + in it", () => {
  test.use({ as: "plus+shopper@shop.test" });
  test("still shows its own cart", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add UV Resin to cart" }).click();
    await page.getByRole("button", { name: "View cart" }).click();
    await expect(line(page, "UV Resin")).toBeVisible();
  });
});

test("a delivered order says thanks through a list of its products, and can be ordered again", async ({ page, request }) => {
  await resetShop(request);
  const gold = await productNamed(request, "Gold Leaf");
  const resin = await productNamed(request, "UV Resin");
  await api(request, "POST", "/singleOrder/" + ALICE, ALICE, { name: "Alice", phone: "01712345678", address: "House 1, Road 2, Dhaka", deliveryFee: 80, items: [{ productId: gold._id, orderedQuantity: 2 }, { productId: resin._id, orderedQuantity: 1 }] });
  const [order] = await api(request, "GET", "/orders/" + ADMIN, ADMIN);
  for (const status of ["confirmed", "on the way", "delivered"]) await api(request, "PATCH", "/updateorder/" + order._id, ADMIN, { status });
  await page.goto("/dashboard/purchase");
  await expect(page.locator("a[href='/dashboard/purchase']:visible").first()).toHaveText(/^[^0-9]*$/); // delivered: nothing left to count

  const thanks = page.getByRole("button", { name: "Say thanks!" });
  const sheet = page.getByRole("dialog", { name: "Say thanks!" });
  await thanks.click();
  await expect(sheet.getByRole("link")).toHaveCount(2);
  await sheet.getByRole("link", { name: "Gold Leaf" }).click();
  await expect(page).toHaveURL(/#reviews$/);
  await expect(page.getByRole("heading", { name: "Reviews" })).toBeInViewport();
  await page.goBack(); // one step back is the order list again, with the popup gone
  await expect(page).toHaveURL(/purchase$/);
  await expect(page.locator("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Reorder" }).click();
  await expect(page).toHaveURL(/cart$/);
  const cart = await api(request, "GET", "/cart?email=" + encodeURIComponent(ALICE), ALICE);
  expect(cart.map((l) => [l.name, l.orderedQuantity]).sort()).toEqual([["Gold Leaf", 2], ["UV Resin", 1]]);
});
