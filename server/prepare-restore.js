import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";

export async function prepareRestore(sourcePath, { pepperPath, root = join(homedir(), "Escala-backups") } = {}) {
  const source = new DatabaseSync(resolve(sourcePath), { readOnly: true });
  let directory;
  try {
    await mkdir(root, { recursive: true, mode: 0o700 });
    directory = join(root, `restauracao-${Date.now()}-${randomBytes(4).toString("hex")}`);
    await mkdir(directory, { mode: 0o700 });
    const databasePath = join(directory, "escala.sqlite");
    try {
      await backup(source, databasePath);
      const restored = new DatabaseSync(databasePath);
      try {
        if (Object.values(restored.prepare("PRAGMA integrity_check").get())[0] !== "ok") {
          throw new Error("O backup não passou na verificação de integridade.");
        }
        for (const table of ["accounts", "sessions", "attempts", "app_data"]) {
          if (!restored.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)) {
            throw new Error("O backup não contém as tabelas necessárias.");
          }
        }
        restored.prepare("SELECT username, role, active, pin_salt, pin_hash, invite_hash, invite_expires FROM accounts LIMIT 0").all();
        restored.prepare("SELECT token_hash, username, expires FROM sessions LIMIT 0").all();
        restored.prepare("SELECT subject, failures, blocked_until FROM attempts LIMIT 0").all();
        const row = restored.prepare("SELECT document, revision FROM app_data WHERE id = 'main'").get();
        if (row) {
          let document;
          try {
            document = JSON.parse(row.document);
          } catch {
            throw new Error("O documento do backup é inválido.");
          }
          if (!Number.isSafeInteger(row.revision) || row.revision < 1 ||
              !document || !Array.isArray(document.militares)) {
            throw new Error("O efetivo ou a revisão do backup é inválido.");
          }
        }
        const legacy = restored.prepare("SELECT 1 FROM accounts WHERE pin_hash IS NOT NULL AND pin_hash NOT LIKE 'scrypt$%' LIMIT 1").get();
        if (legacy) {
          if (!pepperPath) throw new Error("O backup exige a configuração anterior dos códigos.");
          const encoded = (await readFile(resolve(pepperPath), "utf8")).trim();
          if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw new Error("Configuração anterior inválida.");
          await writeFile(join(directory, "pepper"), encoded, { flag: "wx", mode: 0o600 });
        }
        restored.exec("PRAGMA secure_delete = ON; DELETE FROM sessions; VACUUM");
      } finally {
        restored.close();
      }
      return { directory, name: basename(directory) };
    } catch (error) {
      for (const name of ["escala.sqlite", "escala.sqlite-wal", "escala.sqlite-shm", "escala.sqlite-journal", "pepper"]) {
        await rm(join(directory, name), { force: true });
      }
      await rmdir(directory);
      throw error;
    }
  } finally {
    source.close();
  }
}
