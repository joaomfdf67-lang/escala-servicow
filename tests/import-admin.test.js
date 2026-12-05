import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { createApi } from "../server/api.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("import cannot replace the authenticated administrator's identity or role", async t => {
  const directory = mkdtempSync(join(tmpdir(), "escala-import-admin-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  const initialStore = new SqliteDataStore(path);
  initialStore.save({
    versao: 3,
    militares: [{
      id: 1, guerra: "ExemploAdmin", posto: "Sd", vinculo: "EP", papel: "admin",
      estado: "ativo", situacao: "apto", motorista: false, na_escala: true,
    }],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  initialStore.close();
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
  const login = await post("/api/login", { username: "grafex.exemploadmin", pin: "6394" });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const current = await (await fetch(`${base}/api/data`, { headers: { cookie } })).json();
  const replacement = structuredClone(current.data);
  replacement.militares[0].id = 2;
  assert.equal((await post("/api/data", { data: replacement, revision: current.revision, operation: "import" }, cookie)).status, 403);
  const demotion = structuredClone(current.data);
  demotion.militares[0].papel = "militar";
  assert.equal((await post("/api/data", { data: demotion, revision: current.revision, operation: "import" }, cookie)).status, 403);
  assert.equal(store.load().revision, current.revision);
  const accepted = await post("/api/data", { data: current.data, revision: current.revision, operation: "import" }, cookie);
  assert.equal(accepted.status, 200);
  assert.equal((await fetch(`${base}/api/data`, { headers: { cookie } })).status, 200);
  const account = accounts.db.prepare("SELECT active, role FROM accounts WHERE username = ?").get("grafex.exemploadmin");
  assert.equal(account.active, 1);
  assert.equal(account.role, "admin");
});
