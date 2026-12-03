// One shop card per product: options are separate records that share a productGroupId.
import { finalPrice } from "./money.js";

const words = (s) => String(s || "").split(/\s+/).filter((w) => w && w !== "-");

// leading words every name shares, e.g. "Resin Materials - Blue" and "Resin Materials - White"
function sharedStart(names) {
  const [first, ...rest] = names.map(words);
  let n = 0;
  while (first[n] && rest.every((w) => w[n]?.toLowerCase() === first[n].toLowerCase())) n++;
  return first.slice(0, n).join(" ");
}

export function groupTitle(options) {
  const named = options.find((p) => p.productGroupName?.trim())?.productGroupName.trim();
  if (options.length === 1) return options[0].name;
  if (named) return named;
  const shared = sharedStart(options.map((p) => p.name));
  return words(shared).length > 1 ? shared : options[0].subCategory || options[0].category || options[0].name;
}

// The short name shown on a photo: the option's name without the words that repeat the product's name.
export function optionLabel(name, title) {
  const heading = words(title).map((w) => w.toLowerCase());
  const repeats = (w) => heading.some((h) => h === w || (w.length > 2 && h.startsWith(w)) || (h.length > 2 && w.startsWith(h)));
  const rest = words(name);
  while (rest.length > 1 && repeats(rest[0].toLowerCase())) rest.shift();
  return rest.join(" ").replace(/^\((.*)\)$/, "$1").trim() || name;
}

// in stock first, otherwise the shop's own order
export const inStockFirst = (options) => [...options].sort((a, b) => (a.quantity < 1) - (b.quantity < 1));

// Cards for a product list. `match` narrows to the options a search or filter asked for; the card then opens on one of them.
export function productCards(products, match) {
  const groups = new Map();
  for (const p of products) {
    const key = p.productGroupId || p._id;
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  return [...groups.values()].flatMap((all) => {
    const hits = inStockFirst(match ? all.filter(match) : all);
    if (!hits.length) return [];
    const narrowed = hits.length < all.length;
    const main = hits.find((p) => p.isMainProduct && p.quantity > 0);
    const shown = (!narrowed && main) || hits[0];
    if (all.length === 1) return [shown];
    const title = groupTitle(all);
    return [{
      ...shown,
      title,
      options: hits,
      variantCount: all.length,
      matched: narrowed ? hits.length : 0,
      priceVaries: new Set(hits.map(finalPrice)).size > 1,
      lowest: Math.min(...hits.map(finalPrice)),
      createdAt: all.map((p) => p.createdAt || "").sort().at(-1),
      soldOut: hits.every((p) => p.quantity < 1),
    }];
  });
}

// A "size or group" is a second choice, e.g. 100g and 200g of each colour. The saved name carries it
// ("Red 200g"), so carts and orders show it; the product page lists it once as a button instead.
export const sizeOf = (p) => String(p?.variantAttributes?.group || "").trim();

export function withoutSize(name, size) {
  const full = String(name || "").trim();
  if (!size || !full.toLowerCase().endsWith(size.toLowerCase())) return full;
  const head = full.slice(0, -size.length);
  return (/[\s(,-]$/.test(head) && head.replace(/[\s(,-]+$/, "")) || full;
}

export function withSize(label, size) {
  const escaped = size.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !size || new RegExp(`(^|[\\s(,-])${escaped}($|[\\s),-])`, "i").test(label) ? label : `${label} ${size}`;
}
