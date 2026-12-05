import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { loginNameForPersonnel } from "../js/auth.js";

export class SqliteDataStore {
  constructor(path, { syncAccounts = false } = {}) {
    this.db = new DatabaseSync(path);
    this.syncAccounts = syncAccounts;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_data (
        id TEXT PRIMARY KEY CHECK(id = 'main'),
        document TEXT NOT NULL,
        revision INTEGER NOT NULL
      );
    `);
  }

  close() {
    this.db.close();
  }

  health() {
    return this.db.prepare("SELECT 1 AS ok").get().ok === 1;
  }

  load() {
    const row = this.db.prepare("SELECT document, revision FROM app_data WHERE id = 'main'").get();
    return row ? { data: JSON.parse(row.document), revision: row.revision } : null;
  }

  async exportBackup() {
    if (!this.syncAccounts) throw new Error("Backup completo indisponível neste armazenamento.");
    const directory = await mkdtemp(join(tmpdir(), "escala-backup-"));
    const path = join(directory, "escala.sqlite");
    try {
      await backup(this.db, path);
      const copy = new DatabaseSync(path);
      try {
        copy.exec("PRAGMA secure_delete = ON; DELETE FROM sessions; VACUUM");
        if (Object.values(copy.prepare("PRAGMA integrity_check").get())[0] !== "ok") {
          throw new Error("Verificação de integridade do backup falhou.");
        }
      } finally {
        copy.close();
      }
      return await readFile(path);
    } finally {
      await rm(path, { force: true });
      await rm(`${path}-wal`, { force: true });
      await rm(`${path}-shm`, { force: true });
      await rm(`${path}-journal`, { force: true });
      await rmdir(directory);
    }
  }

  save(data, revision, { session, username } = {}) {
    const document = { ...data, atualizado: new Date().toISOString() };
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (this.syncAccounts) {
        const authorized = typeof session === "string" && this.db.prepare(`SELECT 1 FROM sessions
          JOIN accounts ON accounts.username = sessions.username
          WHERE sessions.token_hash = ? AND sessions.username = ? AND sessions.expires > ?
            AND accounts.active = 1 AND accounts.role = 'admin'`)
          .get(createHash("sha256").update(session).digest("hex"), username, Date.now());
        if (!authorized) {
          this.db.exec("ROLLBACK");
          return { error: "unauthorized" };
        }
      }
      const current = this.syncAccounts
        ? this.db.prepare("SELECT document FROM app_data WHERE id = 'main'").get()
        : null;
      const result = revision === 0
        ? this.db.prepare("INSERT OR IGNORE INTO app_data (id, document, revision) VALUES ('main', ?, 1)")
          .run(JSON.stringify(document))
        : this.db.prepare("UPDATE app_data SET document = ?, revision = revision + 1 WHERE id = 'main' AND revision = ?")
          .run(JSON.stringify(document), revision);
      if (!result.changes) {
        this.db.exec("ROLLBACK");
        return null;
      }
      if (this.syncAccounts && current) {
        const previous = JSON.parse(current.document);
        const nextById = new Map(document.militares.map(person => [person.id, person]));
        const setInactive = this.db.prepare("UPDATE accounts SET active = 0, invite_hash = NULL, invite_expires = NULL WHERE username = ?");
        const setActive = this.db.prepare("UPDATE accounts SET active = 1 WHERE username = ?");
        const setRole = this.db.prepare("UPDATE accounts SET role = ? WHERE username = ? AND role != ?");
        const revoke = this.db.prepare("DELETE FROM sessions WHERE username = ?");
        for (const oldPerson of previous.militares) {
          const nextPerson = nextById.get(oldPerson.id);
          const oldUsername = loginNameForPersonnel(oldPerson);
          const sameAccount = nextPerson && loginNameForPersonnel(nextPerson) === oldUsername;
          if (oldPerson.estado === "ativo" && (!sameAccount || nextPerson.estado !== "ativo")) {
            setInactive.run(oldUsername);
            revoke.run(oldUsername);
          } else if (sameAccount && nextPerson.estado === "ativo") {
            if (oldPerson.estado !== "ativo") setActive.run(oldUsername);
            if (setRole.run(nextPerson.papel, oldUsername, nextPerson.papel).changes) revoke.run(oldUsername);
          }
        }
      }
      const saved = this.db.prepare("SELECT revision FROM app_data WHERE id = 'main'").get();
      this.db.exec("COMMIT");
      return { data: document, revision: saved.revision };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}
