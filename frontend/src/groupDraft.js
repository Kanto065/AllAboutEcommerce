// The product editor's data: rows on screen, and the smallest request that saves what the manager changed.
// Kept free of React so the backend tests can run it against the real endpoint.
import { groupTitle, sizeOf, withSize, withoutSize } from "./groups.js";

const text = (v) => (v === undefined || v === null ? "" : String(v));
const count = (p) => Number(p?.quantity) || 0;

export const SHARED = ["productGroupName", "mainCategory", "category", "subCategory", "description", "details"];

/** Shared information as the editor starts with it, taken from a saved option (or blank). */
export function sharedFrom(p, options = p ? [p] : []) {
  const shared = Object.fromEntries(SHARED.map((k) => [k, text(p?.[k])]));
  return { ...shared, productGroupName: shared.productGroupName || (p ? groupTitle(options) : ""), groupImages: p?.groupImages || [] };
}

const fields = (p) => ({
  label: withoutSize(p.name, sizeOf(p)), size: sizeOf(p), price: text(p.price), cost: text(p.cost),
  discount: p.discount ? text(p.discount) : "", quantity: text(count(p)), images: p.images || [],
});

export const savedRow = (p) => ({ key: p._id, id: p._id, orig: p, ...fields(p) });
export const movedRow = (p) => ({ key: p._id, moveIn: p._id, orig: p, ...fields(p) });
let made = 0;
export const newRow = (over = {}) => ({ key: `new-${++made}`, label: "", size: "", price: "", cost: "", discount: "", quantity: "", images: [], ...over });

export function nameOf(row) {
  const base = row.orig && fields(row.orig);
  if (base && base.label === row.label && base.size === row.size) return row.orig.name;
  return withSize(row.label.trim(), row.size.trim());
}

/** What would be sent for one row, or null when it is unchanged. */
export function rowChange(row) {
  if (!row.orig) {
    return {
      name: nameOf(row), price: Number(row.price), ...(row.cost !== "" && { cost: Number(row.cost) }),
      discount: Number(row.discount || 0), quantity: Number(row.quantity), size: row.size.trim(), images: row.images,
    };
  }
  const base = fields(row.orig);
  const out = {};
  if (nameOf(row) !== row.orig.name) out.name = nameOf(row);
  if (row.price !== base.price) out.price = Number(row.price);
  if (row.cost !== base.cost && row.cost !== "") out.cost = Number(row.cost);
  if (row.discount !== base.discount) out.discount = Number(row.discount || 0);
  if (row.size.trim() !== base.size) out.size = row.size.trim();
  if (JSON.stringify(row.images) !== JSON.stringify(base.images)) out.images = row.images;
  // stock goes only when the manager changed it, with the number the screen showed
  if (row.quantity !== base.quantity) out.stock = { seen: count(row.orig), set: Number(row.quantity) };
  if (row.moveIn) return { moveIn: row.moveIn, ...out };
  return Object.keys(out).length ? { id: row.id, ...out } : null;
}

const whole = (v) => v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0;

/** Why this row cannot be saved, or "". Only what is new or changed is judged, so old odd data never blocks. */
export function rowProblem(row) {
  if (row.removed) return "";
  const change = rowChange(row);
  if (!change) return "";
  const fresh = !row.orig;
  const sent = (key) => fresh || key in change;
  if (sent("name") && !row.label.trim()) return "Give this option a name.";
  if (sent("price") && !whole(row.price)) return "Price must be whole taka, 0 or more.";
  if (row.cost !== "" && sent("cost") && !whole(row.cost)) return "Cost must be whole taka, 0 or more.";
  if (row.discount !== "" && sent("discount") && !(Number(row.discount) >= 0 && Number(row.discount) <= 100)) return "Discount is 0 to 100.";
  if (sent("stock") && !whole(row.quantity)) return "Stock must be a whole number, 0 or more.";
  if (sent("images") && !row.images.length) return "Add a photo.";
  return "";
}

export function saveRequest(groupId, shared, rows) {
  return {
    ...(groupId && { groupId }),
    shared,
    options: rows.filter((r) => !r.removed).map(rowChange).filter(Boolean),
    remove: rows.filter((r) => r.removed && r.id).map((r) => ({ id: r.id, action: r.removed })),
  };
}

/** After "stock changed": take the shop's current numbers, keeping every other edit. */
export function rebase(rows, products) {
  const byId = new Map(products.map((p) => [p._id, p]));
  const merged = rows.flatMap((row) => {
    if (!row.id) return [row];
    const now = byId.get(row.id);
    if (!now) return []; // removed elsewhere
    byId.delete(row.id);
    if (count(now) === count(row.orig)) return [row];
    // an edited stock is dropped too: the manager decides again from the current number
    return [{ ...row, orig: { ...row.orig, quantity: now.quantity }, quantity: text(count(now)), note: `Stock changed while you were editing: it is now ${count(now)}. Check it before saving.` }];
  });
  return [...merged, ...[...byId.values()].map(savedRow)];
}
