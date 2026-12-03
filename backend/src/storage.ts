import crypto from "node:crypto";
import type { Response } from "express";
import * as Minio from "minio";
import sharp from "sharp";

export const BUCKET = process.env.MINIO_BUCKET || "allabout-uploads";

export const minio = new Minio.Client({
  endPoint: process.env.MINIO_ENDPOINT || "localhost",
  port: Number(process.env.MINIO_PORT || 9000),
  useSSL: process.env.MINIO_USE_SSL === "true",
  accessKey: process.env.MINIO_ACCESS_KEY ?? "",
  secretKey: process.env.MINIO_SECRET_KEY ?? "",
});

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "image/avif": ".avif" };

export async function init() {
  if (!(await minio.bucketExists(BUCKET))) await minio.makeBucket(BUCKET);
}

// Standard web compression: fix phone rotation, fit within 2000px, WebP quality 82 (looks the same, ~5-10x smaller).
// GIFs are stored untouched so animations keep working.
const MAX_SIDE = 2000;
export async function compressImage(buffer: Buffer, mimetype: string) {
  if (mimetype === "image/gif") return { buffer, ext: ".gif", type: mimetype };
  const out = await sharp(buffer)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  return { buffer: out, ext: ".webp", type: "image/webp" };
}

// Stores an uploaded image and returns its public path. The bucket stays private: images are served by GET /uploads/:name.
export async function saveImage(file: { buffer: Buffer; mimetype: string }) {
  if (!EXT[file.mimetype]) throw Object.assign(new Error("Only JPEG, PNG, WebP, GIF or AVIF images are allowed"), { status: 400 });
  let img;
  try {
    img = await compressImage(file.buffer, file.mimetype);
  } catch {
    throw Object.assign(new Error("That file is not a readable image"), { status: 400 });
  }
  const name = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${img.ext}`;
  await minio.putObject(BUCKET, name, img.buffer, img.buffer.length, { "Content-Type": img.type });
  return { filename: name, url: `/uploads/${name}` };
}

export async function streamImage(name: string, res: Response) {
  if (!/^[\w.-]+$/.test(name)) return void res.sendStatus(404);
  try {
    const stat = await minio.statObject(BUCKET, name);
    res.set({
      "Content-Type": stat.metaData["content-type"] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "public, max-age=31536000, immutable", // names are unique, files never change
      "X-Content-Type-Options": "nosniff",
    });
    (await minio.getObject(BUCKET, name)).pipe(res);
  } catch (error) {
    const err = error as { code?: string };
    if (err.code === "NotFound" || err.code === "NoSuchKey") return void res.sendStatus(404);
    throw error;
  }
}

