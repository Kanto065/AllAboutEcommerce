// Touch behaviour, on the phone-sized project only. Gestures are sent as real touch events through the browser.
import { ADMIN, ALICE, alive, api, expect, productNamed, resetShop, test } from "./test.js";

test.skip(({ isMobile }) => !isMobile, "touch gestures");
test.beforeEach(async ({ request }) => resetShop(request));

/** Drag one finger across an element, from and to fractions of its box. */
async function swipe(page, locator, [x1, y1], [x2, y2]) {
  const box = await locator.boundingBox();
  const point = (i, n) => [{ x: box.x + box.width * (x1 + ((x2 - x1) * i) / n), y: box.y + box.height * (y1 + ((y2 - y1) * i) / n) }];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0, 1) });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(i, 12) });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  // like a finger: the next tap comes a moment later (the browser swallows one fired within an instant of a drag)
  await page.waitForTimeout(800);
}
const left = (page, locator) => swipe(page, locator, [0.8, 0.5], [0.15, 0.52]);

const gallery = (page) => page.getByRole("region", { name: "Photos" });
const count = (scope) => scope.getByTestId("count");
const tile = (page, name) => page.getByRole("listitem").filter({ has: page.getByRole("button", { name: `See ${name} full screen` }) });
const heading = (page, name) => page.getByRole("heading", { level: 1, name });
const buy = (page) => page.locator(".buy-bar > button.btn-wine");
// a closed popup leaves the accessibility tree a moment before it leaves the page: wait for the latter
const gone = (page) => expect(page.locator("dialog")).toHaveCount(0);

async function openRed(page, request) {
  await page.goto(`/products/${(await productNamed(request, "Alcohol Ink Red"))._id}`);
  await expect(heading(page, "Alcohol Ink Red")).toBeVisible();
}

test("swiping the gallery shows each option without adding it", async ({ page, request }) => {
  await openRed(page, request);
  await expect(count(gallery(page))).toHaveText("1 / 4");
  await left(page, gallery(page).locator(".swiper"));
  await expect(count(gallery(page))).toHaveText("2 / 4");
  await expect(heading(page, "Alcohol Ink Blue")).toBeVisible();
  await expect(tile(page, "Blue")).toHaveAttribute("aria-current", "true");
  await expect(buy(page)).toHaveText("Nothing chosen yet");
  // the same without a gesture
  await gallery(page).getByRole("button", { name: "Previous photo" }).tap();
  await expect(count(gallery(page))).toHaveText("1 / 4");

  // Add slides the gallery to that option, and its button becomes the stepper
  await page.getByRole("button", { name: "Add Green", exact: true }).tap();
  await expect(count(gallery(page))).toHaveText("3 / 4");
  await expect(page.getByRole("group", { name: "Quantity of Green" })).toContainText("1");

  // with the gallery out of sight, the chosen photo rides in the buy bar
  const chosen = page.getByRole("button", { name: "Chosen: Green, see full screen" });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(chosen).toBeVisible();
  await alive(page);
});

