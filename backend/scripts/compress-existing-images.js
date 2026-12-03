// One-time: re-encode the existing images in MinIO with the same compression new uploads get, and point the
// database at the smaller copies. Originals are kept in MinIO (old links keep working). Safe to re-run.
//
//   docker compose run --rm allabout-api node scripts/compress-existing-images.js
require("dotenv").config();
const path = require("path");
const db = require("../dist/src/db");
const { minio, BUCKET, compressImage } = require("../dist/src/storage");

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif" };
const TABLES = ["products", "topsells", "maincategories", "categories", "subcategories", "users", "parsesproducts", "orders", "banners", "offertag", "reviews"];

const listNames = () =>
  new Promise((resolve, reject) => {
    const names = [];
    minio.listObjectsV2(BUCKET, "", true).on("data", (o) => names.push(o.name)).on("error", reject).on("end", () => resolve(names));
  });

const read = async (name) => {
  const chunks = [];
  for await (const c of await minio.getObject(BUCKET, name)) chunks.push(c);
  return Buffer.concat(chunks);
};

async function main() {
  const names = await listNames();
  const existing = new Set(names);
  const renamed = new Map(); // old name -> new .webp name
  let before = 0, after = 0;

  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!MIME[ext] || name.includes(".min.")) continue; // skip GIFs and our own outputs
    const target = `${path.basename(name, path.extname(name))}.min.webp`;
    const original = await read(name);
    before += original.length;
    if (existing.has(target)) {
      renamed.set(name, target);
      after += (await minio.statObject(BUCKET, target)).size;
      continue;
    }
    let small;
    try {
      small = await compressImage(original, MIME[ext]);
    } catch (err) {
      console.log(`skip ${name}: ${err.message}`);
      after += original.length;
      continue;
    }
    if (small.buffer.length >= original.length) {
      after += original.length; // already small; keep it
      continue;
    }
    await minio.putObject(BUCKET, target, small.buffer, small.buffer.length, { "Content-Type": small.type });
    renamed.set(name, target);
    after += small.buffer.length;
  }
  console.log(`images: ${renamed.size} compressed, ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);

  // Point every stored /uploads/<old> link at the compressed copy.
  const pattern = /\/uploads\/([\w.-]+)/g;
  let rows = 0;
  for (const table of TABLES) {
    const { rows: all } = await db.pool.query(`SELECT id, doc::text AS doc FROM ${table}`);
    for (const r of all) {
      const doc = r.doc.replace(pattern, (m, n) => (renamed.has(n) ? `/uploads/${renamed.get(n)}` : m));
      if (doc !== r.doc) {
        await db.pool.query(`UPDATE ${table} SET doc = $2::jsonb WHERE id = $1`, [r.id, doc]);
        rows++;
      }
    }
  }
  console.log(`database: ${rows} rows now use the compressed images`);
  await db.pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
