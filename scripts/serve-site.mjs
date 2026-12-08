// Minimal static file server for the GitHub Pages showcase in site/.
// Used for local verification only; GitHub Pages serves the same files directly.
//
//   node scripts/serve-site.mjs [port]
//
// Serves site/ at the root so relative asset paths behave exactly as they do
// under https://OWNER.github.io/REPOSITORY/ (all URLs in the site are relative).

import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "site");
const port = Number(process.argv[2] ?? process.env.SITE_PORT ?? 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".pdf": "application/pdf",
};

async function resolvePath(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const target = join(root, clean);
  if (!target.startsWith(root)) return null;

  const candidates = [target, join(target, "index.html"), `${target}.html`];
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

const server = createServer(async (request, response) => {
  const found = await resolvePath(request.url ?? "/");
  if (!found) {
    const notFound = join(root, "404.html");
    try {
      const info = await stat(notFound);
      response.writeHead(404, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": info.size,
      });
      createReadStream(notFound).pipe(response);
    } catch {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found\n");
    }
    return;
  }

  const info = await stat(found);
  response.writeHead(200, {
    "Content-Type": TYPES[extname(found).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": info.size,
    "Cache-Control": "no-store",
  });
  createReadStream(found).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`CivicLayer showcase: http://127.0.0.1:${port}/`);
});
