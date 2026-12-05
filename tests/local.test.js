import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { scryptSync } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { backupLocalDatabase, recoverAdministrator, recoveryCandidates } from "../server/admin-recovery.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";
import { derivePinHash } from "../server/security.js";
import { migrateRoles } from "../server/role-migration.js";

const setup = fileURLToPath(new URL("../server/local-setup.js", import.meta.url));
const initialPin = fileURLToPath(new URL("../server/local-set-initial-pin.js", import.meta.url));
const adminReset = fileURLToPath(new URL("../server/admin-reset.js", import.meta.url));
const initialize = fileURLToPath(new URL("../server/local-initialize.js", import.meta.url));

test("first administrator is initialized only in an empty database without an invitation", async () => {
  const accounts = new Accounts(":memory:");
  try {
    await accounts.initializeFirstAdmin("grafex.exemplosintetico", "6394");
    const account = accounts.db.prepare("SELECT role, pin_hash, invite_hash FROM accounts").get();
    assert.equal(account.role, "admin");
    assert.match(account.pin_hash, /^scrypt\$/);
    assert.equal(account.invite_hash, null);
    assert.ok((await accounts.authenticate("grafex.exemplosintetico", "6394", undefined, "127.0.0.1")).session);
    await assert.rejects(accounts.initializeFirstAdmin("grafex.outro", "7482"), /banco vazio/);
    assert.equal(accounts.db.prepare("SELECT COUNT(*) AS count FROM accounts").get().count, 1);
  } finally {
    accounts.close();
  }
});

test("first initialization refuses redirected input without creating a database", t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-first-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.ESCALA_PIN_PEPPER;
  delete env.ESCALA_DATABASE;
  const result = spawnSync(process.execPath, [initialize], { cwd, env, input: "Exemplo\n", encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /terminal privado/);
  assert.equal(existsSync(join(cwd, ".local-data", "escala.sqlite")), false);
});

test("local commands locate the new database without overriding an existing legacy installation", t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-config-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.ESCALA_PIN_PEPPER;
  delete env.ESCALA_DATABASE;
  mkdirSync(join(cwd, "data"));
  const modern = join(cwd, "data", "escala.db");
  new DatabaseSync(modern).close();
  const moduleUrl = new URL("../server/local-config.js", import.meta.url).href;
  const resolveDatabase = () => spawnSync(process.execPath, ["--input-type=module", "-e",
    `import { localConfiguration } from ${JSON.stringify(moduleUrl)}; console.log(localConfiguration().database);`,
  ], { cwd, env, encoding: "utf8" });
  assert.equal(resolveDatabase().stdout.trim(), modern);
  mkdirSync(join(cwd, ".local-data"));
  const legacy = join(cwd, ".local-data", "escala.sqlite");
  new DatabaseSync(legacy).close();
  assert.equal(resolveDatabase().stdout.trim(), legacy);
});

test("first administrator initialization refuses a database with existing roster data", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-first-data-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const database = join(cwd, "escala.sqlite");
  const accounts = new Accounts(database);
  const store = new SqliteDataStore(database);
  try {
    store.save({ militares: [] }, 0);
    await assert.rejects(accounts.initializeFirstAdmin("grafex.exemplosintetico", "6394"), /banco vazio/);
    assert.equal(accounts.db.prepare("SELECT COUNT(*) AS count FROM accounts").get().count, 0);
    assert.equal(store.load().revision, 1);
  } finally {
    store.close();
    accounts.close();
  }
});

test("local setup needs no pepper for new accounts and never recreates the first admin", t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-local-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.ESCALA_PIN_PEPPER;
  delete env.ESCALA_DATABASE;
  const run = () => spawnSync(process.execPath, [setup, "grafex.exemplosintetico"], { cwd, env, encoding: "utf8" });
  const first = run();
  assert.equal(first.status, 0);
  const pepperFile = join(cwd, ".local-data", "pepper");
  const invitationFile = join(cwd, ".local-data", "convite-admin.txt");
  const invitation = readFileSync(invitationFile, "utf8");
  assert.equal(first.stdout.includes(invitation), false);
  assert.equal(existsSync(pepperFile), false);
  const withLegacyEnvironment = spawnSync(process.execPath, [setup, "grafex.exemplosintetico"], {
    cwd, env: { ...env, ESCALA_PIN_PEPPER: Buffer.alloc(32, 1).toString("base64") }, encoding: "utf8",
  });
  assert.notEqual(withLegacyEnvironment.status, 0);
  assert.match(withLegacyEnvironment.stderr, /não aceita pepper em variável de ambiente/);
  assert.equal(run().status, 1);
  assert.equal(readFileSync(invitationFile, "utf8"), invitation);
  unlinkSync(invitationFile);
  assert.equal(run().status, 1);
  assert.equal(existsSync(invitationFile), false);
  assert.equal(existsSync(pepperFile), false);
});

