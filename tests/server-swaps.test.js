import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { createApi } from "../server/api.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("server validates swaps against the saved roster and preserves explicit historical imports", async t => {
  const accounts = new Accounts(":memory:");
  const store = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemploadmin");
  await accounts.adminSetPin("grafex.exemploadmin", "6394");
  const person = (id, guerra, motorista = true) => ({
    id, guerra, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista, na_escala: true, papel: id === 1 ? "admin" : "militar",
  });
  const initial = {
    versao: 3,
    militares: [
      person(1, "ExemploAdmin", false), person(2, "ExemploA"), person(3, "ExemploB"),
      person(4, "ExemploC", false), person(5, "ExemploD"),
    ],
    servicos: [
      { id: 1, tipo: "motorista", tipo_dia: "normal", data: "2026-12-10", itens: [{ funcao: "motorista", militar_id: 2 }] },
      { id: 2, tipo: "motorista", tipo_dia: "normal", data: "2026-12-11", itens: [{ funcao: "motorista", militar_id: 5 }] },
    ],
    trocas: [],
    historico_efetivo: [],
  };
  store.save(initial, 0);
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
      headers: {
        origin, "content-type": "application/json", "x-escala-csrf": "1",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });
  }
  const login = await post("/api/login", { username: "grafex.exemploadmin", pin: "6394" });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const loaded = await (await fetch(`${base}/api/data`, { headers: { cookie } })).json();
  const swap = (data, entering, actor = 1) => {
    const changed = structuredClone(data);
    const leaving = changed.servicos[0].itens[0].militar_id;
    changed.servicos[0].itens[0].militar_id = entering;
    changed.trocas.push({
      id: changed.trocas.length + 1, servico_id: 1, militar_saiu: leaving,
      militar_entrou: entering, registrado_por: actor, data_hora: "2026-12-01T10:00:00Z",
    });
    return changed;
  };
  const save = (data, revision, operation = "update") =>
    post("/api/data", { data, revision, operation }, cookie);

  assert.equal((await save(swap(loaded.data, 4), 1)).status, 400);
  assert.equal((await save(swap(loaded.data, 5), 1)).status, 400);
  assert.equal((await save(swap(loaded.data, 3, 2), 1)).status, 400);
  const withoutRecord = swap(loaded.data, 3);
  withoutRecord.trocas = [];
  assert.equal((await save(withoutRecord, 1)).status, 400);
  const tamperedRoster = swap(loaded.data, 4);
  tamperedRoster.militares[3].motorista = true;
  assert.equal((await save(tamperedRoster, 1)).status, 400);
  const valid = await save(swap(loaded.data, 3), 1);
  assert.equal(valid.status, 200);
  const saved = await valid.json();
  assert.equal((await save(swap(loaded.data, 3), 1)).status, 409);
  const tamperedHistory = structuredClone(saved.data);
  tamperedHistory.trocas[0].registrado_por = 2;
  assert.equal((await save(tamperedHistory, 2)).status, 400);
  const reversal = await save(swap(saved.data, 2), 2);
  assert.equal(reversal.status, 200);
  const imported = swap((await reversal.json()).data, 4);
  assert.equal((await save(imported, 3, "import")).status, 200);
});
