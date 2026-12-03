// The manager's editing screens: single products, categories, featured lists, banners, notice and people.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ADMIN, ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

const sharp = createRequire(fileURLToPath(new URL("../../backend/package.json", import.meta.url)))("sharp");
const photo = async (name) => ({ name, mimeType: "image/png", buffer: await sharp({ create: { width: 500, height: 300, channels: 3, background: "#2f8f5b" } }).png().toBuffer() });
const pick = (scope, label) => scope.locator("label").filter({ hasText: label }).locator("input[type=file]");
const gone = (page) => expect(page.locator("dialog")).toHaveCount(0);
const choose = async (page, field, name) => {
  await page.getByRole("button", { name: new RegExp(`^${field}:`) }).click();
  await page.getByRole("dialog", { name: field }).getByRole("button", { name }).click();
  await expect(page.getByRole("dialog", { name: field })).toHaveCount(0);
};

test.use({ as: ADMIN });
test.beforeEach(async ({ request }) => resetShop(request));

test("adds a single product, then edits it without undoing a sale", async ({ page, request }) => {
  await page.goto("/dashboard/Admin/allProducts");
  await page.getByRole("link", { name: "Add product" }).click();
  const add = page.getByRole("button", { name: "Add product", exact: true });
  await page.getByRole("textbox", { name: "Product name" }).fill("Wooden Frame");
  await add.click();
  await expect(page.getByRole("alert")).toContainText("photo");
  await pick(page, "Add photo").setInputFiles(await photo("frame.png"));
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await choose(page, "Main category", "Resin Art");
  await choose(page, "Category", "Inks");
  await page.getByRole("spinbutton", { name: "Price ৳" }).fill("300");
  await page.getByRole("spinbutton", { name: "Cost ৳" }).fill("200");
  await page.getByRole("spinbutton", { name: "Stock count" }).fill("8");
  await page.getByRole("textbox", { name: "Description" }).fill("A frame.");
  await add.click();
  await expect(page).toHaveURL(/allProducts$/);
  const made = await productNamed(request, "Wooden Frame");
  expect([made.price, made.cost, made.quantity, made.category, made.images.length]).toEqual([300, 200, 8, "Inks", 1]);

  await page.goto(`/dashboard/Admin/allProducts/${made._id}`);
  await page.getByRole("textbox", { name: "Product name" }).fill("Oak Frame");
  await api(request, "POST", `/singleOrder/${ALICE}`, ALICE, { name: "Alice", phone: "01712345678", address: "Dhaka", deliveryFee: 80, items: [{ productId: made._id, orderedQuantity: 2 }] });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/allProducts$/);
  expect((await productNamed(request, "Oak Frame")).quantity).toBe(6);
});

test("adds, renames and deletes a category, keeping its picture", async ({ page, request }) => {
  await page.goto("/dashboard/Admin/allcategories");
  await page.locator("button:visible", { hasText: "Add category" }).click();
  const sheet = page.getByRole("dialog", { name: "New category" });
  await pick(sheet, "Choose photo").setInputFiles(await photo("molds.png"));
  await sheet.getByRole("textbox", { name: "Name" }).fill("Molds");
  await choose(page, "Main category", "Resin Art");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await gone(page);
  const find = async (name) => (await api(request, "GET", "/categories")).find((c) => c.name === name);
  const made = await find("Molds");
  expect(made.mainCategory).toBe("Resin Art");

  await page.getByRole("button", { name: "Edit Molds" }).click();
  const edit = page.getByRole("dialog", { name: "Edit category" });
  await edit.getByRole("textbox", { name: "Name" }).fill("Silicone Molds");
  await edit.getByRole("button", { name: "Save", exact: true }).click();
  await gone(page);
  expect((await find("Silicone Molds")).image).toBe(made.image);

  await page.getByRole("button", { name: "Edit Silicone Molds" }).click();
  await edit.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: /Delete "Silicone Molds"/ }).getByRole("button", { name: "Delete" }).click();
  await gone(page);
  expect(await find("Silicone Molds")).toBeUndefined();
});

test("ticks several products into Featured and removes one", async ({ page, request }) => {
  await page.goto("/dashboard/Admin/allTopSells");
  await page.locator("button:visible", { hasText: "Add products" }).click();
  const sheet = page.getByRole("dialog", { name: "Add to Featured" });
  await sheet.getByRole("searchbox").fill("gold");
  await sheet.getByRole("button", { name: /Gold Leaf/ }).click();
  await sheet.getByRole("searchbox").fill("uv");
  await sheet.getByRole("button", { name: /UV Resin/ }).click();
  await sheet.getByRole("button", { name: "Add 2" }).click();
  await gone(page);
  const names = async () => (await api(request, "GET", "/topsells/Featured")).map((p) => p.name);
  await expect.poll(names).toEqual(["Gold Leaf", "UV Resin"]);
  await page.getByRole("button", { name: "Remove Gold Leaf" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect.poll(names).toEqual(["UV Resin"]);
});

test("changes the notice and previews a banner before adding it", async ({ page, request }) => {
  await page.goto("/dashboard/Admin/allBanners");
  const save = page.getByRole("button", { name: "Save notice" });
  await expect(save).toBeDisabled();
  await page.getByRole("textbox", { name: "Shop notice" }).fill("Eid offer this week.");
  await save.click();
  await expect(save).toBeDisabled();
  expect((await api(request, "GET", "/offertag"))[0].offer).toBe("Eid offer this week.");

  await pick(page, "Add a banner").setInputFiles(await photo("banner.png"));
  await page.getByRole("dialog", { name: "New banner" }).getByRole("button", { name: "Add banner" }).click();
  await gone(page);
  expect(await api(request, "GET", "/banners")).toHaveLength(2);
  await page.getByRole("button", { name: "Change banner 2" }).click();
  await page.getByRole("dialog", { name: "Banner", exact: true }).getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete this banner?" }).getByRole("button", { name: "Delete banner" }).click();
  await gone(page);
  expect(await api(request, "GET", "/banners")).toHaveLength(1);
});

test("changes a person's access from their card", async ({ page, request }) => {
  await page.goto("/dashboard/Admin/allusers");
  await page.getByRole("button", { name: /Alice/ }).click();
  await page.getByRole("dialog", { name: "Alice" }).getByRole("button", { name: "Make admin" }).click();
  await page.getByRole("dialog", { name: "Make this person an admin?" }).getByRole("button", { name: "Yes, change" }).click();
  await expect(page.getByRole("dialog", { name: "Alice" }).getByRole("button", { name: "Remove admin" })).toBeVisible();
  expect((await api(request, "GET", `/users/${ALICE}`, ALICE)).role).toBe("admin");
  await alive(page);
});

test("deletes a new order from its sheet and the stock comes back", async ({ page, request }) => {
  const gold = await productNamed(request, "Gold Leaf");
  await api(request, "POST", `/singleOrder/${ALICE}`, ALICE, { name: "Alice", phone: "01712345678", address: "Dhaka", deliveryFee: 80, items: [{ productId: gold._id, orderedQuantity: 1 }] });
  await page.goto("/dashboard/Admin/orders");
  await page.getByRole("button", { name: /^Open order/ }).click();
  await page.getByRole("button", { name: "Delete order" }).click();
  await page.getByRole("dialog", { name: /Delete order/ }).getByRole("button", { name: "Delete order" }).click();
  await expect(page.getByText("No orders here")).toBeVisible();
  expect((await productNamed(request, "Gold Leaf")).quantity).toBe(4);
});
