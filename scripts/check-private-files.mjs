import { execFileSync, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const allowedFiles = new Set(["tests/efetivo-sintetico.pdf", ".clasp.json.example"]);

export function privatePath(path) {
  const normalized = path.replaceAll("\\", "/").toLowerCase();
  if (allowedFiles.has(normalized)) return false;
  const parts = normalized.split("/");
  const name = parts.at(-1);
  return parts.some(part => [".local-data", "data", "backups", "segredos", "codigos-impressos"].includes(part)) ||
    /^\.env(?:\.|$)/.test(name) ||
    /^\.clasp(?:rc)?(?:\.|$)/.test(name) ||
    /^(?:credentials|token)\.json$/.test(name) ||
    /^client_secret.*\.json$/.test(name) ||
    /\.(?:pdf|csv|db|sqlite|sqlite3|pem|key|p12|pfx)(?:-(?:wal|shm|journal))?$/.test(name);
}

function checkFiles(mode) {
  if (!["--staged", "--tracked"].includes(mode)) throw new Error("Informe --staged ou --tracked.");
  const args = mode === "--staged"
    ? ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]
    : ["ls-files", "-z"];
  const files = execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
  const blocked = files.filter(privatePath);
  const patterns = [
    "-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----",
    "AIza[0-9A-Za-z_-]{35}",
    "gh[pousr]_[0-9A-Za-z]{36,}",
    "github_pat_[0-9A-Za-z_]{40,}",
    "xox[baprs]-[0-9A-Za-z-]{20,}",
  ];
  const scan = files.length
    ? spawnSync("git", ["grep", "--cached", "-I", "-l", "-z", "-E", ...patterns.flatMap(pattern => ["-e", pattern]), "--", ...files], { encoding: "utf8" })
    : { status: 1, stdout: "" };
  if (scan.error) throw scan.error;
  if (scan.status !== 0 && scan.status !== 1) throw new Error("Não foi possível verificar conteúdo no índice Git.");
  const matches = scan.stdout.split("\0").filter(Boolean);
  if (files.includes(".clasp.json.example")) {
    const example = JSON.parse(execFileSync("git", ["show", ":.clasp.json.example"], { encoding: "utf8" }));
    if (example.scriptId !== "") matches.push(".clasp.json.example");
  }
  if (blocked.length) {
    console.error(`Verificação recusou ${blocked.length} arquivo(s) de tipo ou localização privada; os caminhos não são exibidos.`);
    process.exitCode = 1;
  }
  if (matches.length) {
    console.error(`Verificação recusou ${matches.length} arquivo(s) com padrão de credencial ou identificador privado; os valores e caminhos não são exibidos.`);
    process.exitCode = 1;
  }
  if (!process.exitCode) {
    console.log("Verificação de caminhos privados aprovada.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkFiles(process.argv[2]);
}
