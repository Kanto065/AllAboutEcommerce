// One-time copy of the old MongoDB data into PostgreSQL, and of the old uploads/ folder into MinIO.
// Safe to re-run: rows and files that already exist are skipped.
//
//   MONGO_URI=... DATABASE_URL=... MINIO_*=... node scripts/migrate-from-mongo.js <path-to-old-uploads-folder>
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");
const db = require("../dist/src/db");
const storage = require("../dist/src/storage");

const OLD_IMAGE_HOST = /https?:\/\/server\.allaboutcraftbd\.(shop|com)\/uploads\//g;
const COLLECTIONS = [
  "products", "topsells", "maincategories", "categories", "subcategories", "users",
  "cart", "wish", "parsesproducts", "orders", "banners", "offertag", "reviews",
];
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".avif": "image/avif" };

// BSON -> plain JSON: ObjectIds become their hex string, dates ISO strings, old image URLs relative /uploads/ paths.
function plain(v) {
  if (v === null || v === undefined) return v;
  if (typeof v === "string") return v.replace(OLD_IMAGE_HOST, "/uploads/");
  if (v instanceof Date) return v.toISOString();
  if (v._bsontype === "ObjectId" || v._bsontype === "ObjectID") return v.toHexString();
  if (v._bsontype) return Number(v.toString()); // Decimal128, Long, Double
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}

async function main() {
  const uploadsDir = process.argv[2];
  const mongo = await MongoClient.connect(process.env.MONGO_URI);
  const source = mongo.db(process.env.MONGO_DB || "allaboutcraftbd");
  await db.init();
  await storage.init();

  for (const name of COLLECTIONS) {
    const docs = await source.collection(name).find().toArray();
    let added = 0;
    for (const { _id, ...doc } of docs) {
      const createdAt = _id?.getTimestamp ? _id.getTimestamp() : new Date();
      const { rowCount } = await db.pool.query(
        `INSERT INTO ${name} (id, doc, created_at) VALUES ($1, $2::jsonb, $3) ON CONFLICT DO NOTHING`,
        [plain(_id), JSON.stringify(plain(doc)), createdAt]
      );
      added += rowCount;
    }
    console.log(`${name}: ${docs.length} in MongoDB, ${added} added`);
  }
  await mongo.close();

  if (uploadsDir) {
    let added = 0;
    const files = fs.readdirSync(uploadsDir).filter((f) => MIME[path.extname(f).toLowerCase()]);
    for (const file of files) {
      try {
        await storage.minio.statObject(storage.BUCKET, file);
        continue; // already there
      } catch {}
      const full = path.join(uploadsDir, file);
      await storage.minio.fPutObject(storage.BUCKET, file, full, { "Content-Type": MIME[path.extname(file).toLowerCase()] });
      added++;
    }
    console.log(`images: ${files.length} in ${uploadsDir}, ${added} uploaded`);
  }
  await db.pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
