import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Accounts } from "../server/accounts.js";
import { createApi } from "../server/api.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("server validates new services and only restores the deleting session's exact historical service", async t => {
  const accounts = new Accounts(":memory:");
  const store = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemploadmin");
  await accounts.adminSetPin("grafex.exemploadmin", "6394");
  const person = (id, guerra, motorista = true) => ({
    id, guerra, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista, na_escala: true, papel: id === 1 ? "admin" : "militar",
  });
  const service = (id, date, personId) => ({
    id, tipo: "motorista", tipo_dia: "normal", data: date,
    itens: [{ funcao: "motorista", militar_id: personId }],
  });
  store.save({
    versao: 3,
    militares: [person(1, "ExemploAdmin", false), person(2, "ExemploA"), person(3, "ExemploB"), person(4, "ExemploC", false)],
    servicos: [service(1, "2026-12-01", 4), service(2, "2026-12-11", 3)],
    trocas: [], historico_efetivo: [],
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
      headers: {
        origin, "content-type": "application/json", "x-escala-csrf": "1",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });
  }
  async function login() {
    const response = await post("/api/login", { username: "grafex.exemploadmin", pin: "6394" });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  }
  const cookie = await login();
  const otherCookie = await login();
  const loaded = await (await fetch(`${base}/api/data`, { headers: { cookie } })).json();
  const withService = (data, added) => {
    const changed = structuredClone(data);
    changed.servicos.push(added);
    return changed;
  };
  const save = (data, revision, currentCookie = cookie) => post("/api/data", { data, revision }, currentCookie);
  assert.equal((await save(withService(loaded.data, service(3, "2026-12-10", 4)), 1)).status, 400);
  assert.equal((await save(withService(loaded.data, service(3, "2026-12-10", 3)), 1)).status, 400);
  const forgedRoster = withService(loaded.data, service(3, "2026-12-10", 4));
  forgedRoster.militares[3].motorista = true;
  assert.equal((await save(forgedRoster, 1)).status, 400);
  const launched = await save(withService(loaded.data, service(3, "2026-12-10", 2)), 1);
  assert.equal(launched.status, 200);
  const saved = await launched.json();
  const deleted = structuredClone(saved.data);
  const [original] = deleted.servicos.splice(0, 1);
  const deletion = await save(deleted, 2);
  assert.equal(deletion.status, 200);
  const afterDelete = (await deletion.json()).data;
  assert.equal((await save(withService(afterDelete, original), 3, otherCookie)).status, 400);
  const modified = { ...original, tipo_dia: "feriado" };
  assert.equal((await save(withService(afterDelete, modified), 3)).status, 400);
  assert.equal((await save(withService(afterDelete, original), 3)).status, 200);
});
