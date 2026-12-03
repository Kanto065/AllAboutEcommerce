// Every request body is checked here, so wrong types and impossible numbers never reach the database.
import { z } from "zod";
import { DELIVERY_FEES } from "./money";
import { ORDER_STATUSES } from "./types";

// Forms send numbers as numbers or as numeric text. Anything else (blank, NaN, null) is an error, not 0.
const numeric = z
  .union([z.number(), z.string().trim().min(1).transform(Number)], { error: "must be a number" })
  .pipe(z.number({ error: "must be a number" }));
const price = numeric.pipe(z.number().int("must be whole taka").min(0, "cannot be negative"));
const stock = numeric.pipe(z.number().int("must be a whole number").min(0, "cannot be negative"));
const quantity = numeric.pipe(z.number().int("Quantity must be a positive number").positive("Quantity must be a positive number"));
const percent = z.preprocess((v) => (v === "" || v === null ? 0 : v), numeric.pipe(z.number().min(0).max(100, "cannot be over 100")));
const cost = z.preprocess((v) => (v === "" || v === null ? undefined : v), price.optional());

const text = z.string().trim().min(1, "is required");
const email = z.string().trim().pipe(z.email("must be an email address"));
const id = z.union([z.string().min(1), z.number()]).transform(String);
const images = z.array(z.string()).optional();
const optionalText = z.string().nullish().transform((v) => v ?? undefined);

export const userCreate = z.looseObject({ email });
export const userUpdate = z.object({ name: optionalText, phone: optionalText, location: optionalText, image: optionalText });
export const roleUpdate = z.object({ status: z.enum(["user", "admin"]) });

export const productCreate = z.looseObject({ name: text, price, quantity: stock, discount: percent.default(0), cost, images });
export const productUpdate = z.object({
  name: text.optional(), price: price.optional(), quantity: stock.optional(), discount: percent.optional(), cost,
  stockSeen: numeric.optional(),
  mainCategory: optionalText, category: optionalText, subCategory: z.string().optional(),
  description: z.string().optional(), details: z.string().optional(), variants: z.unknown().optional(), images,
});

const sharedInfo = z.looseObject({
  productGroupName: text, mainCategory: text, category: z.string().optional(), subCategory: z.string().nullish(),
  description: z.string().optional(), details: z.string().nullish(), groupImages: images,
});
export const groupCreate = z.object({
  sharedInfo,
  variants: z.array(z.looseObject({
    name: text, price, cost, quantity: stock, discount: percent.default(0), existingProductId: id.nullish(),
    images, variantAttributes: z.record(z.string(), z.unknown()).optional(),
  })).min(1, "needs at least one variant"),
});
export const groupUpdate = z.object({ sharedInfo });

// The product-with-options editor saves everything at once. Shared fields are all required so none is wiped by
// omission; category names are not trimmed because they must match the category list exactly.
const photos = z.array(z.string().min(1)).min(1, "needs a photo");
const groupOption = z.object({
  id: text.optional(), // an option of this product
  moveIn: text.optional(), // a separate product to bring in
  name: text.optional(), price: price.optional(), cost, discount: percent.optional(), images: photos.optional(),
  size: z.string().trim().max(60).optional(),
  quantity: stock.optional(), // new options only
  stock: z.object({ seen: numeric, set: stock }).optional(), // stock changes: what the screen showed, and the new count
});
export const groupSave = z.object({
  groupId: text.optional(),
  shared: z.object({
    productGroupName: text, mainCategory: z.string().min(1, "is required"), category: z.string(), subCategory: z.string(),
    description: z.string(), details: z.string(), groupImages: z.array(z.string().min(1)),
  }),
  options: z.array(groupOption).max(300),
  remove: z.array(z.object({ id: text, action: z.enum(["delete", "detach"]) })).max(300),
});
export const variantCreate = z.looseObject({ productGroupId: text, name: text, price, quantity: stock, discount: percent.default(0), cost, images });
export const variantUpdate = z.object({
  name: text.optional(), price: price.optional(), cost, quantity: stock.optional(), discount: percent.optional(),
  images, existingImages: images, variantAttributes: z.record(z.string(), z.unknown()).optional(),
  status: z.string().optional(), productGroupId: z.string().optional(), isMainProduct: z.boolean().optional(),
});

