import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { findPersonByUsername, loginNameForPersonnel } from "../js/auth.js";
import { validPin, validUsername } from "./security.js";

export function recoveryCandidates(db) {
  const hasDataTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_data'").get();
  const row = hasDataTable && db.prepare("SELECT document FROM app_data WHERE id = 'main'").get();
  if (!row) {
    return db.prepare("SELECT username, role FROM accounts WHERE active = 1 ORDER BY username").all()
      .map(account => ({ username: account.username, label: account.username.replace(/^grafex\./, ""), role: account.role }));
  }
  const data = JSON.parse(row.document);
  if (!Array.isArray(data.militares)) throw new Error("Efetivo inválido no banco.");
  const accounts = new Map(db.prepare("SELECT username, role FROM accounts WHERE active = 1").all()
    .map(account => [account.username, account.role]));
  return data.militares.filter(person => person.estado === "ativo").map(person => ({
    username: loginNameForPersonnel(person),
    label: person.guerra,
  })).filter(person => validUsername(person.username) && findPersonByUsername(data, person.username))
    .map(person => ({ ...person, role: accounts.get(person.username) || null }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

export async function backupLocalDatabase(config, root = join(homedir(), "Escala-backups")) {
  if (!existsSync(config.database)) throw new Error("Banco local ausente.");
  const date = new Date().toISOString().replace(/[:.]/g, "-");
  const directory = join(root, `escala-${date}-${randomBytes(4).toString("hex")}`);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const source = new DatabaseSync(config.database, { readOnly: true });
  try {
    await backup(source, join(directory, "escala.sqlite"));
  } finally {
    source.close();
  }
  const saved = new DatabaseSync(join(directory, "escala.sqlite"), { readOnly: true });
  try {
    if (Object.values(saved.prepare("PRAGMA integrity_check").get())[0] !== "ok") {
      throw new Error("A verificação do backup falhou.");
    }
  } finally {
    saved.close();
  }
  if (config.pepper) writeFileSync(join(directory, "pepper"), config.pepper.toString("base64"), { flag: "wx", mode: 0o600 });
  return directory;
}

export async function recoverAdministrator(accounts, username, pin) {
  if (!validUsername(username) || !validPin(pin)) throw new Error("Seleção ou código inválido.");
  const salt = randomBytes(16).toString("hex");
  const hash = await accounts.hashNewPin(pin, salt);
  accounts.db.exec("BEGIN IMMEDIATE");
  try {
    if (!recoveryCandidates(accounts.db).some(candidate => candidate.username === username)) {
      throw new Error("O militar selecionado não está mais ativo no efetivo.");
    }
    accounts.db.prepare(`INSERT INTO accounts (username, role, active, pin_salt, pin_hash)
      VALUES (?, 'admin', 1, ?, ?)
      ON CONFLICT(username) DO UPDATE SET role = 'admin', active = 1,
        pin_salt = excluded.pin_salt, pin_hash = excluded.pin_hash,
        invite_hash = NULL, invite_expires = NULL`).run(username, salt, hash);
    accounts.db.prepare("DELETE FROM sessions WHERE username = ?").run(username);
    accounts.db.exec("DELETE FROM attempts");
    accounts.db.exec("COMMIT");
  } catch (error) {
    accounts.db.exec("ROLLBACK");
    throw error;
  }
}
