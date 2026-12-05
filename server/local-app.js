import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApiHandler } from "./api.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const assets = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ...["index.html", "status.html"].map(name => [`/${name}`, [name, "text/html; charset=utf-8"]]),
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/manifest.json", ["manifest.json", "application/manifest+json"]],
  ...["icon-192.svg", "icon-512.svg"].map(name => [`/${name}`, [name, "image/svg+xml"]]),
  ["/sw.js", ["sw.js", "text/javascript; charset=utf-8"]],
  ["/prompt-ia.txt", ["prompt-ia.txt", "text/plain; charset=utf-8"]],
  ...["api-client", "auth", "domain", "main", "personnel", "personnel-pdf", "repository", "status", "strings", "theme", "ui"]
    .map(name => [`/js/${name}.js`, [`js/${name}.js`, "text/javascript; charset=utf-8"]]),
  ...["pdf.mjs", "pdf.worker.mjs"]
    .map(name => [`/vendor/pdfjs/${name}`, [`vendor/pdfjs/${name}`, "text/javascript; charset=utf-8"]]),
  ["/assets/fonts/BarlowSemiCondensed-Bold.ttf", ["assets/fonts/BarlowSemiCondensed-Bold.ttf", "font/ttf"]],
]);

export function createLocalApp({ accounts, dataStore, origin, intranetOrigins = [], cookieSecure = false, backupBeforeImport = null }) {
  const parsedOrigin = new URL(origin);
  if (parsedOrigin.protocol !== "http:" || parsedOrigin.hostname !== "127.0.0.1" || parsedOrigin.origin !== origin) {
    throw new Error("O servidor local exige uma origem HTTP em 127.0.0.1.");
  }
  const handlers = new Map();
  for (const candidate of [origin, ...intranetOrigins]) {
    const url = new URL(candidate);
    if (url.protocol !== "http:" || url.origin !== candidate || url.port !== parsedOrigin.port) {
      throw new Error("Origem de intranet inválida.");
    }
    handlers.set(url.host, createApiHandler({
      accounts, dataStore, origin: candidate, localHttpCookie: true,
      allowLocalIntranet: candidate !== origin, cookieSecure, sessionSeconds: 43200, localLoginList: true,
      backupBeforeImport,
    }));
  }
  return createServer(async (request, response) => {
    const api = handlers.get(request.headers.host);
    if (!api) {
      response.writeHead(400, { "Cache-Control": "no-store" }).end();
      return;
    }
    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      await api(request, response);
      return;
    }
    const asset = assets.get(url.pathname);
    if (!asset || !["GET", "HEAD"].includes(request.method)) {
      response.writeHead(404, { "Cache-Control": "no-store" }).end();
      return;
    }
    try {
      let body = await readFile(resolve(root, asset[0]));
      if (asset[1].startsWith("text/html")) {
        body = Buffer.from(body.toString("utf8").replace("; upgrade-insecure-requests", ""));
      }
      response.writeHead(200, {
        "Content-Type": asset[1],
        "Content-Length": body.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(request.method === "HEAD" ? undefined : body);
    } catch (error) {
      console.error("Não foi possível carregar um recurso da interface.", error.code);
      response.writeHead(500, { "Cache-Control": "no-store" }).end();
    }
  });
}
