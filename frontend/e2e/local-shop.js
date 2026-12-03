// TEST ONLY. The local test shop for trying Pathao's SANDBOX by hand: npm run shop:local
// Takes only the PATHAO_* lines from backend/.env (or the file given) and refuses any other courier address.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { startSeededShop } from "./setup.js";

const SANDBOX = "https://courier-api-sandbox.pathao.com";
const backendRequire = createRequire(fileURLToPath(new URL("../../backend/package.json", import.meta.url)));

export function loadSandboxSettings(file = fileURLToPath(new URL("../../backend/.env", import.meta.url))) {
  for (const name of Object.keys(process.env)) if (name.startsWith("PATHAO_")) delete process.env[name];
  if (!existsSync(file)) return;
  for (const [name, value] of Object.entries(backendRequire("dotenv").parse(readFileSync(file)))) if (name.startsWith("PATHAO_")) process.env[name] = value;
  const base = process.env.PATHAO_BASE_URL;
  // the value is deliberately not repeated in the message
  if (base && base.replace(/\/+$/, "") !== SANDBOX) throw new Error(`Refusing to start: PATHAO_BASE_URL must be ${SANDBOX}`);
}

/** With everything set but the store id: lists the sandbox stores, and uses the only active one for this run. */
export async function chooseStore(pathao) {
  if (pathao.status().missing.join() !== "PATHAO_STORE_ID") return;
  try {
    const active = (await pathao.stores()).filter((s) => s.active);
    console.log(active.length ? "Stores in this Pathao sandbox account:" : "This Pathao sandbox account has no active store: make one in the Pathao panel.");
    for (const s of active) console.log(`  PATHAO_STORE_ID=${s.id}   (${s.name})`);
    if (active.length === 1) process.env.PATHAO_STORE_ID = String(active[0].id);
    if (active.length) console.log(active.length === 1 ? "Using it for this run. Add that line to backend/.env to keep it." : "Add one of those lines to backend/.env and start again.");
  } catch (err) {
    console.log(`Could not list the stores: ${err.message}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  loadSandboxSettings(process.argv[2]);
  const shop = await startSeededShop({ port: 4182, defaultUser: "admin@shop.test" });
  const gold = (await shop.t.db.find("products", "doc->>'name' = 'Gold Leaf'"))[0];
  await shop.t.call("POST", "/singleOrder/alice@shop.test", "alice@shop.test", {
    name: "Test Customer", phone: "01700000000", address: "House 1, Road 2, Test Block, Khilgaon, Dhaka", deliveryFee: 80, items: [{ productId: gold._id, orderedQuantity: 1 }],
  });
  const pathao = backendRequire("./dist/src/pathao.js");
  await chooseStore(pathao);
  const { missing } = pathao.status();
  console.log(`Local test shop: ${shop.url}/dashboard/Admin/orders (signed in as the test manager, one made-up order waiting)`);
  console.log(missing.length ? `Courier booking is off: missing ${missing.join(", ")}` : "Courier booking is on, against the Pathao sandbox");
  console.log("Press Ctrl+C to stop. Nothing is kept.");
  let stopping = false;
  process.on("SIGINT", async () => {
    if (stopping) return;
    stopping = true;
    await shop.close();
    process.exit(0);
  });
}
