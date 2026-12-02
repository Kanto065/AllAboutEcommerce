const crypto = require("crypto");
const { Pool } = require("pg");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// ponytail: one JSONB document table per former MongoDB collection, so the API keeps returning the exact
// shapes the frontend already reads (_id, nested variants/images). Promote a field to a real column when a
// query needs it to be fast or constrained.
const TABLES = [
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

async function init() {
  for (const t of TABLES) {
    await pool.query(
      `CREATE TABLE IF NOT EXISTS ${t} (id text PRIMARY KEY, doc jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`
    );
  }
  for (const sql of INDEXES) await pool.query(sql);
}

const newId = () => crypto.randomBytes(12).toString("hex"); // same 24-hex shape as the old Mongo ObjectIds
const toDoc = (r) => ({ _id: r.id, ...r.doc });
const json = (v) => JSON.stringify(v);

// Every helper takes an optional client so routes can run several statements in one transaction.
async function find(table, where = "true", params = [], tail = "", c = pool) {
  const { rows } = await c.query(`SELECT id, doc FROM ${table} WHERE ${where} ${tail}`, params);
  return rows.map(toDoc);
}

async function findOne(table, where, params, c = pool) {
  return (await find(table, where, params, "LIMIT 1", c))[0] || null;
}

const findById = (table, id, c = pool) => findOne(table, "id = $1", [String(id)], c);

async function insert(table, doc, c = pool) {
  const { _id, ...rest } = doc || {}; // ids are always server-generated
  const id = newId();
  await c.query(`INSERT INTO ${table} (id, doc) VALUES ($1, $2::jsonb)`, [id, json(rest)]);
  return { acknowledged: true, insertedId: id };
}

async function insertMany(table, docs, c = pool) {
  const ids = [];
  for (const d of docs) ids.push((await insert(table, d, c)).insertedId);
  return { acknowledged: true, insertedCount: ids.length, insertedIds: ids };
}

// Shallow-merge `patch` into the matching documents (Mongo $set). Keys whose value is undefined are left alone.
async function update(table, where, params, patch, c = pool) {
  const { rowCount } = await c.query(
    `UPDATE ${table} SET doc = doc || $${params.length + 1}::jsonb WHERE ${where}`,
    [...params, json(patch)]
  );
  return { acknowledged: true, matchedCount: rowCount, modifiedCount: rowCount };
}

const updateById = (table, id, patch, c = pool) => update(table, "id = $1", [String(id)], patch, c);

async function remove(table, where, params, c = pool) {
  const { rowCount } = await c.query(`DELETE FROM ${table} WHERE ${where}`, params);
  return { acknowledged: true, deletedCount: rowCount };
}

const removeById = (table, id, c = pool) => remove(table, "id = $1", [String(id)], c);

// Change a product's stock by `delta`. A decrement only succeeds when enough stock is left.
async function adjustStock(productId, delta, c = pool) {
  const { rowCount } = await c.query(
    `UPDATE products
        SET doc = jsonb_set(doc, '{quantity}', to_jsonb(COALESCE(NULLIF(doc->>'quantity', '')::numeric, 0) + $2::numeric))
      WHERE id = $1 AND ($2::numeric >= 0 OR COALESCE(NULLIF(doc->>'quantity', '')::numeric, 0) + $2::numeric >= 0)`,
    [String(productId), delta]
  );
  return rowCount === 1;
}

async function transaction(fn) {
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

module.exports = {
  pool, init, newId, find, findOne, findById, insert, insertMany, update, updateById,
  remove, removeById, adjustStock, transaction,
};
