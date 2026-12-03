// Confirm an order, book it with a pretend Pathao, and print and save the invoice.
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ADMIN, ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

const SHOTS = fileURLToPath(new URL("../test-results/courier-shots", import.meta.url));
mkdirSync(SHOTS, { recursive: true });

test.use({ as: ADMIN });
test.beforeEach(async ({ request, context }) => {
  await resetShop(request);
  await context.addInitScript(() => {
    window.printed = 0;
    window.print = () => window.printed++;
    delete Navigator.prototype.canShare; // so "Save image" downloads, also on the phone
  });
});

const order = async (request) => {
  const line = async (name, orderedQuantity) => ({ productId: (await productNamed(request, name))._id, orderedQuantity });
  await api(request, "POST", `/singleOrder/${ALICE}`, ALICE, { name: "রহিমা খাতুন", phone: "+8801712345678", address: "বাড়ি ১২, রোড ৩, খিলগাঁও, ঢাকা ১২১৯", deliveryFee: 80, items: [await line("UV Resin", 2), await line("Gold Leaf", 1), await line("Art Resin Clear 1kg", 1)] });
};
const saved = async (request) => (await api(request, "GET", `/orders/${ADMIN}`, ADMIN))[0];

test("confirms with a parcel, shows the invoice, saves and prints it", async ({ page, request }, info) => {
  const shot = (name) => `${SHOTS}/${info.project.name}-${name}`;
  await order(request); // 2 x 428 + 120 + 1200 + 80 delivery = 2256
  await page.goto("/dashboard/Admin/orders");
  await page.getByRole("button", { name: "Confirm order" }).click();
  const sheet = page.getByRole("dialog", { name: "Confirm order" });
  await expect(sheet.getByText("SANDBOX", { exact: true })).toBeVisible();
  await expect(sheet.getByRole("textbox", { name: "Recipient phone" })).toHaveValue("01712345678");
  const weight = sheet.getByRole("spinbutton", { name: "Weight (kg)" });
  await expect(weight).toHaveValue("0.5");
  await weight.fill("12");
  await sheet.getByRole("button", { name: "Send to Pathao" }).click();
  await expect(sheet.getByRole("alert")).toContainText("0.5 to 10 kg");
  await weight.fill("1.5");
  await sheet.getByRole("spinbutton", { name: "Paid amount (advance)" }).fill("500");
  await expect(sheet.locator("output")).toHaveText("৳1,756");
  await page.screenshot({ path: shot("confirm-sheet.png") });
  await sheet.getByRole("button", { name: "Send to Pathao" }).click();

  const invoice = page.getByRole("dialog", { name: "Invoice" });
  await expect(invoice).toContainText("DL04120001");
  await expect(invoice).toContainText("৳1,756");
  await expect(invoice).toContainText("রহিমা খাতুন");
  const done = await saved(request);
  expect([done.status, done.paid, done.total, done.courier.collect]).toEqual(["confirmed", 500, 2256, 1756]);
  await page.screenshot({ path: shot("invoice.png") });

  const download = page.waitForEvent("download");
  await invoice.getByRole("button", { name: "Save image" }).click();
  const png = await download;
  expect(png.suggestedFilename()).toBe(`INV-${done.orderId.toUpperCase()}.png`);
  await png.saveAs(shot("saved-image.png"));
  const bytes = readFileSync(shot("saved-image.png"));
  expect(bytes.subarray(1, 4).toString()).toBe("PNG");
  expect(bytes.readUInt32BE(16)).toBeGreaterThan(900);

  const size = page.viewportSize();
  const papers = info.project.name === "desktop" ? [["80mm", "Print 80mm", 302, 80], ["a4", "Print A4", 794, 210]] : [];
  for (const [name, button, width, mm] of papers) {
    await invoice.getByRole("button", { name: button }).click();
    await page.emulateMedia({ media: "print" });
    await page.setViewportSize({ width, height: name === "a4" ? 1123 : 700 });
    await expect(page.locator(".print-root .inv")).toBeVisible();
    await expect(page.locator("#root")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: shot(`print-${name}.png`), fullPage: true });
    // the real page size and page count the printer or PDF would get
    const pdf = (await page.pdf({ path: shot(`print-${name}.pdf`), preferCSSPageSize: true })).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page\b/g), "one page").toHaveLength(1);
    const box = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) /);
    expect(Math.abs((Number(box[1]) / 72) * 25.4 - mm)).toBeLessThan(1);
    await page.emulateMedia({ media: null });
    await page.setViewportSize(size);
  }
  await invoice.getByRole("button", { name: "Save PDF" }).click();
  expect(await page.evaluate(() => window.printed)).toBe(papers.length + 1);

  await invoice.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("article")).toContainText("DL04120001 · Pending");
  await page.getByRole("button", { name: /^Open order/ }).click();
  await page.getByRole("button", { name: "Refresh courier status" }).click();
  await expect(page.getByRole("region", { name: "Courier" })).toContainText("DL04120001");
  await page.screenshot({ path: shot("parcel-details.png") });
  await alive(page);
});