test("the full-screen viewer swipes, zooms, adds and closes every way without leaving the product", async ({ page, request }) => {
  await page.goto("/products");
  await page.getByRole("link", { name: "Alcohol Ink", exact: true }).tap();
  await expect(heading(page, "Alcohol Ink Red")).toBeVisible();
  const product = page.url();
  const viewer = page.getByRole("dialog", { name: "Photos" });
  const open = async () => {
    await tile(page, "Red").getByRole("button", { name: "See Red full screen" }).tap();
    await expect(viewer).toBeVisible();
  };
  const closed = async () => {
    await gone(page);
    expect(page.url()).toBe(product);
    await expect(page.locator("h1")).toBeVisible();
  };

  await open();
  // nothing in the viewer hangs off the screen (it once inherited a 20px margin from the page around it)
  await expect(viewer.getByRole("button", { name: "Done" })).toBeInViewport({ ratio: 1 });
  await expect(viewer.getByRole("button", { name: "Close photos" })).toBeInViewport({ ratio: 1 });
  expect((await viewer.boundingBox()).y).toBe(0);
  await expect(count(viewer)).toHaveText("1 / 4");
  await left(page, viewer.locator(".swiper"));
  await expect(count(viewer)).toHaveText("2 / 4");
  await viewer.getByRole("button", { name: "Add Blue", exact: true }).tap();
  await expect(viewer.getByRole("group", { name: "Quantity of Blue" })).toContainText("1");

  // double tap zooms in; while zoomed, dragging down moves the picture instead of closing
  await expect.poll(() => viewer.locator(".swiper").evaluate((el) => el.swiper.animating)).toBe(false); // the slide has arrived
  const picture = viewer.locator(".swiper-slide-active .swiper-zoom-container");
  const box = await picture.boundingBox();
  const middle = [box.x + box.width / 2, box.y + box.height / 2];
  await page.touchscreen.tap(...middle);
  await page.touchscreen.tap(...middle);
  await expect(viewer.locator(".swiper-slide-zoomed")).toHaveCount(1);
  await swipe(page, viewer.locator(".swiper"), [0.5, 0.3], [0.5, 0.75]);
  await expect(viewer).toBeVisible();
  await viewer.getByRole("button", { name: "Zoom in or out" }).tap();
  await expect(viewer.locator(".swiper-slide-zoomed")).toHaveCount(0);

  await swipe(page, viewer.locator(".swiper"), [0.5, 0.25], [0.52, 0.8]);
  await closed();
  await expect(page.getByRole("group", { name: "Quantity of Blue" })).toContainText("1"); // same control, same number
  await expect(buy(page)).toHaveText("Add 1 to cart · ৳77");

  await open();
  await page.goBack(); // the phone's Back button
  await closed();
  await open();
  await page.keyboard.press("Escape");
  await closed();
  await open();
  await viewer.getByRole("button", { name: "Close photos" }).tap();
  await closed();

  // no history entries are left behind: one Back returns to the list
  await page.goBack();
  await expect(page).toHaveURL(/\/products$/);
});

test("cart lines swipe away with Undo, and ordinary scrolling does not delete", async ({ page, request }) => {
  const red = await productNamed(request, "Alcohol Ink Red");
  await api(request, "POST", "/cart", ALICE, { email: ALICE, productId: red._id, quantity: 2 });
  await page.goto("/dashboard/cart");
  const line = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Remove Alcohol Ink Red" }) });
  await expect(line).toBeVisible();
  const rows = async () => (await api(request, "GET", `/cart?email=${ALICE}`, ALICE)).map((r) => r.orderedQuantity);

  await swipe(page, line, [0.7, 0.4], [0.5, 0.4]); // too short
  await swipe(page, line, [0.6, 0.8], [0.45, 0.05]); // mostly upwards
  await expect(line).toBeVisible();
  expect(await rows()).toEqual([2]);

  await swipe(page, line, [0.85, 0.4], [0.15, 0.42]);
  await expect(line).toHaveCount(0);
  expect(await rows()).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).tap();
  await expect(line).toBeVisible();
  expect(await rows()).toEqual([2]);

  await line.getByRole("button", { name: "Remove Alcohol Ink Red" }).tap(); // the visible way
  await expect(line).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
});