test("local setup refuses a missing legacy configuration when legacy credentials exist", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-local-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, ".local-data"));
  const accounts = new Accounts(join(cwd, ".local-data", "escala.sqlite"), Buffer.alloc(32, 4));
  const username = "grafex.exemplosintetico";
  const salt = "b".repeat(32);
  accounts.createAccount(username, "admin");
  const hash = (await derivePinHash(Buffer.alloc(32, 4), "6394", salt)).toString("hex");
  accounts.db.prepare("UPDATE accounts SET pin_salt = ?, pin_hash = ? WHERE username = ?").run(salt, hash, username);
  accounts.close();
  const env = { ...process.env };
  delete env.ESCALA_PIN_PEPPER;
  delete env.ESCALA_DATABASE;
  const result = spawnSync(process.execPath, [setup, "grafex.exemplosintetico"], { cwd, env, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.equal(existsSync(join(cwd, ".local-data", "pepper")), false);
});

test("local initial PIN is provided privately and cannot reset an activated admin", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-local-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env };
  delete env.ESCALA_PIN_PEPPER;
  delete env.ESCALA_DATABASE;
  const username = "grafex.exemplosintetico";
  assert.equal(spawnSync(process.execPath, [setup, username], { cwd, env }).status, 0);
  const pin = "6394";
  const run = () => spawnSync(process.execPath, [initialPin], { cwd, env, input: `${pin}\n`, encoding: "utf8" });
  const first = run();
  assert.equal(first.status, 0);
  assert.equal(first.stdout.includes(pin), false);
  assert.equal(run().status, 1);
  const accounts = new Accounts(join(cwd, ".local-data", "escala.sqlite"));
  try {
    assert.ok((await accounts.authenticate(username, pin, undefined, "192.0.2.1")).session);
  } finally {
    accounts.close();
  }
});

test("admin recovery backs up the database, clears blocks and invalidates prior sessions", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-recovery-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const pepper = Buffer.alloc(32, 7);
  const database = join(cwd, "escala.sqlite");
  const accounts = new Accounts(database, pepper);
  const store = new SqliteDataStore(database);
  const username = "grafex.exemplosintetico";
  try {
    accounts.bootstrap(username);
    await accounts.adminSetPin(username, "6394");
    const previous = await accounts.authenticate(username, "6394", undefined, "192.0.2.1");
    accounts.failure([`account:${username}`, "ip:192.0.2.1"], Date.now());
    const dir = await backupLocalDatabase({ database, pepper }, join(cwd, "backups"));
    const saved = new DatabaseSync(join(dir, "escala.sqlite"), { readOnly: true });
    try {
      assert.equal(saved.prepare("SELECT COUNT(*) AS count FROM attempts").get().count, 2);
      assert.equal(saved.prepare("SELECT COUNT(*) AS count FROM sessions").get().count, 1);
      assert.deepEqual(Buffer.from(readFileSync(join(dir, "pepper"), "utf8"), "base64"), pepper);
    } finally {
      saved.close();
    }
    const withoutLegacy = await backupLocalDatabase({ database, pepper: null }, join(cwd, "backups"));
    assert.equal(existsSync(join(withoutLegacy, "pepper")), false);
    await recoverAdministrator(accounts, username, "7482");
    assert.equal(accounts.session(previous.session), null);
    assert.equal(accounts.db.prepare("SELECT COUNT(*) AS count FROM attempts").get().count, 0);
    assert.ok((await accounts.authenticate(username, "7482", undefined, "192.0.2.1")).session);
    assert.equal((await accounts.authenticate(username, "6394", undefined, "192.0.2.2")).error, "invalid");

    store.save({ militares: [
      { guerra: "ExemploSintetico", estado: "ativo" },
      { guerra: "OutroExemplo", estado: "ativo" },
      { guerra: "InativoExemplo", estado: "desligado" },
    ] }, 0);
    assert.equal(recoveryCandidates(accounts.db).length, 2);
    await recoverAdministrator(accounts, "grafex.outroexemplo", "8536");
    assert.equal(accounts.db.prepare("SELECT role FROM accounts WHERE username = ?").get("grafex.outroexemplo").role, "admin");
    await assert.rejects(recoverAdministrator(accounts, "grafex.inativoexemplo", "8536"));
  } finally {
    store.close();
    accounts.close();
  }
});

test("admin recovery refuses redirected output before touching the database", t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-recovery-tty-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const result = spawnSync(process.execPath, [adminReset, "--admin-atual"], { cwd, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /terminal privado/);
  assert.equal(existsSync(join(cwd, ".local-data")), false);
});

