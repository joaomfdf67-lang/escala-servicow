import { spawnSync } from "node:child_process";
import { access, readFile, readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const serviceWorker = await readFile(resolve(root, "sw.js"), "utf8");
const assetsMatch = serviceWorker.match(/const ASSETS = \[([\s\S]*?)\]\s*\.map/);

if (!assetsMatch) throw new Error("A lista de recursos offline do service worker não foi encontrada.");

const assetPaths = [...assetsMatch[1].matchAll(/'([^']*)'/g)]
  .map(match => match[1])
  .filter(Boolean);

for (const assetPath of assetPaths) {
  await access(resolve(root, assetPath));
}
await access(resolve(root, "status.html"));
await access(resolve(root, "js/status.js"));

const manifest = JSON.parse(await readFile(resolve(root, "manifest.json"), "utf8"));
if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
  throw new Error("O manifesto PWA precisa declarar pelo menos um ícone.");
}
for (const icon of manifest.icons) {
  if (typeof icon.src !== "string" || !icon.src) throw new Error("O manifesto PWA contém um ícone inválido.");
  await access(resolve(root, icon.src));
}

const fixture = JSON.parse(await readFile(resolve(root, "passagem/exemplos/efetivo-ficticio.json"), "utf8"));
const { migrateData, validateData } = await import("../js/domain.js");
if (fixture.militares?.length !== 40 || !validateData(migrateData(fixture))) {
  throw new Error("A fixture fictícia precisa conter 40 registros válidos.");
}

for (const directory of ["js", "server"]) {
  const entries = await readdir(resolve(root, directory), { withFileTypes: true });
  for (const entry of entries.filter(item => item.isFile() && item.name.endsWith(".js"))) {
    const file = resolve(root, directory, entry.name);
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      process.stderr.write(result.stderr || result.stdout);
      process.exit(result.status || 1);
    }
  }
}

console.log("Verificação de build estático concluída.");
