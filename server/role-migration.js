import { DatabaseSync } from "node:sqlite";
import { backupLocalDatabase } from "./admin-recovery.js";

const migration = "001-operadores-administradores";

export async function migrateRoles(config, backupRoot) {
  const backupDirectory = await backupLocalDatabase(config, backupRoot);
  const db = new DatabaseSync(config.database);
  try {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
      const applied = Boolean(db.prepare("SELECT 1 FROM schema_migrations WHERE id = ?").get(migration));
      const hasAccounts = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'accounts'").get();
      if (!hasAccounts) throw new Error("Banco sem tabela de contas.");
      const hasSessions = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").get();
      if (hasSessions) db.exec("DELETE FROM sessions WHERE username IN (SELECT username FROM accounts WHERE role = 'operador')");
      const accounts = db.prepare("UPDATE accounts SET role = 'admin' WHERE role = 'operador'").run().changes;
      const hasData = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_data'").get();
      let people = 0;
      if (hasData) {
        const row = db.prepare("SELECT document FROM app_data WHERE id = 'main'").get();
        if (row) {
          const data = JSON.parse(row.document);
          if (!Array.isArray(data.militares)) throw new Error("Efetivo inválido no banco.");
          for (const person of data.militares) {
            if (person.papel === "operador") {
              person.papel = "admin";
              people += 1;
            }
          }
          if (people) db.prepare("UPDATE app_data SET document = ?, revision = revision + 1 WHERE id = 'main'").run(JSON.stringify(data));
        }
      }
      if (!applied) {
        db.prepare("INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)").run(migration, new Date().toISOString());
      }
      db.exec("COMMIT");
      return { alreadyApplied: applied && accounts === 0 && people === 0, backupDirectory, accounts, people };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}