const variantRef = z.looseObject({ name: z.string().nullish() }).nullish();
export const cartWrite = z.object({ email, productId: id, quantity, variant: variantRef, code: optionalText });
export const wishWrite = z.looseObject({ email, productId: id });

const delivery = z.object({
  name: text,
  phone: z.string().transform((v) => v.replace(/[\s-]/g, "")).pipe(z.string().regex(/^(\+?88)?01\d{9}$/, "must be a Bangladeshi mobile number")),
  address: text,
  deliveryFee: numeric.pipe(z.number().refine((n) => (DELIVERY_FEES as readonly number[]).includes(n), `must be one of ${DELIVERY_FEES.join(", ")}`)),
});
export const cashOrder = delivery;
const orderLine = z.object({ productId: id, orderedQuantity: quantity, code: optionalText });
export const singleOrder = delivery.extend({ productId: id.optional(), orderedQuantity: quantity.optional(), code: optionalText, items: z.array(orderLine).optional() });
export const statusBack = z.object({ from: z.enum(ORDER_STATUSES), parcelCancelled: z.boolean().optional() });
export const statusUpdate = z.object({ status: z.enum(ORDER_STATUSES), paid: price.optional() });

// Pathao's own limits, checked here so a bad parcel never leaves.
const between = (min: number, max: number) => z.string().trim().min(min, `needs at least ${min} characters`).max(max, `can have at most ${max} characters`);
export const parcel = z.object({
  name: between(3, 100),
  phone: z.string().transform((v) => v.replace(/[\s()-]/g, "").replace(/^\+?88(?=01)/, "")).pipe(z.string().regex(/^01\d{9}$/, "must be an 11 digit mobile number")),
  address: between(10, 220),
  weight: numeric.pipe(z.number().min(0.5, "must be 0.5 to 10 kg").max(10, "must be 0.5 to 10 kg")),
  quantity: quantity.pipe(z.number().max(1000)),
  deliveryType: numeric.pipe(z.union([z.literal(48), z.literal(12)])),
  note: z.string().trim().max(250).default(""),
  paid: price,
});
export const parcelResolve = z.object({
  consignmentId: z.string().trim().regex(/^[A-Za-z0-9_-]{4,40}$/, "does not look like a consignment id").optional(),
  none: z.literal(true).optional(),
}).refine((v) => !v.consignmentId !== !v.none, "Enter the consignment id, or confirm that no parcel was made");

export const parcelSimulate = z.object({ event: z.string().startsWith("order.").max(60) });

// Pathao's webhook body. A field it sends oddly is dropped rather than failing the whole signal.
const said = (max: number) => z.union([z.string(), z.number()]).transform(String).pipe(z.string().trim().min(1).max(max)).optional().catch(undefined);
export const webhook = z.object({
  event: said(60), consignment_id: said(40), merchant_order_id: said(60), reason: said(500), invoice_id: said(60),
  collected_amount: z.coerce.number().min(0).optional().catch(undefined),
});

export const review = z.object({
  rating: numeric.pipe(z.number().int().min(1, "must be 1 to 5").max(5, "must be 1 to 5")),
  comment: z.string().max(5000).optional(), image: optionalText,
});
export const topSell = z.looseObject({ name: text, typ: text });
export const banner = z.looseObject({ image: text });
export const bannerUpdate = z.object({ image: text });
export const offerUpdate = z.object({ updateOffer: z.string().max(2000) });
export const categoryCreate = z.looseObject({ name: text });
export const categoryUpdate = z.looseObject({ name: text.optional(), image: z.string().optional(), mainCategory: z.string().optional(), category: z.string().optional() });
