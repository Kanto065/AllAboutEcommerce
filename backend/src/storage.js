const crypto = require("crypto");
const Minio = require("minio");

const BUCKET = process.env.MINIO_BUCKET || "allabout-uploads";

const minio = new Minio.Client({
  endPoint: process.env.MINIO_ENDPOINT || "localhost",
  port: Number(process.env.MINIO_PORT || 9000),
  useSSL: process.env.MINIO_USE_SSL === "true",
  accessKey: process.env.MINIO_ACCESS_KEY,
  secretKey: process.env.MINIO_SECRET_KEY,
});

const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/avif": ".avif" };

async function init() {
  if (!(await minio.bucketExists(BUCKET))) await minio.makeBucket(BUCKET);
}

// Stores an uploaded image and returns its public path. The bucket stays private: images are served by GET /uploads/:name.
async function saveImage(file) {
  const ext = EXT[file.mimetype];
  if (!ext) throw Object.assign(new Error("Only JPEG, PNG, WebP, GIF or AVIF images are allowed"), { status: 400 });
  const name = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
  await minio.putObject(BUCKET, name, file.buffer, file.size, { "Content-Type": file.mimetype });
  return { filename: name, url: `/uploads/${name}` };
}

async function streamImage(name, res) {
  if (!/^[\w.-]+$/.test(name)) return res.sendStatus(404);
  try {
    const stat = await minio.statObject(BUCKET, name);
    res.set({
      "Content-Type": stat.metaData["content-type"] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "public, max-age=31536000, immutable", // names are unique, files never change
      "X-Content-Type-Options": "nosniff",
    });
    (await minio.getObject(BUCKET, name)).pipe(res);
  } catch (err) {
    if (err.code === "NotFound" || err.code === "NoSuchKey") return res.sendStatus(404);
    throw err;
  }
}

module.exports = { minio, BUCKET, init, saveImage, streamImage };