test("the account page is the phone's menu, and sub pages have their own header", async ({ page }) => {
  await page.goto("/dashboard");
  const menu = page.getByRole("navigation", { name: "Account menu" });
  const tabs = page.getByRole("navigation", { name: "App" });
  const current = tabs.locator("[aria-current=page]");
  await expect(page.getByRole("navigation", { name: "Account", exact: true })).toBeHidden(); // no pill row
  await expect(page.getByRole("complementary", { name: "Shop notice" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Get the app" })).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "Install the app" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Orders", exact: true })).toHaveCount(0); // not a manager
  await alive(page);

  for (const [name, title, tab] of [["My orders", "My orders", "Orders"], ["Cart", "Your cart", "Cart"], ["Wishlist", "Wishlist", "Profile"]]) {
    await menu.getByRole("link", { name }).tap();
    await expect(page.getByRole("banner").getByText(title, { exact: true })).toBeVisible();
    await expect(current).toContainText(tab);
    await alive(page);
    await page.getByRole("link", { name: "Back to account" }).tap();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(current).toContainText("Profile");
  }
  await page.getByRole("link", { name: "Edit", exact: true }).tap();
  await expect(page.getByRole("banner").getByText("Edit profile")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Shop notice" })).toBeVisible(); // shop pages keep it
});

test("shop cards swipe through option photos without opening them", async ({ page }) => {
  await page.goto("/products");
  const card = page.locator("article").filter({ hasText: "Alcohol Ink" });
  await expect(card.getByText("1/4")).toBeVisible();
  await left(page, card.getByTestId("card-photos"));
  await expect(card.getByText("2/4")).toBeVisible();
  await expect(page).toHaveURL(/\/products$/);
  await card.getByRole("button", { name: "Green" }).tap(); // the visible way: the thumbnails follow the photo
  await expect(card.getByText("3/4")).toBeVisible();
});

test("filters and sort sit in a sheet that closes by Back or a drag", async ({ page }) => {
  await page.goto("/products");
  const sheet = page.getByRole("dialog", { name: "Filter and sort" });
  const open = () => page.getByRole("button", { name: /Filter and sort/ }).tap();
  await open();
  await sheet.getByText("Price: low to high").tap();
  await page.goBack();
  await gone(page);
  await expect(page).toHaveURL(/\/products$/); // Back cancels
  await open();
  await swipe(page, sheet.getByRole("heading", { name: "Filter and sort" }), [0.5, 0.5], [0.5, 9]);
  await gone(page);
  await open();
  await sheet.getByText("Price: low to high").tap();
  await sheet.getByText("In stock only").tap();
  await sheet.getByRole("button", { name: "Show products" }).tap();
  await gone(page);
  await expect(page).toHaveURL(/sort=low/);
  await expect(page).toHaveURL(/stock=1/);
});

test.describe("manager on a phone", () => {
  test.use({ as: ADMIN });

  test("has large stock buttons and a camera button, and Back warns about unsaved work", async ({ page }) => {
    await page.goto("/dashboard/Admin/allProducts");
    await page.getByRole("link", { name: "Edit Alcohol Ink" }).tap();
    const red = page.getByRole("listitem", { name: "Alcohol Ink Red", exact: true });
    const more = red.getByRole("button", { name: "One more in stock" });
    expect((await more.boundingBox()).height).toBeGreaterThanOrEqual(56);
    await expect(page.locator("input[type=file][capture=environment]").first()).toBeAttached();
    await expect(page.getByText("Take a photo").first()).toBeVisible();
    await expect(red.getByRole("spinbutton", { name: "Price ৳" })).toHaveAttribute("inputmode", "numeric");
    await more.tap();

    const leave = page.getByRole("dialog", { name: "Leave without saving?" });
    await page.goBack();
    await leave.getByRole("button", { name: "Keep editing" }).tap();
    await gone(page);
    await expect(page.getByRole("heading", { name: "Edit product" })).toBeVisible();
    await expect(red.getByRole("spinbutton", { name: /Stock count/ })).toHaveValue("6");

    // Enter on a number keyboard must not save
    await red.getByRole("spinbutton", { name: "Price ৳" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Edit product" })).toBeVisible();

    await page.goBack();
    await leave.getByRole("button", { name: "Leave" }).tap();
    await expect(page).toHaveURL(/\/dashboard\/Admin\/allProducts$/);
  });
});
