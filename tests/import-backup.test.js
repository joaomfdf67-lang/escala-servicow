import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { backupLocalDatabase } from "../server/admin-recovery.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("local import requires a successful backup and preserves the previous document", async t => {
  const directory = mkdtempSync(join(tmpdir(), "escala-import-backup-"));
  const database = join(directory, "test.sqlite");
  const accounts = new Accounts(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  const initial = new SqliteDataStore(database);
  initial.save({
    versao: 3,
    militares: [{
      id: 1, guerra: "ExemploAdmin", posto: "Sd", vinculo: "EP", papel: "admin",
      estado: "ativo", situacao: "apto", motorista: false, na_escala: true,
    }],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  initial.close();
  const store = new SqliteDataStore(database, { syncAccounts: true });
  let shouldFail = true;
  let shouldRace = false;
  const backups = [];
  const origin = "http://127.0.0.1:3000";
  const server = createLocalApp({
    accounts, dataStore: store, origin,
    backupBeforeImport: async () => {
      if (shouldFail) throw Object.assign(new Error("synthetic"), { code: "EACCES" });
      backups.push(await backupLocalDatabase({ database, pepper: null }, join(directory, "backups")));
      if (shouldRace) store.db.exec("UPDATE app_data SET revision = revision + 1 WHERE id = 'main'");
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    store.close();
    accounts.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const headers = { host: "127.0.0.1:3000", origin, "content-type": "application/json", "x-escala-csrf": "1" };
  const post = (path, body, cookie = "") => new Promise((resolve, reject) => {
    const req = request({
      hostname: "127.0.0.1", port: server.address().port, path, method: "POST",
      headers: { ...headers, ...(cookie && { cookie }) },
    }, response => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { text += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: JSON.parse(text) }));
    });
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
  const login = await post("/api/login", { username: "grafex.exemploadmin", pin: "6394" });
  assert.equal(login.status, 200);
  const cookie = login.headers["set-cookie"][0].split(";")[0];
  const current = store.load();
  const replacement = structuredClone(current.data);
  replacement.militares[0].situacao = "ferias";
  const failure = await post("/api/data", { data: replacement, revision: current.revision, operation: "import" }, cookie);
  assert.equal(failure.status, 503);
  assert.equal(failure.body.error, "backup_failed");
  assert.equal(store.load().revision, current.revision);
  assert.equal(store.load().data.militares[0].situacao, "apto");
  shouldFail = false;
  const stale = await post("/api/data", { data: replacement, revision: current.revision + 1, operation: "import" }, cookie);
  assert.equal(stale.status, 409);
  assert.equal(backups.length, 0);
  shouldRace = true;
  const raced = await post("/api/data", { data: replacement, revision: current.revision, operation: "import" }, cookie);
  assert.equal(raced.status, 409);
  assert.equal(store.load().data.militares[0].situacao, "apto");
  shouldRace = false;
  const latestRevision = store.load().revision;
  const success = await post("/api/data", { data: replacement, revision: latestRevision, operation: "import" }, cookie);
  assert.equal(success.status, 200);
  assert.equal(backups.length, 2);
  assert.equal(store.load().data.militares[0].situacao, "ferias");
  const saved = new DatabaseSync(join(backups[1], "escala.sqlite"), { readOnly: true });
  try {
    const row = saved.prepare("SELECT document, revision FROM app_data WHERE id = 'main'").get();
    assert.equal(row.revision, latestRevision);
    assert.equal(JSON.parse(row.document).militares[0].situacao, "apto");
  } finally {
    saved.close();
  }
});
