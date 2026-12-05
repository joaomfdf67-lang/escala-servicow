import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { findPersonByUsername } from "../js/auth.js";
import { derivePinHash, deriveSimplePinHash, validCredential, validCredentialInput, validPin, validUsername } from "./security.js";

const SESSION_MS = 12 * 60 * 60 * 1000;
const INVITATION_MS = 24 * 60 * 60 * 1000;
const LOCK_MS = 5 * 60 * 1000;
const digest = value => createHash("sha256").update(value).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export class Accounts {
  constructor(path, pepper = null) {
    if (pepper !== null && (!Buffer.isBuffer(pepper) || pepper.length < 32)) throw new Error("Configuração de autenticação inválida.");
    this.pepper = pepper;
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS accounts (
        username TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','operador','militar')),
        active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
        pin_salt TEXT, pin_hash TEXT, invite_hash TEXT, invite_expires INTEGER
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES accounts(username),
        expires INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS attempts (
        subject TEXT PRIMARY KEY, failures INTEGER NOT NULL, blocked_until INTEGER NOT NULL
      );
    `);
  }

  close() {
    this.db.close();
  }

  health() {
    return this.db.prepare("SELECT 1 AS ok").get().ok === 1;
  }

  loginCandidates() {
    return this.db.prepare("SELECT username FROM accounts WHERE active = 1 ORDER BY username").all()
      .map(({ username }) => ({ username, name: username.replace(/^grafex\./, "") }));
  }

  async hashNewPin(pin, salt) {
    return `scrypt$${(await deriveSimplePinHash(pin, salt)).toString("hex")}`;
  }

  async initializeFirstAdmin(username, pin) {
    if (!validUsername(username) || !validPin(pin)) throw new Error("Administrador ou código inválido.");
    const salt = randomBytes(16).toString("hex");
    const hash = await this.hashNewPin(pin, salt);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const count = this.db.prepare("SELECT COUNT(*) AS count FROM accounts").get().count;
      const hasData = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'app_data'").get();
      const stored = hasData && this.db.prepare("SELECT 1 FROM app_data LIMIT 1").get();
      if (count || stored) throw new Error("A inicialização exige um banco vazio.");
      this.db.prepare("INSERT INTO accounts (username, role, pin_salt, pin_hash) VALUES (?, 'admin', ?, ?)")
        .run(username, salt, hash);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  async matchesPin(pin, salt, storedHash) {
    if (!/^[a-f0-9]{32}$/i.test(salt) || !/^(?:scrypt\$)?[a-fA-F0-9]{64}$/.test(storedHash)) {
      throw new Error("Registro de autenticação inválido.");
    }
    const simple = storedHash.startsWith("scrypt$");
    if (!simple && !this.pepper) throw new Error("Configuração anterior necessária para este código.");
    const expected = Buffer.from(simple ? storedHash.slice(7) : storedHash, "hex");
    const actual = simple ? await deriveSimplePinHash(pin, salt) : await derivePinHash(this.pepper, pin, salt);
    return timingSafeEqual(expected, actual);
  }

  bootstrap(username) {
    if (!validUsername(username)) throw new Error("Login inválido. Use grafex.nome.");
    const invitation = token();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      if (this.db.prepare("SELECT COUNT(*) AS count FROM accounts").get().count !== 0) {
        throw new Error("O administrador inicial só pode ser criado em um banco vazio.");
      }
      this.db.prepare("INSERT INTO accounts (username, role, invite_hash, invite_expires) VALUES (?, 'admin', ?, ?)")
        .run(username, digest(invitation), Date.now() + INVITATION_MS);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
    return invitation;
  }

  createAccount(username, role) {
    if (!validUsername(username) || !["admin", "militar"].includes(role)) return false;
    try {
      this.db.prepare("INSERT INTO accounts (username, role) VALUES (?, ?)").run(username, role);
      return true;
    } catch (error) {
      if (error.code === "ERR_SQLITE_ERROR" && /UNIQUE constraint failed/.test(error.message)) return false;
      throw error;
    }
  }

  setRole(username, role, actor) {
    if (!validUsername(username) || !["admin", "militar"].includes(role) || username === actor) return false;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.db.prepare("SELECT role FROM accounts WHERE username = ?").get(username);
      if (!current) {
        this.db.exec("ROLLBACK");
        return false;
      }
      if (current.role !== role) {
        this.db.prepare("UPDATE accounts SET role = ? WHERE username = ?").run(role, username);
        this.db.prepare("DELETE FROM sessions WHERE username = ?").run(username);
      }
      this.db.exec("COMMIT");
      return true;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  createMilitaryAccounts(usernames) {
    if (!Array.isArray(usernames) || usernames.length === 0 || usernames.length > 250 ||
        usernames.some(username => !validUsername(username)) || new Set(usernames).size !== usernames.length) {
      return false;
    }

    this.db.exec("BEGIN IMMEDIATE");
    try {
      const placeholders = usernames.map(() => "?").join(", ");
      const existing = this.db.prepare(`SELECT username FROM accounts WHERE username IN (${placeholders})`).all(...usernames);
      if (existing.length) {
        this.db.exec("ROLLBACK");
        return false;
      }

      const insert = this.db.prepare("INSERT INTO accounts (username, role) VALUES (?, 'militar')");
      for (const username of usernames) insert.run(username);
      this.db.exec("COMMIT");
      return usernames.length;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  issueInvitation(username) {
    if (!validUsername(username)) return null;
    const invitation = token();
    const result = this.db.prepare("UPDATE accounts SET active = 1, invite_hash = ?, invite_expires = ? WHERE username = ?")
      .run(digest(invitation), Date.now() + INVITATION_MS, username);
    return result.changes ? invitation : null;
  }

  async adminSetPin(username, pin) {
    if (!validUsername(username) || !validCredential(pin)) return false;
    const salt = randomBytes(16).toString("hex");
    const hash = await this.hashNewPin(pin, salt);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const updated = this.db.prepare(`UPDATE accounts SET pin_salt = ?, pin_hash = ?, invite_hash = NULL, invite_expires = NULL
        WHERE username = ? AND active = 1`).run(salt, hash, username);
      if (updated.changes) {
        this.db.prepare("DELETE FROM sessions WHERE username = ?").run(username);
        this.db.prepare("DELETE FROM attempts WHERE subject = ?").run(`account:${username}`);
      }
      this.db.exec("COMMIT");
      return updated.changes === 1;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  async generatePersonnelPins(targets, revision, session, suppliedPin = null) {
    if (suppliedPin !== null && (targets.length !== 1 || !validCredential(suppliedPin))) return { error: "invalid_pin" };
    const generated = [];
    for (const target of targets) {
      let pin = suppliedPin;
      if (pin === null) {
        do {
          pin = String(randomInt(10000)).padStart(4, "0");
        } while (!validPin(pin));
      }
      const salt = randomBytes(16).toString("hex");
      generated.push({ ...target, pin, salt, hash: await this.hashNewPin(pin, salt) });
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const row = this.db.prepare("SELECT document, revision FROM app_data WHERE id = 'main'").get();
      if (!row || row.revision !== revision) {
        this.db.exec("ROLLBACK");
        return { error: "revision_conflict" };
      }
      const authorized = this.db.prepare(`SELECT accounts.username FROM sessions JOIN accounts ON accounts.username = sessions.username
        WHERE sessions.token_hash = ? AND sessions.expires > ? AND accounts.active = 1 AND accounts.role = 'admin'`)
        .get(digest(session), Date.now());
      if (!authorized) {
        this.db.exec("ROLLBACK");
        return { error: "unauthorized" };
      }
      const document = JSON.parse(row.document);
      const actor = findPersonByUsername(document, authorized.username);
      if (!actor || !Array.isArray(document.historico_efetivo)) {
        throw new Error("Documento de efetivo inválido para registro de códigos.");
      }
      const people = generated.map(item => document.militares.find(person => person.id === item.id));
      if (people.some(person => !person)) throw new Error("Militar ausente no documento de efetivo.");
      const ids = new Set(document.historico_efetivo.map(entry => entry.id));
      let id = Date.now();
      const activity = people.map(person => {
        while (ids.has(id)) id += 1;
        const entry = {
          id, data_hora: new Date().toISOString(), acao: "Código definido ou renovado",
          posto: person.posto, guerra: person.guerra, militar_id: person.id, feito_por: actor.id,
        };
        ids.add(id);
        id += 1;
        return entry;
      });
      const upsert = this.db.prepare(`INSERT INTO accounts (username, role, active, pin_salt, pin_hash)
        VALUES (?, ?, 1, ?, ?) ON CONFLICT(username) DO UPDATE SET role = excluded.role, active = 1,
        pin_salt = excluded.pin_salt, pin_hash = excluded.pin_hash, invite_hash = NULL, invite_expires = NULL`);
      const sessions = this.db.prepare("DELETE FROM sessions WHERE username = ?");
      const attempts = this.db.prepare("DELETE FROM attempts WHERE subject = ?");
      for (const item of generated) {
        upsert.run(item.username, item.role, item.salt, item.hash);
        sessions.run(item.username);
        attempts.run(`account:${item.username}`);
      }
      document.historico_efetivo.push(...activity);
      const updated = this.db.prepare("UPDATE app_data SET document = ?, revision = revision + 1 WHERE id = 'main' AND revision = ?")
        .run(JSON.stringify(document), revision);
      if (updated.changes !== 1) throw new Error("Não foi possível registrar a alteração de códigos.");
      this.db.exec("COMMIT");
      return { codes: generated.map(({ id, pin }) => ({ id, pin })), revision: revision + 1, activity };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  async changePin(username, currentPin, newPin, ip) {
    if (!validUsername(username) || !validCredential(newPin)) return { error: "invalid" };
    const now = Date.now();
    const subjects = [`account:${username}`];
    if (this.blocked(subjects, now)) return { error: "blocked" };
    const account = this.db.prepare("SELECT pin_salt, pin_hash FROM accounts WHERE username = ? AND active = 1").get(username);
    if (!account?.pin_hash || !account.pin_salt || !validCredentialInput(currentPin)) {
      this.failure(subjects, now);
      return { error: "invalid" };
    }
    if (!await this.matchesPin(currentPin, account.pin_salt, account.pin_hash)) {
      this.failure(subjects, now);
      return { error: "invalid" };
    }
    const salt = randomBytes(16).toString("hex");
    const hash = await this.hashNewPin(newPin, salt);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const updated = this.db.prepare(`UPDATE accounts SET pin_salt = ?, pin_hash = ?, invite_hash = NULL, invite_expires = NULL
        WHERE username = ? AND active = 1 AND pin_hash = ?`).run(salt, hash, username, account.pin_hash);
      if (updated.changes) {
        this.db.prepare("DELETE FROM sessions WHERE username = ?").run(username);
        this.db.prepare("DELETE FROM attempts WHERE subject = ?").run(`account:${username}`);
      }
      this.db.exec("COMMIT");
      return updated.changes === 1 ? { ok: true } : { error: "invalid" };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  deactivate(username, actor) {
    if (!validUsername(username) || username === actor) return false;
    const result = this.db.prepare("UPDATE accounts SET active = 0, invite_hash = NULL, invite_expires = NULL WHERE username = ? AND active = 1")
      .run(username);
    if (result.changes) this.db.prepare("DELETE FROM sessions WHERE username = ?").run(username);
    return result.changes === 1;
  }

  blocked(subjects, now) {
    return subjects.some(subject => (this.db.prepare("SELECT blocked_until FROM attempts WHERE subject = ?").get(subject)?.blocked_until || 0) > now);
  }

  failure(subjects, now) {
    const read = this.db.prepare("SELECT failures, blocked_until FROM attempts WHERE subject = ?");
    const write = this.db.prepare(`INSERT INTO attempts (subject, failures, blocked_until) VALUES (?, ?, ?)
      ON CONFLICT(subject) DO UPDATE SET failures = excluded.failures, blocked_until = excluded.blocked_until`);
    for (const subject of subjects) {
      const current = read.get(subject);
      const failures = (current?.blocked_until && current.blocked_until <= now ? 0 : current?.failures || 0) + 1;
      write.run(subject, failures >= 5 ? 0 : failures, failures >= 5 ? now + LOCK_MS : 0);
    }
  }

  async authenticate(username, pin, invitation, ip) {
    const now = Date.now();
    const validName = validUsername(username);
    const subjects = [`account:${validName ? username : "invalid"}`];
    if (this.blocked(subjects, now)) return { error: "blocked" };
    const account = validName ? this.db.prepare("SELECT * FROM accounts WHERE username = ? AND active = 1").get(username) : null;
    let success = false;
    let authenticatedHash = null;
    if (invitation !== undefined) {
      if (account && validPin(pin) && typeof invitation === "string" && tokenPattern.test(invitation) &&
          account.invite_hash && account.invite_expires > now) {
        const expected = Buffer.from(account.invite_hash, "hex");
        const actual = Buffer.from(digest(invitation), "hex");
        if (timingSafeEqual(expected, actual)) {
          const salt = randomBytes(16).toString("hex");
          const hash = await this.hashNewPin(pin, salt);
          this.db.exec("BEGIN IMMEDIATE");
          try {
            const result = this.db.prepare(`UPDATE accounts SET pin_salt = ?, pin_hash = ?, invite_hash = NULL, invite_expires = NULL
              WHERE username = ? AND active = 1 AND invite_hash = ? AND invite_expires > ?`)
              .run(salt, hash, username, account.invite_hash, now);
            success = result.changes === 1;
            if (success) authenticatedHash = hash;
            if (success) this.db.prepare("DELETE FROM sessions WHERE username = ?").run(username);
            this.db.exec("COMMIT");
          } catch (error) {
            this.db.exec("ROLLBACK");
            throw error;
          }
        }
      }
    } else if (account?.pin_hash && account.pin_salt && validCredentialInput(pin)) {
      success = await this.matchesPin(pin, account.pin_salt, account.pin_hash);
      if (success) authenticatedHash = account.pin_hash;
    }
    if (!success) {
      this.failure(subjects, now);
      return { error: "invalid" };
    }
    const session = token();
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const current = this.db.prepare("SELECT role FROM accounts WHERE username = ? AND active = 1 AND pin_hash = ?")
        .get(username, authenticatedHash);
      if (!current) {
        this.failure(subjects, now);
        this.db.exec("COMMIT");
        return { error: "invalid" };
      }
      this.db.prepare("DELETE FROM attempts WHERE subject = ?").run(`account:${username}`);
      this.db.prepare("DELETE FROM sessions WHERE expires <= ?").run(now);
      this.db.prepare("INSERT INTO sessions (token_hash, username, expires) VALUES (?, ?, ?)")
        .run(digest(session), username, now + SESSION_MS);
      this.db.exec("COMMIT");
      return { session, user: { username, role: current.role } };
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  session(session) {
    if (typeof session !== "string" || !tokenPattern.test(session)) return null;
    const row = this.db.prepare(`SELECT accounts.username, accounts.role FROM sessions
      JOIN accounts ON accounts.username = sessions.username
      WHERE sessions.token_hash = ? AND sessions.expires > ? AND accounts.active = 1`)
      .get(digest(session), Date.now());
    return row ? { username: row.username, role: row.role } : null;
  }

  logout(session) {
    if (typeof session === "string" && tokenPattern.test(session)) {
      this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(digest(session));
    }
  }
}
