import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ADMIN, ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

const sharp = createRequire(fileURLToPath(new URL("../../backend/package.json", import.meta.url)))("sharp");
const photo = async (name, background) => ({ name, mimeType: "image/png", buffer: await sharp({ create: { width: 500, height: 500, channels: 3, background } }).png().toBuffer() });
const DELIVERY = { name: "Alice", phone: "01712345678", address: "House 1, Dhaka", deliveryFee: 80 };
const buy = (request, productId, orderedQuantity) => api(request, "POST", `/singleOrder/${ALICE}`, ALICE, { ...DELIVERY, items: [{ productId, orderedQuantity }] });

test.use({ as: ADMIN });
test.beforeEach(async ({ request }) => resetShop(request));

const openInk = async (page) => {
  await page.goto("/dashboard/Admin/allProducts");
  await page.getByRole("link", { name: "Edit Alcohol Ink" }).click();
  await expect(page.getByRole("heading", { name: "Edit product" })).toBeVisible();
};
const option = (page, name) => page.getByRole("listitem", { name, exact: true });
const save = (page) => page.getByRole("button", { name: "Save", exact: true });

test("restocks, adds an option from a photo, and the shopper sees both", async ({ page, browser }) => {
  await openInk(page);
  await expect(save(page)).toBeDisabled();
  await option(page, "Alcohol Ink Pink").getByRole("textbox", { name: "Name" }).waitFor();
  await option(page, "Alcohol Ink Pink").getByRole("spinbutton", { name: /Stock count/ }).fill("5");
  await option(page, "Alcohol Ink Pink").getByRole("button", { name: "One more in stock" }).click();
  await page.locator("label").filter({ hasText: "Add photos" }).locator("input[type=file]").setInputFiles([await photo("Alcohol Ink Gold.png", "#c9a227"), await photo("IMG_2041.png", "#222222")]);
  const gold = option(page, "Alcohol Ink Gold");
  await expect(gold).toBeVisible();
  await expect(gold.getByRole("spinbutton", { name: "Price ৳" })).toHaveValue("85"); // from the defaults
  await expect(option(page, "new option")).toBeVisible(); // a camera file name is not used as a name

  // incomplete new options are pointed out and nothing is sent
  await save(page).click();
  await expect(page.getByRole("alert")).toContainText("Stock must be a whole number");
  await gold.getByRole("spinbutton", { name: /Stock count/ }).fill("3");
  await option(page, "new option").getByRole("button", { name: "Remove new option" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await alive(page);

  // leaving with unsaved work asks first
  await page.locator("form").getByRole("link", { name: "All products" }).click();
  const leave = page.getByRole("dialog", { name: "Leave without saving?" });
  await leave.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByRole("heading", { name: "Edit product" })).toBeVisible();

  await save(page).click();
  await expect(page).toHaveURL(/\/dashboard\/Admin\/allProducts$/);
  await expect(page.getByRole("listitem", { name: "Alcohol Ink", exact: true })).toContainText("5 options");

  const shopper = await browser.newContext(test.info().project.use);
  await shopper.route((url) => url.hostname !== "127.0.0.1", (route) => route.abort());
  const view = await shopper.newPage();
  const errors = [];
  view.on("pageerror", (e) => errors.push(e.message));
  await view.goto(`/products/${(await productNamed(page.request, "Alcohol Ink Red"))._id}`);
  await expect(view.getByRole("button", { name: "Add Gold", exact: true })).toBeEnabled();
  await expect(view.getByRole("button", { name: "Add Pink", exact: true })).toBeEnabled();
  await alive(view);
  expect(errors).toEqual([]);
  await shopper.close();
});

test("a sale made while the editor is open is never overwritten", async ({ page, request }) => {
  await openInk(page);
  const red = option(page, "Alcohol Ink Red");
  await red.getByRole("spinbutton", { name: /Stock count/ }).fill("40");
  await buy(request, (await productNamed(request, "Alcohol Ink Red"))._id, 2);
  await save(page).click();
  await expect(page.getByRole("alert")).toContainText("changed while you were editing");
  await expect(red.getByRole("spinbutton", { name: /Stock count/ })).toHaveValue("3");
  await expect(red).toContainText("it is now 3");
  expect((await productNamed(request, "Alcohol Ink Red")).quantity).toBe(3);
  await red.getByRole("spinbutton", { name: /Stock count/ }).fill("20");
  await save(page).click();
  await expect(page).toHaveURL(/\/dashboard\/Admin\/allProducts$/);
  expect((await productNamed(request, "Alcohol Ink Red")).quantity).toBe(20);
});

test("sizes, removal and moving a product in are saved together", async ({ page, request }) => {
  await openInk(page);
  const green = option(page, "Alcohol Ink Green");
  await green.getByRole("button", { name: "Copy for another size" }).click();
  const copy = page.getByRole("listitem", { name: "Alcohol Ink Green", exact: true }).nth(1);
  await copy.getByLabel("Size / group", { exact: true }).fill("50ml");
  const sized = option(page, "Alcohol Ink Green 50ml");
  await sized.getByRole("spinbutton", { name: /Stock count/ }).fill("2");
  await sized.getByRole("spinbutton", { name: "Price ৳" }).fill("140");
  await page.getByRole("button", { name: "Remove Alcohol Ink Pink" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Remove Alcohol Ink Blue" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Make separate product" }).click();
  await page.getByRole("button", { name: /Move in/ }).click();
  await page.getByRole("dialog", { name: "Move a product in" }).getByRole("button", { name: /Gold Leaf/ }).click();
  await alive(page);
  await save(page).click();
  await expect(page).toHaveURL(/\/dashboard\/Admin\/allProducts$/);

  expect(await productNamed(request, "Alcohol Ink Pink")).toBeUndefined();
  expect((await productNamed(request, "Alcohol Ink Blue")).productGroupId).toBeUndefined();
  expect((await productNamed(request, "Gold Leaf")).productGroupId).toBe("grp-ink");
  const added = await productNamed(request, "Alcohol Ink Green 50ml");
  expect([added.price, added.quantity, added.variantAttributes.group]).toEqual([140, 2, "50ml"]);
});

test("creates a product with options and deletes it whole", async ({ page, request }) => {
  await page.goto("/dashboard/Admin/allProducts");
  await page.getByRole("link", { name: "Add with options" }).click();
  await page.getByRole("textbox", { name: "Product name" }).fill("Mica Powder");
  await page.getByRole("button", { name: /^Main category/ }).click();
  await page.getByRole("dialog", { name: "Main category" }).getByRole("button", { name: "Resin Art" }).click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.getByRole("spinbutton", { name: "Default price ৳" }).fill("70");
  await page.locator("label").filter({ hasText: "Add photos" }).locator("input[type=file]").setInputFiles([await photo("White.png", "#eeeeee"), await photo("Black.png", "#111111")]);
  await option(page, "White").getByRole("spinbutton", { name: /Stock count/ }).fill("4");
  await option(page, "Black").getByRole("spinbutton", { name: /Stock count/ }).fill("0");
  await save(page).click();
  const row = page.getByRole("listitem", { name: "Mica Powder", exact: true });
  await expect(row).toContainText("2 options");
  await expect(row).toContainText("4 in stock");
  await expect(row).toContainText("1 sold out");
  await row.getByRole("button", { name: "Delete Mica Powder" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete product" }).click();
  await expect(row).toHaveCount(0);
  expect(await productNamed(request, "White")).toBeUndefined();
});

test("moves an order through to delivered", async ({ page, request }) => {
  await buy(request, (await productNamed(request, "Gold Leaf"))._id, 1);
  await page.goto("/dashboard/Admin/orders");
  const order = page.locator("article").filter({ hasText: "Gold Leaf" });
  await order.getByRole("button", { name: "Confirm order" }).click();
  await page.getByRole("button", { name: "Confirm without courier" }).click();
  for (const step of ["Send out", "Mark delivered"]) await order.getByRole("button", { name: step }).click();
  await expect(order.getByText("Delivered", { exact: true })).toBeVisible();
  const [saved] = await api(request, "GET", `/soldItems/${ALICE}`, ALICE);
  expect(saved.status).toBe("delivered");
});

test("a step can be undone from the notice and from the order", async ({ page, request }) => {
  await resetShop(request);
  const gold = await productNamed(request, "Gold Leaf");
  await api(request, "POST", "/singleOrder/alice@shop.test", "alice@shop.test", { name: "Alice", phone: "01712345678", address: "House 1, Road 2, Dhaka", deliveryFee: 80, items: [{ productId: gold._id, orderedQuantity: 1 }] });
  const status = async () => (await api(request, "GET", "/orders/" + ADMIN, ADMIN))[0].status;
  const [order] = await api(request, "GET", "/orders/" + ADMIN, ADMIN);
  await api(request, "PATCH", "/updateorder/" + order._id, ADMIN, { status: "confirmed" });
  await page.goto("/dashboard/Admin/orders");
  await page.getByRole("button", { name: "Send out" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(status).toBe("confirmed");
  await page.getByRole("button", { name: /^Open order/ }).click();
  await page.getByRole("button", { name: "Move back to Order placed" }).click();
  await page.getByRole("button", { name: "Move back", exact: true }).click();
  await expect.poll(status).toBe("pending");
});
