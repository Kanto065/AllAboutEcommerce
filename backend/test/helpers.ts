// Starts a throwaway PostgreSQL (or uses TEST_DATABASE_URL) and the real app on a random port.
// Sign-in is faked: the token IS the email address.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });

export const ADMIN = "admin@shop.test";
export const ALICE = "alice@shop.test";
export const BOB = "bob@shop.test";

export async function start() {
  let stopDatabase = async () => {};
  if (!process.env.TEST_DATABASE_URL) {
    const { default: EmbeddedPostgres } = await import("embedded-postgres");
    const dir = mkdtempSync(path.join(tmpdir(), "allabout-pg-"));
    const port = await freePort();
    const pg = new EmbeddedPostgres({
      databaseDir: dir, port, user: "test", password: "test", persistent: false,
      initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {},
    });
    await pg.initialise();
    await pg.start();
    await pg.createDatabase("shop");
    process.env.DATABASE_URL = `postgresql://test:test@localhost:${port}/shop`;
    stopDatabase = async () => {
      if (process.platform === "win32") {
        // The library stops Windows servers with taskkill, which can miss a child process that then keeps this
        // one waiting on its pipes for ever. Ask PostgreSQL to stop all of its own processes first.
        const pgCtl = path.resolve(__dirname, "../../node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe"); // from dist/test
        execFileSync(pgCtl, ["stop", "-D", dir, "-m", "fast", "-w", "-t", "30"], { stdio: "ignore" });
        (pg as unknown as { process?: unknown }).process = undefined; // already stopped: nothing left for stop() to wait for
      }
      await pg.stop();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    };
  } else process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

  const db = await import("../src/db.js"); // after DATABASE_URL is set
  const storage = await import("../src/storage.js");
  const { createApp } = await import("../src/app.js");
  await db.init();
  const server = createApp(async (token) => (token.includes("@") ? { email: token.toLowerCase(), uid: token } : null)).listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function call(method: string, url: string, as?: string, body?: unknown) {
    const form = body instanceof FormData;
    const res = await fetch(base + url, {
      method,
      headers: { ...(as && { authorization: `Bearer ${as}` }), ...(body !== undefined && !form && { "content-type": "application/json" }) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
    const text = await res.text();
    let data: any = text;
    try { data = JSON.parse(text); } catch { /* plain text */ }
    return { status: res.status, data };
  }

  /** Empties every table and recreates the three test accounts. */
  async function reset() {
    await db.pool.query("TRUNCATE products, topsells, maincategories, categories, subcategories, users, cart, wish, parsesproducts, orders, banners, offertag, reviews");
    await db.insert("users", { email: ADMIN, role: "admin", name: "Admin" });
    await db.insert("users", { email: ALICE, role: "user", name: "Alice" });
    await db.insert("users", { email: BOB, role: "user", name: "Bob" });
  }

  const addProduct = async (over: Record<string, unknown> = {}) =>
    (await db.insert("products", { name: "Resin", price: 100, quantity: 10, discount: 0, cost: 60, images: ["/uploads/a.webp"], ...over })).insertedId;
  const stockOf = async (id: string) => (await db.findById("products", id))!.quantity;

  async function stop() {
    server.close();
    await db.pool.end();
    await stopDatabase();
  }

  return { base, db, storage, call, reset, addProduct, stockOf, stop };
}
export type Ctx = Awaited<ReturnType<typeof start>>;

export const DELIVERY = { name: "Alice", phone: "01712345678", address: "House 1, Dhaka", deliveryFee: 80 };
