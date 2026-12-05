import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".ttf", "font/ttf"],
]);

createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname).replace(/^\/+/, "");
  } catch {
    response.writeHead(400).end();
    return;
  }
  const file = resolve(root, pathname || "index.html");
  if (file !== root && !file.startsWith(`${root}${sep}`)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error("Not a file");
    const headers = {
      "Content-Type": contentTypes.get(extname(file).toLowerCase()) || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    };
    if (extname(file).toLowerCase() === ".html") {
      // Local HTTP tests cannot use the production-only HTTPS upgrade directive.
      const body = readFileSync(file, "utf8").replace("; upgrade-insecure-requests", "");
      response.writeHead(200, { ...headers, "Content-Length": Buffer.byteLength(body) });
      response.end(body);
      return;
    }
    response.writeHead(200, {
      "Content-Length": stats.size,
      ...headers,
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(4173, "127.0.0.1");