test("legacy credentials remain usable while newly reset credentials use salted scrypt", async () => {
  const pepper = Buffer.alloc(32, 3);
  const accounts = new Accounts(":memory:", pepper);
  const username = "grafex.exemplosintetico";
  const salt = "a".repeat(32);
  try {
    const legacy = (await derivePinHash(pepper, "6394", salt)).toString("hex");
    accounts.createAccount(username, "admin");
    accounts.db.prepare("UPDATE accounts SET pin_salt = ?, pin_hash = ? WHERE username = ?").run(salt, legacy, username);
    assert.ok((await accounts.authenticate(username, "6394", undefined, "192.0.2.1")).session);
    assert.equal(accounts.db.prepare("SELECT pin_hash FROM accounts WHERE username = ?").get(username).pin_hash, legacy);
    await accounts.adminSetPin(username, "7482");
    const saved = accounts.db.prepare("SELECT pin_salt, pin_hash FROM accounts WHERE username = ?").get(username);
    const expected = scryptSync("7482", Buffer.from(saved.pin_salt, "hex"), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    assert.equal(saved.pin_hash, `scrypt$${expected.toString("hex")}`);
    assert.ok((await accounts.authenticate(username, "7482", undefined, "192.0.2.1")).session);
    assert.equal((await accounts.authenticate(username, "6394", undefined, "192.0.2.1")).error, "invalid");
  } finally {
    accounts.close();
  }
});

test("role migration backs up and promotes operators without losing accounts or roster data", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-roles-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const database = join(cwd, "escala.sqlite");
  const accounts = new Accounts(database);
  const store = new SqliteDataStore(database);
  try {
    accounts.db.prepare("INSERT INTO accounts (username, role) VALUES (?, ?)").run("grafex.operador", "operador");
    accounts.createAccount("grafex.militar", "militar");
    await accounts.adminSetPin("grafex.operador", "6394");
    const oldSession = await accounts.authenticate("grafex.operador", "6394", undefined, "192.0.2.1");
    const original = {
      militares: [{ guerra: "Operador", papel: "operador" }, { guerra: "Militar", papel: "militar" }],
      servicos: [{ id: 1 }],
    };
    store.save(original, 0);
    const result = await migrateRoles({ database, pepper: null }, join(cwd, "backups"));
    assert.equal(result.alreadyApplied, false);
    assert.equal(result.accounts, 1);
    assert.equal(result.people, 1);
    assert.equal(accounts.session(oldSession.session), null);
    assert.equal(accounts.db.prepare("SELECT role FROM accounts WHERE username = ?").get("grafex.operador").role, "admin");
    assert.equal(accounts.db.prepare("SELECT COUNT(*) AS n FROM accounts").get().n, 2);
    const migrated = store.load();
    assert.equal(migrated.revision, 2);
    assert.equal(migrated.data.militares[0].papel, "admin");
    assert.deepEqual(migrated.data.servicos, original.servicos);
    const backup = new DatabaseSync(join(result.backupDirectory, "escala.sqlite"), { readOnly: true });
    try {
      assert.equal(backup.prepare("SELECT role FROM accounts WHERE username = ?").get("grafex.operador").role, "operador");
    } finally {
      backup.close();
    }
    assert.equal((await migrateRoles({ database, pepper: null }, join(cwd, "backups"))).alreadyApplied, true);
    assert.equal(store.load().revision, 2);

    accounts.db.prepare("UPDATE accounts SET role = 'operador' WHERE username = ?").run("grafex.operador");
    const restored = store.load();
    restored.data.militares[0].papel = "operador";
    store.save(restored.data, restored.revision);
    const repeated = await migrateRoles({ database, pepper: null }, join(cwd, "backups"));
    assert.equal(repeated.alreadyApplied, false);
    assert.equal(repeated.accounts, 1);
    assert.equal(repeated.people, 1);
    assert.equal(accounts.db.prepare("SELECT role FROM accounts WHERE username = ?").get("grafex.operador").role, "admin");
    assert.equal(store.load().data.militares[0].papel, "admin");
  } finally {
    store.close();
    accounts.close();
  }
});

test("role migration rolls back when the roster is invalid", async t => {
  const cwd = mkdtempSync(join(tmpdir(), "escala-roles-invalid-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const database = join(cwd, "escala.sqlite");
  const accounts = new Accounts(database);
  const store = new SqliteDataStore(database);
  try {
    accounts.db.prepare("INSERT INTO accounts (username, role) VALUES (?, ?)").run("grafex.operador", "operador");
    store.save({ militares: null }, 0);
    await assert.rejects(migrateRoles({ database, pepper: null }, join(cwd, "backups")));
    assert.equal(accounts.db.prepare("SELECT role FROM accounts WHERE username = ?").get("grafex.operador").role, "operador");
  } finally {
    store.close();
    accounts.close();
  }
});