test.describe("the shopper", () => {
  test.use({ as: ALICE });
  test("sees the consignment id and status in My orders", async ({ page, request }) => {
    await order(request);
    const { _id } = await saved(request);
    await api(request, "POST", `/admin/orders/${_id}/parcel`, ADMIN, { name: "Test Customer", phone: "01700000000", address: "House 1, Road 2, Dhaka", weight: 0.5, quantity: 1, deliveryType: 48, paid: 0 });
    await page.goto("/dashboard/purchase");
    await expect(page.getByText("DL04120001")).toBeVisible();
    await expect(page.getByText("Courier status: Pending")).toBeVisible();
  });
});

test("follows a parcel through simulated courier news, and puts a return back in stock", async ({ page, request }, info) => {
  const shot = (name) => page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}.png` });
  const stock = async () => (await productNamed(request, "UV Resin")).quantity;
  const courier = page.getByRole("region", { name: "Courier" });
  const simulate = async (label) => {
    await courier.getByRole("group", { name: "SIMULATION" }).getByRole("button", { name: label, exact: true }).click();
    await expect(courier.getByRole("list", { name: "Parcel timeline" })).toContainText(label);
  };

  await order(request);
  await page.goto("/dashboard/Admin/orders");
  await page.getByRole("button", { name: "Confirm order" }).click();
  await page.getByRole("dialog", { name: "Confirm order" }).getByRole("button", { name: "Send to Pathao" }).click();
  await page.getByRole("dialog", { name: "Invoice" }).getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /^Open order/ }).click();
  await simulate("Picked up");
  expect((await api(request, "GET", `/orders/${ALICE}`, ALICE))[0].status).toBe("on the way");
  await simulate("In transit");
  await courier.getByRole("button", { name: "Refresh courier status" }).click();
  await expect(courier.getByRole("status")).toContainText("SIMULATION on this parcel is kept");
  await courier.getByRole("group", { name: "SIMULATION" }).scrollIntoViewIfNeeded();
  await shot("simulator");
  await simulate("Delivered");
  await expect(courier.getByRole("group", { name: "SIMULATION" })).toHaveCount(0);
  expect((await api(request, "GET", `/orders/${ALICE}`, ALICE))[0].status).toBe("delivered");

  // a second order comes back
  await resetShop(request);
  await order(request);
  const { _id } = await saved(request);
  await api(request, "POST", `/admin/orders/${_id}/parcel`, ADMIN, { name: "Test Customer", phone: "01700000000", address: "House 1, Road 2, Dhaka", weight: 0.5, quantity: 1, deliveryType: 48, paid: 0 });
  await page.goto("/dashboard/Admin/orders");
  await page.getByRole("button", { name: /^Open order/ }).click();
  await simulate("Picked up");
  await simulate("Returned");
  expect(await stock()).toBe(8);
  await page.goto("/dashboard/Admin");
  const todo = page.getByRole("link", { name: /Parcels needing attention/ });
  await expect(todo).toContainText("1");
  await shot("dashboard-attention");
  await todo.click();
  await expect(page.locator("article")).toContainText("Parcel: Returned");
  await shot("card-attention");
  await page.getByRole("button", { name: /^Open order/ }).click();
  await courier.scrollIntoViewIfNeeded();
  await shot("returned-details");
  await courier.getByRole("button", { name: "Put items back in stock" }).click();
  await page.getByRole("dialog", { name: "Put items back in stock?" }).getByRole("button", { name: "Put back in stock" }).click();
  await expect(courier).toContainText("The items are back in stock");
  await expect(courier.getByRole("button", { name: "Put items back in stock" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Move back/ })).toHaveCount(0);
  expect(await stock()).toBe(10);
  await shot("restocked-details");

  await page.evaluate((email) => localStorage.setItem("test-user", email), ALICE);
  await page.goto("/dashboard/purchase");
  const timeline = page.getByRole("list", { name: "Parcel timeline" });
  await expect(timeline).toContainText("The courier picked up your parcel");
  await expect(timeline).toContainText("coming back to our shop");
  await expect(timeline).not.toContainText("SIMULATION");
  await expect(page.getByRole("button", { name: "I received it" })).toHaveCount(0);
  await timeline.scrollIntoViewIfNeeded();
  await shot("shopper-timeline");
  await expect(page.getByRole("link", { name: /Say thanks/ })).toHaveCount(0); // a returned parcel
});
