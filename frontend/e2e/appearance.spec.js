// Appearance: System by default, a choice that stays on this device, and no wrong theme on load.
import { ADMIN, expect, resetShop, test } from "./test.js";

test.beforeEach(async ({ request }) => resetShop(request));

const theme = (page) => page.locator("html");
const themeColor = (page) => page.locator('meta[name="theme-color"]');
const pageColour = (page) => page.evaluate(() => getComputedStyle(document.querySelector("#root > div")).backgroundColor);

test("follows the system until told otherwise, and remembers the choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/dashboard");
  const pick = page.getByRole("group", { name: "Appearance" });
  await expect(pick.getByRole("radio", { name: "System" })).toBeChecked();
  await expect(theme(page)).toHaveAttribute("data-theme", "light");
  expect(await pageColour(page)).toBe("rgb(249, 244, 246)");

  await page.emulateMedia({ colorScheme: "dark" }); // the device turns dark while the page is open
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");
  await expect(themeColor(page)).toHaveAttribute("content", "#1f181c");
  expect(await pageColour(page)).toBe("rgb(21, 16, 19)");

  await pick.getByText("Light", { exact: true }).click();
  await expect(theme(page)).toHaveAttribute("data-theme", "light");
  await expect(themeColor(page)).toHaveAttribute("content", "#ffffff");

  await page.emulateMedia({ colorScheme: "light" });
  await pick.getByText("Dark").click();
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");
  await expect(theme(page)).toHaveCSS("color-scheme", "dark");
  // the theme is set before the app has even started
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.reload();
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");
  await page.unroute("**/assets/*.js");
  await page.reload();
  await expect(pick.getByRole("radio", { name: "Dark" })).toBeChecked();

  await pick.getByText("System", { exact: true }).click();
  await expect(theme(page)).toHaveAttribute("data-theme", "light");
});

test("still switches when the browser will not store anything", async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem, get = Storage.prototype.getItem;
    Storage.prototype.setItem = function (k, v) { if (k === "appearance") throw new Error("blocked"); return set.call(this, k, v); };
    Storage.prototype.getItem = function (k) { if (k === "appearance") throw new Error("blocked"); return get.call(this, k); };
  });
  await page.goto("/dashboard");
  await page.getByRole("group", { name: "Appearance" }).getByText("Dark").click();
  await expect(theme(page)).toHaveAttribute("data-theme", "dark");
});

test.describe("a manager", () => {
  test.use({ as: ADMIN });
  test("finds it on their profile page", async ({ page }) => {
    await page.goto("/dashboard/editprofile");
    await page.getByRole("group", { name: "Appearance" }).getByText("Dark").click();
    await expect(theme(page)).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled(); // not part of the profile form
  });
});
