// Shared fixtures: every test fails on an uncaught page error or a blank screen, and nothing outside this
// computer is ever contacted.
import { test as base, expect } from "@playwright/test";

export const PORT = 4181;
export const BASE = `http://127.0.0.1:${PORT}`;
export const ADMIN = "admin@shop.test";
export const ALICE = "alice@shop.test";

export { expect };

/** The page is really there: the shop's frame with content, no crash screen, nothing wider than the window. */
export async function alive(page) {
  await expect(page.locator("#root header").first()).toBeVisible();
  await expect(page.getByText("Unexpected Application Error")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => [...document.querySelector("#root header").parentElement.children]
    .filter((e) => !["HEADER", "FOOTER", "NAV", "ASIDE"].includes(e.tagName)).map((e) => e.innerText).join("").trim().length), { message: "empty page" }).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: "sideways scroll" }).toBeLessThanOrEqual(0);
}

export const test = base.extend({
  as: [ALICE, { option: true }],
  page: async ({ page, context, as }, use) => {
    const errors = [];
    context.on("weberror", (e) => errors.push(e.error().message));
    await context.route((url) => url.hostname !== "127.0.0.1", (route) => route.abort());
    await context.addInitScript((email) => {
      try {
        if (localStorage.getItem("test-user") === null) localStorage.setItem("test-user", email);
      } catch { /* an empty helper frame, like the one "Save image" makes, has no storage */ }
    }, as);
    await use(page);
    if (page.url().startsWith(BASE)) await alive(page);
    expect(errors, "uncaught errors on the page").toEqual([]);
  },
});

/** Call the local test API as someone. */
export async function api(request, method, url, as, data) {
  const res = await request.fetch(`${BASE}/api${url}`, { method, data, headers: as ? { authorization: `Bearer ${as}` } : {} });
  expect(res.ok(), `${method} ${url} answered ${res.status()}`).toBeTruthy();
  return res.json();
}
export const productNamed = async (request, name) => (await api(request, "GET", "/products", ADMIN)).find((p) => p.name === name);
export const resetShop = async (request) => expect((await request.post(`${BASE}/__test/reset`)).status()).toBe(204);
