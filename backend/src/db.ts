import crypto from "node:crypto";
import { Pool, type PoolClient } from "pg";
import type { Product, Table, Tables } from "./types";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export type Queryable = Pool | PoolClient;

// ponytail: one JSONB document table per former MongoDB collection, so the API keeps returning the exact
// shapes the frontend already reads (_id, nested variants/images). Promote a field to a real column when a
// query needs it to be fast or constrained.
const TABLES: Table[] = [
  "products", "topsells", "maincategories", "categories", "subcategories", "users",
  "cart", "wish", "parsesproducts", "orders", "banners", "offertag", "reviews",
];

const INDEXES = [
  "CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (lower(doc->>'email'))",
  "CREATE INDEX IF NOT EXISTS products_name ON products ((doc->>'name'))",
  "CREATE INDEX IF NOT EXISTS products_group ON products ((doc->>'productGroupId'))",
  "CREATE INDEX IF NOT EXISTS cart_email ON cart (lower(doc->>'email'))",
  "CREATE INDEX IF NOT EXISTS wish_email ON wish (lower(doc->>'email'))",
  "CREATE INDEX IF NOT EXISTS orders_email ON orders (lower(doc->>'email'))",
  "CREATE INDEX IF NOT EXISTS parsesproducts_order ON parsesproducts ((doc->>'orderId'))",
  "CREATE INDEX IF NOT EXISTS reviews_product ON reviews ((doc->>'productId'))",
];

export async function init(): Promise<void> {
  for (const t of TABLES) {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS ${t} (id text PRIMARY KEY, doc jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`
    );
  }
  for (const sql of INDEXES) await pool.query(sql);
}

export const newId = (): string => crypto.randomBytes(12).toString("hex"); // same 24-hex shape as the old Mongo ObjectIds

// Some products imported from the old database hold numbers as text ("80"). Hand out real numbers.
const NUMBERS = ["price", "cost", "quantity", "discount"] as const;
function numbersOf(product: Product): Product {
  for (const key of NUMBERS) {
    const v: unknown = product[key];
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) product[key] = Number(v);
  }
  return product;
}

// Every helper takes an optional client so routes can run several statements in one transaction.
export async function find<T extends Table>(table: T, where = "true", params: unknown[] = [], tail = "", c: Queryable = pool): Promise<Tables[T][]> {
  const { rows } = await c.query<{ id: string; doc: object }>(`SELECT id, doc FROM ${table} WHERE ${where} ${tail}`, params);
  const docs = rows.map((r) => ({ _id: r.id, ...r.doc }) as unknown as Tables[T]);
  if (table === "products") docs.forEach((d) => numbersOf(d as Product));
  return docs;
}

export async function findOne<T extends Table>(table: T, where: string, params: unknown[], c: Queryable = pool, lock = ""): Promise<Tables[T] | null> {
  return (await find(table, where, params, `LIMIT 1 ${lock}`, c))[0] ?? null;
}

export const findById = <T extends Table>(table: T, id: unknown, c: Queryable = pool, lock = "") =>
  findOne(table, "id = $1", [String(id)], c, lock);

export async function insert(table: Table, doc: object, c: Queryable = pool) {
  const { _id, ...rest } = doc as { _id?: unknown }; // ids are always server-generated
  const id = newId();
  await c.query(`INSERT INTO ${table} (id, doc) VALUES ($1, $2::jsonb)`, [id, JSON.stringify(rest)]);
  return { acknowledged: true, insertedId: id };
}

export async function insertMany(table: Table, docs: object[], c: Queryable = pool) {
  const ids: string[] = [];
  for (const d of docs) ids.push((await insert(table, d, c)).insertedId);
  return { acknowledged: true, insertedCount: ids.length, insertedIds: ids };
}

/** Shallow-merge `patch` into the matching documents (Mongo $set). Keys whose value is undefined are left alone. */
export async function update(table: Table, where: string, params: unknown[], patch: object, c: Queryable = pool) {
  const { rowCount } = await c.query(
    `UPDATE ${table} SET doc = doc || $${params.length + 1}::jsonb WHERE ${where}`,
    [...params, JSON.stringify(patch)]
  );
  return { acknowledged: true, matchedCount: rowCount ?? 0, modifiedCount: rowCount ?? 0 };
}

export const updateById = (table: Table, id: unknown, patch: object, c: Queryable = pool) =>
  update(table, "id = $1", [String(id)], patch, c);

export async function remove(table: Table, where: string, params: unknown[], c: Queryable = pool) {
  const { rowCount } = await c.query(`DELETE FROM ${table} WHERE ${where}`, params);
  return { acknowledged: true, deletedCount: rowCount ?? 0 };
}

export const removeById = (table: Table, id: unknown, c: Queryable = pool) => remove(table, "id = $1", [String(id)], c);

/** Change a product's stock by `delta`. A decrement only succeeds when enough stock is left. */
export async function adjustStock(productId: unknown, delta: number, c: Queryable = pool): Promise<boolean> {
  const { rowCount } = await c.query(
    `UPDATE products
        SET doc = jsonb_set(doc, '{quantity}', to_jsonb(COALESCE(NULLIF(doc->>'quantity', '')::numeric, 0) + $2::numeric))
      WHERE id = $1 AND ($2::numeric >= 0 OR COALESCE(NULLIF(doc->>'quantity', '')::numeric, 0) + $2::numeric >= 0)`,
    [String(productId), delta]
  );
  return rowCount === 1;
}

export async function transaction<R>(fn: (c: PoolClient) => Promise<R>): Promise<R> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (err) {
    await c.query("ROLLBACK");
    throw err;
  } finally {
    c.release();
  }
}
