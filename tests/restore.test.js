import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Accounts } from "../server/accounts.js";
import { prepareRestore } from "../server/prepare-restore.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("prepares a separate usable backup without changing the open database or retaining sessions", async t => {
  const root = mkdtempSync(join(tmpdir(), "escala-restore-"));
  const source = join(root, "source.sqlite");
  const accounts = new Accounts(source);
  const store = new SqliteDataStore(source);
  t.after(() => { store.close(); accounts.close(); rmSync(root, { recursive: true, force: true }); });
  await accounts.initializeFirstAdmin("grafex.exemplosintetico", "6394");
  store.save({ militares: [] }, 0);
  assert.ok((await accounts.authenticate("grafex.exemplosintetico", "6394", undefined, "127.0.0.1")).session);

  const output = join(root, "backups");
  const result = await prepareRestore(source, { root: output });
  assert.equal(accounts.db.prepare("SELECT COUNT(*) AS n FROM sessions").get().n, 1);
  const restored = new Accounts(join(result.directory, "escala.sqlite"));
  const restoredStore = new SqliteDataStore(join(result.directory, "escala.sqlite"));
  try {
    assert.equal(restored.db.prepare("SELECT COUNT(*) AS n FROM sessions").get().n, 0);
    assert.deepEqual(restoredStore.load().data.militares, []);
    assert.ok((await restored.authenticate("grafex.exemplosintetico", "6394", undefined, "127.0.0.1")).session);
  } finally {
    restoredStore.close();
    restored.close();
  }
});

test("refuses unsuitable backups and legacy accounts without their previous configuration", async t => {
  const root = mkdtempSync(join(tmpdir(), "escala-restore-invalid-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const output = join(root, "backups");
  const invalid = join(root, "invalid.sqlite");
  new DatabaseSync(invalid).close();
  await assert.rejects(prepareRestore(invalid, { root: output }), /tabelas necessárias/);
  assert.deepEqual(readdirSync(output), []);

  const source = join(root, "legacy.sqlite");
  const accounts = new Accounts(source);
  const store = new SqliteDataStore(source);
  accounts.db.prepare("INSERT INTO accounts (username, role, pin_hash) VALUES (?, 'admin', ?)").run("grafex.exemplosintetico", "a".repeat(64));
  store.close();
  accounts.close();
  await assert.rejects(prepareRestore(source, { root: output }), /configuração anterior/);
  assert.deepEqual(readdirSync(output), []);
  const pepper = join(root, "old-config");
  writeFileSync(pepper, "invalid");
  await assert.rejects(prepareRestore(source, { root: output, pepperPath: pepper }), /configuração anterior inválida/i);
  assert.deepEqual(readdirSync(output), []);
  writeFileSync(pepper, Buffer.alloc(32, 7).toString("base64"));
  const result = await prepareRestore(source, { root: output, pepperPath: pepper });
  assert.equal(readFileSync(join(result.directory, "pepper"), "utf8"), readFileSync(pepper, "utf8"));
  assert.equal(existsSync(source), true);
});

test("restore command requires an interactive private terminal", () => {
  const command = fileURLToPath(new URL("../server/restore-cli.js", import.meta.url));
  const result = spawnSync(process.execPath, [command], { input: "ignored\n", encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /terminal privado e interativo/);
});
