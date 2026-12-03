// Starts the local test shop once for the whole run, with a small made-up catalogue that each journey resets.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { PORT } from "./test.js";
import { startShop } from "./shop.js";

const sharp = createRequire(fileURLToPath(new URL("../../backend/package.json", import.meta.url)))("sharp");
const COLOURS = { red: "#b3263e", blue: "#2749a8", pink: "#e07ba6", green: "#2f8f5b", resin: "#d9d4c7", gold: "#c9a227", clear: "#a9d6e5" };

/** The local test shop with its made-up catalogue. `onReset` runs with every reset. */
export async function startSeededShop({ port, defaultUser, onReset }) {
  const pictures = {};
  for (const [name, colour] of Object.entries(COLOURS)) pictures[`${name}.webp`] = await sharp({ create: { width: 600, height: 600, channels: 3, background: colour } }).webp().toBuffer();

  let shop;
  const seed = async () => {
    const { t } = shop;
    onReset?.();
    await t.reset();
    await t.db.pool.query("TRUNCATE banners, offertag");
    await t.db.insert("offertag", { offer: "Test shop notice: delivery all over Bangladesh." });
    await t.db.insert("maincategories", { name: "Resin Art", image: "/uploads/resin.webp" });
    await t.db.insert("categories", { name: "Inks", mainCategory: "Resin Art", image: "/uploads/blue.webp" });
    await t.db.insert("banners", { image: "/uploads/clear.webp" });
    const add = (name, picture, over) => t.addProduct({ name, images: [`/uploads/${picture}.webp`], mainCategory: "Resin Art", category: "Inks", subCategory: "", description: "Made for the test shop.", ...over });
    const ink = { productGroupId: "grp-ink", productGroupName: "Alcohol Ink", price: 85, discount: 10, cost: 40 };
    await add("Alcohol Ink Red", "red", { ...ink, quantity: 5, isMainProduct: true });
    await add("Alcohol Ink Blue", "blue", { ...ink, quantity: 3 });
    await add("Alcohol Ink Pink", "pink", { ...ink, quantity: 0 });
    await add("Alcohol Ink Green", "green", { ...ink, quantity: 9 });
    const art = { productGroupId: "grp-art", productGroupName: "Art Resin", cost: 300, discount: 0, quantity: 6 };
    await add("Art Resin Clear 500g", "clear", { ...art, price: 700, variantAttributes: { group: "500g" }, isMainProduct: true });
    await add("Art Resin Clear 1kg", "resin", { ...art, price: 1200, variantAttributes: { group: "1kg" } });
    await add("UV Resin", "resin", { price: 450, discount: 5, cost: 300, quantity: 10, productGroupId: "grp-uv" }); // live data: even single items sit in a group of one
    await add("Gold Leaf", "gold", { price: 120, discount: 0, cost: 60, quantity: 4 });
  };
  shop = await startShop({
    port,
    defaultUser,
    photo: async (name) => pictures[name],
    reset: seed,
  });
  await seed();
  return shop;
}

export default async function setup() {
  let fake;
  const shop = await startSeededShop({ port: PORT, onReset: () => fake?.reset() });
  // never the real courier: whatever this computer has set is replaced by a pretend Pathao on 127.0.0.1
  fake = await createRequire(import.meta.url)("../../backend/dist/test/fake-pathao.js").fakePathao();
  Object.assign(process.env, fake.env);
  return async () => {
    fake.close();
    await shop.close();
  };
}
