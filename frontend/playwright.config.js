// Customer and manager journeys against a shop that runs only on this computer (see e2e/shop.js).
// Uses the installed Microsoft Edge, so no browser is downloaded.
import { defineConfig } from "@playwright/test";
import { BASE } from "./e2e/test.js";

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.js",
  globalSetup: "./e2e/setup.js",
  workers: 1, // one shared shop
  timeout: 60_000,
  reporter: "list",
  use: { baseURL: BASE, channel: "msedge", serviceWorkers: "block", trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
});
