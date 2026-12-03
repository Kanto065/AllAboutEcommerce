// The manager's side of the site: dashboard figures, its own menu, quick edits, search, and "View shop".
import { ADMIN, ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

test.beforeEach(async ({ request }) => resetShop(request));

const buy = async (request, name, orderedQuantity) => api(request, "POST", `/singleOrder/${ALICE}`, ALICE, { name: "Alice", phone: "01712345678", address: "House 1, Dhaka", deliveryFee: 80, items: [{ productId: (await productNamed(request, name))._id, orderedQuantity }] });
const figure = (page, label) => page.locator("dl > div").filter({ has: page.getByText(label, { exact: true }) }).locator("dd").first();
const todo = (page, label) => page.getByRole("link", { name: new RegExp(label) });

test.describe("signing in as the manager", () => {
  test.use({ as: "" });
  test("lands on the dashboard, without the shop around it", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(ADMIN);
    await page.getByLabel("Password").fill("not-checked-here");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/Admin$/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeAttached();
    await expect(page.getByRole("banner").getByText("Manager", { exact: true })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Shop notice" })).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.getByRole("banner").getByRole("link", { name: "Resin Art" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Get the app" })).toHaveCount(0);
  });
});

test.describe("the manager", () => {
  test.use({ as: ADMIN });

  test("sees what needs doing and what sold, and the figures follow an order to delivered", async ({ page, request }) => {
    await buy(request, "UV Resin", 2); // 2 x 428 (450 less 5%), cost 300
    await page.goto("/dashboard/Admin");
    await expect(figure(page, "Orders placed value")).toHaveText("৳856");
    await expect(figure(page, "Delivered sales")).toHaveText("৳0");
    await expect(figure(page, "Delivery fees")).toHaveText("৳80");
    await expect(todo(page, "New orders to confirm")).toContainText("1");
    await expect(todo(page, "Products with sold out items")).toContainText("1");
    await expect(todo(page, "Products running low")).toContainText("2");
    await alive(page);

    await todo(page, "New orders to confirm").click();
    await expect(page).toHaveURL(/orders\?status=pending$/);
    await page.getByRole("button", { name: "Confirm order" }).click();
    await page.getByRole("button", { name: "Confirm without courier" }).click();
    await page.getByRole("button", { name: /^All \d/ }).click();
    for (const step of ["Send out", "Mark delivered"]) await page.getByRole("button", { name: step }).click();
    await expect(page.locator("article").getByText("Delivered", { exact: true })).toBeVisible();

    await page.goto("/dashboard/Admin?period=7d");
    await expect(figure(page, "Delivered sales")).toHaveText("৳856");
    await expect(figure(page, "Average order")).toHaveText("৳856");
    await expect(figure(page, "Estimated profit")).toHaveText("৳256");
    await expect(page.getByText("Numbers by day")).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "UV Resin" })).toContainText("2 sold");
    await alive(page);

    await todo(page, "Products running low").click();
    await expect(page.getByRole("listitem", { name: "Gold Leaf", exact: true })).toBeVisible();
    await expect(page.getByRole("listitem", { name: "UV Resin", exact: true })).toHaveCount(0);
  });

  test("restocks and reprices from the list, and finds things from the top bar", async ({ page, request }) => {
    await page.goto("/dashboard/Admin");
    await page.getByRole("searchbox", { name: "Find a product to update" }).fill("uv");
    await page.getByRole("button", { name: "Update stock" }).click();
    await expect(page.getByRole("link", { name: "Stock and prices of Alcohol Ink" })).toHaveCount(0); // the search shows UV Resin only
    await page.getByRole("button", { name: "Stock and price of UV Resin" }).click();
    const sheet = page.getByRole("dialog", { name: "Stock and price" });
    await sheet.getByRole("spinbutton", { name: "Stock count" }).fill("19");
    await sheet.getByRole("button", { name: "One more in stock" }).click();
    await sheet.getByRole("spinbutton", { name: "Price ৳" }).fill("500");
    await buy(request, "UV Resin", 1); // a sale while the sheet is open
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await expect(sheet.getByRole("alert")).toContainText("Stock changed");
    await expect(sheet.getByRole("spinbutton", { name: "Stock count" })).toHaveValue("9");
    await sheet.getByRole("spinbutton", { name: "Stock count" }).fill("20");
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator("dialog")).toHaveCount(0);
    const saved = await productNamed(request, "UV Resin");
    expect([saved.quantity, saved.price]).toEqual([20, 500]);

    const [order] = await api(request, "GET", `/orders/${ADMIN}`, ADMIN);
    await page.getByRole("button", { name: "Search products and orders" }).click();
    await page.getByRole("searchbox", { name: "Search products and orders" }).fill(order.orderId);
    await page.getByRole("link", { name: new RegExp(order.orderId) }).click();
    await expect(page).toHaveURL(new RegExp(`orders\\?q=${order.orderId}$`));
    await expect(page.locator("article")).toHaveCount(1);
  });

  test("has its own menu, can look at the shop and come back", async ({ page, isMobile }) => {
    await page.goto("/dashboard/Admin");
    const menu = page.getByRole("navigation", { name: isMobile ? "Manager menu" : "Manager", exact: true });
    const openMenu = async () => isMobile && page.getByRole("button", { name: "Open menu" }).click();
    if (isMobile) {
      const bar = page.getByRole("navigation", { name: "App" });
      await expect(bar.getByRole("listitem")).toHaveText([/Dashboard/, /Orders/, /Products/, /More/]);
      await bar.getByRole("button", { name: "More" }).click();
      await expect(menu).toBeVisible();
      await page.getByRole("button", { name: "Close menu" }).click();
      await expect(page.locator("dialog")).toHaveCount(0);
    }
    for (const [name, title] of [["Orders", "Orders"], ["Products", "Products"], ["Featured", "Featured"], ["Banners & notice", "Banners & notice"], ["Users", "Users"]]) {
      await openMenu();
      await menu.getByRole("link", { name: new RegExp(`^${name}( \\d+)?$`) }).click();
      await expect(page.getByRole("banner").getByText(title, { exact: true })).toBeVisible();
      await alive(page);
    }
    await openMenu();
    await menu.getByText("Categories", { exact: true }).first().click(); // the group opens to its three screens
    await menu.getByRole("link", { name: "Sub categories" }).click();
    await expect(page).toHaveURL(/allsubcategories$/);

    await openMenu();
    await menu.getByRole("link", { name: "View shop" }).click();
    await expect(page.getByRole("complementary", { name: "Shop notice" })).toBeVisible();
    await alive(page);
    await page.getByRole("link", { name: "Back to manager" }).click();
    await expect(page).toHaveURL(/\/dashboard\/Admin$/);
  });
});

test("a shopper never sees the manager's side", async ({ page }) => {
  await page.goto("/dashboard/Admin");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("link", { name: "Back to manager" })).toHaveCount(0);
});

test.describe("the product list", () => {
  test.use({ as: ADMIN });
  test("has an edit button on every row, with or without options", async ({ page }) => {
    await page.goto("/dashboard/Admin/allProducts");
    await expect(page.getByRole("button", { name: "Stock and price of UV Resin" })).toBeVisible();
    await page.getByRole("link", { name: "Stock and prices of Alcohol Ink" }).click();
    await expect(page).toHaveURL(/allProducts\/group\/grp-ink$/);
  });
});
