import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const pepperFile = resolve(".local-data", "pepper");

export function localConfiguration() {
  const legacyDatabase = resolve(".local-data", "escala.sqlite");
  const newDatabase = resolve("data", "escala.db");
  const database = resolve(process.env.ESCALA_DATABASE ||
    (existsSync(legacyDatabase) || !existsSync(newDatabase) ? legacyDatabase : newDatabase));
  if (process.env.ESCALA_PIN_PEPPER) throw new Error("A instalação local não aceita pepper em variável de ambiente.");
  if (!existsSync(pepperFile)) {
    if (existsSync(database)) {
      const db = new DatabaseSync(database, { readOnly: true });
      try {
        const table = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'accounts'").get();
        if (table && db.prepare("SELECT 1 FROM accounts WHERE pin_hash IS NOT NULL AND pin_hash NOT LIKE 'scrypt$%' LIMIT 1").get()) {
          throw new Error("Há códigos legados sem a configuração anterior. Restaure-a antes de continuar.");
        }
      } finally {
        db.close();
      }
    }
    return { database, pepper: null };
  }
  const encoded = readFileSync(pepperFile, "utf8").trim();
  if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw new Error("Pepper local inválido.");
  return { database, pepper: Buffer.from(encoded, "base64") };
}
