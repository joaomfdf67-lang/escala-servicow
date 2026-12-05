import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { createApi } from "../server/api.js";
import { validPin } from "../server/security.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

function randomTestPin() {
  let pin;
  do { pin = String(randomInt(10000)).padStart(4, "0"); } while (!validPin(pin));
  return pin;
}

test("code changes record administrator and target atomically without exposing codes in history", async t => {
  const directory = mkdtempSync(join(tmpdir(), "escala-pin-history-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  const adminPin = randomTestPin();
  const memberPin = randomTestPin();
  const manualPin = randomTestPin();
  await accounts.initializeFirstAdmin("grafex.exemploadmin", adminPin);
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemplomembro", memberPin);
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true,
  });
  const initial = new SqliteDataStore(path);
  initial.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar"),
      person(3, "ExemploOutro", "militar")],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  initial.close();
  const store = new SqliteDataStore(path, { syncAccounts: true });
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, dataStore: store, origin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    store.close();
    accounts.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (url, body, cookie = "") => fetch(`${base}${url}`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-escala-csrf": "1", ...(cookie && { cookie }) },
    body: JSON.stringify(body),
  });
  const login = await post("/api/login", { username: "grafex.exemploadmin", pin: adminPin });
  const admin = login.headers.get("set-cookie").split(";")[0];
  const old = store.load();
  const generated = await post("/api/admin/generate-pins", { ids: [2], revision: old.revision }, admin);
  assert.equal(generated.status, 200);
  const result = await generated.json();
  assert.equal(result.revision, old.revision + 1);
  assert.equal(result.activity[0].feito_por, 1);
  assert.equal(result.activity[0].militar_id, 2);
  assert.equal(result.activity[0].acao, "Código definido ou renovado");
  assert.equal(Object.values(result.activity[0]).includes(result.codes[0].pin), false);
  assert.deepEqual(store.load().data.historico_efetivo, result.activity);
  assert.equal((await post("/api/data", { data: old.data, revision: old.revision }, admin)).status, 409);

  const memberLogin = await post("/api/login", { username: "grafex.exemplomembro", pin: result.codes[0].pin });
  const member = memberLogin.headers.get("set-cookie").split(";")[0];
  const memberData = await (await fetch(`${base}/api/data`, { headers: { cookie: member } })).json();
  assert.deepEqual(memberData.data.historico_efetivo, []);
  const manual = await post("/api/admin/set-pin", { username: "grafex.exemplooutro", pin: manualPin }, admin);
  assert.equal(manual.status, 200);
  assert.equal(store.load().revision, old.revision + 2);
  assert.equal(store.load().data.historico_efetivo.at(-1).militar_id, 3);

  const hash = accounts.db.prepare("SELECT pin_hash FROM accounts WHERE username = ?").get("grafex.exemplomembro").pin_hash;
  store.db.exec("CREATE TRIGGER pin_history_failure BEFORE UPDATE OF document ON app_data BEGIN SELECT RAISE(ABORT, 'test'); END");
  assert.equal((await post("/api/admin/generate-pins", { ids: [2], revision: store.load().revision }, admin)).status, 500);
  assert.equal(accounts.db.prepare("SELECT pin_hash FROM accounts WHERE username = ?").get("grafex.exemplomembro").pin_hash, hash);
  assert.equal(store.load().data.historico_efetivo.length, 2);
});
