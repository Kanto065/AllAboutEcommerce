// TEST ONLY. A complete shop on this computer: the built website with a FAKE sign-in, the real API, and a
// throwaway PostgreSQL. Photos live in memory. Listens on 127.0.0.1 only. The Docker image leaves this folder
// out (.dockerignore) and vite.config.js never loads it, so none of this can reach a production build.
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { fakeSignIn } from "./fake-auth.js";

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backend = path.resolve(frontend, "../backend");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".json": "application/json", ".webmanifest": "application/manifest+json" };

async function buildSite(outDir, defaultUser) {
  const from = process.cwd();
  process.chdir(frontend); // Tailwind looks for the source files from here
  try {
    await build({ root: frontend, configFile: false, logLevel: "error", define: { "import.meta.env.VITE_API_URL": '""' }, plugins: [fakeSignIn(defaultUser), react()], build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 2000 } });
  } finally {
    process.chdir(from);
  }
}

/**
 * @param port        where to listen on 127.0.0.1
 * @param defaultUser who is signed in before anyone chooses ("" = nobody)
 * @param photo       optional async (name) => Buffer for photos that were not uploaded here
 * @param reset       optional async () => void, offered as POST /__test/reset
 */
export async function startShop({ port, defaultUser = "", photo, reset }) {
  const outDir = mkdtempSync(path.join(tmpdir(), "allabout-web-"));
  await buildSite(outDir, defaultUser);
  execFileSync(process.execPath, [path.join(backend, "node_modules/typescript/bin/tsc")], { cwd: backend, stdio: "inherit" });
  const t = await createRequire(import.meta.url)(path.join(backend, "dist/test/helpers.js")).start();

  const photos = new Map();
  const read = async (name) => {
    if (!photos.has(name) && photo && !/^w\d+-/.test(name)) photos.set(name, await photo(name));
    const buffer = photos.get(name);
    if (!buffer) throw Object.assign(new Error("no such photo"), { code: "NoSuchKey" });
    return buffer;
  };
  Object.assign(t.storage.minio, {
    putObject: async (_bucket, name, buffer) => { photos.set(name, buffer); },
    getObject: async (_bucket, name) => Readable.from([await read(name)]),
    statObject: async (_bucket, name) => ({ size: (await read(name)).length, metaData: { "content-type": "image/webp" } }),
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://shop");
    if (reset && req.method === "POST" && url.pathname === "/__test/reset") {
      await reset();
      return res.writeHead(204).end();
    }
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/uploads/")) {
      const forward = http.request(t.base + req.url.replace(/^\/api/, ""), { method: req.method, headers: req.headers }, (answer) => {
        res.writeHead(answer.statusCode, answer.headers);
        answer.pipe(res);
      });
      forward.on("error", () => res.writeHead(502).end());
      return req.pipe(forward);
    }
    // no offline cache here: it would keep serving an older build
    if (url.pathname === "/sw.js") return res.writeHead(200, { "content-type": "text/javascript" }).end("");
    let file = path.join(outDir, path.normalize(decodeURIComponent(url.pathname)));
    if (!file.startsWith(outDir) || !existsSync(file) || !statSync(file).isFile()) file = path.join(outDir, "index.html");
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));

  return {
    url: `http://127.0.0.1:${port}`,
    t,
    photos,
    async close() {
      server.closeAllConnections();
      server.close();
      await t.stop();
      rmSync(outDir, { recursive: true, force: true });
    },
  };
}
