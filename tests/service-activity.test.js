import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { createApi } from "../server/api.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("service changes are recorded with the authenticated administrator and hidden from military views", async t => {
  const accounts = new Accounts(":memory:");
  const store = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemploadmin");
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemploadmin", "6394");
  await accounts.adminSetPin("grafex.exemplomembro", "7482");
  const person = (id, guerra, papel, motorista) => ({
    id, guerra, papel, motorista, posto: "Sd", vinculo: "EP",
    estado: "ativo", situacao: "apto", na_escala: true,
  });
  store.save({
    versao: 3,
    militares: [person(1, "ExemploAdmin", "admin", false), person(2, "ExemploMembro", "militar", true)],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, dataStore: store, origin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body, cookie = "") {
    return await fetch(`${base}${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-escala-csrf": "1", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
  }
  async function login(username, pin) {
    const response = await post("/api/login", { username, pin });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  }
  const admin = await login("grafex.exemploadmin", "6394");
  const member = await login("grafex.exemplomembro", "7482");
  const loaded = await (await fetch(`${base}/api/data`, { headers: { cookie: admin } })).json();
  const data = structuredClone(loaded.data);
  data.servicos.push({
    id: 1, tipo: "motorista", tipo_dia: "normal", data: "2026-12-10",
    itens: [{ funcao: "motorista", militar_id: 2 }],
  });
  const launched = await post("/api/data", { data, revision: 1 }, admin);
  assert.equal(launched.status, 200);
  const saved = await launched.json();
  assert.equal(saved.data.historico_efetivo.length, 1);
  assert.match(saved.data.historico_efetivo[0].acao, /Serviço lançado/);
  assert.equal(saved.data.historico_efetivo[0].feito_por, 1);
  assert.equal(saved.data.historico_efetivo[0].guerra, "2026-12-10");
  assert.ok(Number.isFinite(Date.parse(saved.data.historico_efetivo[0].data_hora)));
  assert.equal((await post("/api/data", { data, revision: 1 }, admin)).status, 409);
  assert.equal(store.load().data.historico_efetivo.length, 1);
  const military = await (await fetch(`${base}/api/data`, { headers: { cookie: member } })).json();
  assert.deepEqual(military.data.historico_efetivo, []);
  saved.data.servicos = [];
  const deletion = await post("/api/data", { data: saved.data, revision: 2 }, admin);
  assert.equal(deletion.status, 200);
  const deleted = await deletion.json();
  assert.equal(deleted.data.historico_efetivo.at(-1).acao, "Serviço excluído");
  const imported = await post("/api/data", { data: deleted.data, revision: 3, operation: "import" }, admin);
  assert.equal(imported.status, 200);
  assert.equal((await imported.json()).data.historico_efetivo.at(-1).acao, "Importação ou restauração de dados");
});
