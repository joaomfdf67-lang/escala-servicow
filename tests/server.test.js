import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isoToday, validateData } from "../js/domain.js";
import { Accounts } from "../server/accounts.js";
import { createApi, createApiHandler } from "../server/api.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("HTTP local session cookies cannot be enabled for remote origins or trusted proxies", () => {
  const accounts = {};
  assert.throws(() => createApiHandler({ accounts, origin: "https://example.test", localHttpCookie: true }), /127\.0\.0\.1/);
  assert.throws(() => createApiHandler({ accounts, origin: "http://127.0.0.1:3000", localHttpCookie: true, trustProxy: true }), /127\.0\.0\.1/);
  assert.throws(() => createApiHandler({ accounts, origin: "http://8.8.8.8:3000", localHttpCookie: true, allowLocalIntranet: true }), /HTTPS/);
});

test("intranet accepts configured private hosts and requires the matching origin", async t => {
  const accounts = new Accounts(":memory:");
  const dataStore = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemplosintetico");
  await accounts.adminSetPin("grafex.exemplosintetico", "6394");
  const origin = "http://127.0.0.1:3000";
  const intranet = "http://192.168.10.5:3000";
  const server = createLocalApp({ accounts, dataStore, origin, intranetOrigins: [intranet] });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  });
  const send = (host, requestOrigin, csrf = true, cookie = "") => new Promise((resolve, reject) => {
    const request = httpRequest({
      hostname: "127.0.0.1", port: server.address().port, path: cookie ? "/api/session" : "/api/login",
      method: cookie ? "GET" : "POST",
      headers: { host, origin: requestOrigin, "content-type": "application/json", ...(csrf ? { "x-escala-csrf": "1" } : {}), ...(cookie ? { cookie } : {}) },
    }, response => {
      response.resume();
      response.on("end", () => resolve(response));
    });
    request.on("error", reject);
    request.end(cookie ? undefined : JSON.stringify({ username: "grafex.exemplosintetico", pin: "6394" }));
  });
  assert.equal((await send("192.168.10.6:3000", intranet)).statusCode, 400);
  assert.equal((await send("192.168.10.5:3000", origin)).statusCode, 403);
  assert.equal((await send("192.168.10.5:3000", intranet, false)).statusCode, 403);
  const response = await send("192.168.10.5:3000", intranet);
  assert.equal(response.statusCode, 200);
  const cookie = response.headers["set-cookie"][0];
  assert.match(cookie, /^escala_local_session=.*HttpOnly; SameSite=Strict; Path=\//);
  assert.equal((await send("192.168.10.5:3000", intranet, true, cookie.split(";")[0])).statusCode, 200);
  assert.throws(() => createLocalApp({ accounts, dataStore, origin, intranetOrigins: ["http://example.test:3000"] }));
});

test("local session cookie can be marked Secure explicitly", async t => {
  const accounts = new Accounts(":memory:");
  accounts.bootstrap("grafex.exemplosintetico");
  await accounts.adminSetPin("grafex.exemplosintetico", "6394");
  const origin = "http://127.0.0.1:3000";
  const server = createApi({ accounts, origin, localHttpCookie: true, cookieSecure: true });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
  });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/login`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", "x-escala-csrf": "1" },
    body: JSON.stringify({ username: "grafex.exemplosintetico", pin: "6394" }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Strict/);
});

test("admin sets individual PINs and users change their own with session revocation", async t => {
  const accounts = new Accounts(":memory:", randomBytes(32));
  const adminName = "grafex.exemploadmin";
  const memberName = "grafex.exemplomembro";
  const adminPin = "6394";
  const initialPin = "7482";
  const nextPin = "8536";
  accounts.bootstrap(adminName);
  assert.equal(await accounts.adminSetPin(adminName, adminPin), true);
  const data = { militares: [
    { guerra: "ExemploAdmin", estado: "ativo", papel: "admin" },
    { guerra: "ExemploMembro", estado: "ativo", papel: "militar" },
  ] };
  const dataStore = { load: async () => ({ data, revision: 1 }) };
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, dataStore, origin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body, session = "", csrf = true) {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, ...(csrf ? { "x-escala-csrf": "1" } : {}), ...(session ? { cookie: session } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, cookie: response.headers.get("set-cookie")?.split(";")[0] };
  }
  const admin = await post("/api/login", { username: adminName, pin: adminPin });
  assert.equal(admin.status, 200);
  const hashBody = { name: "Exemplo Completo", salt: "0123456789abcdef0123456789abcdef" };
  assert.equal((await post("/api/admin/recognition-hash", hashBody)).status, 401);
  assert.equal((await post("/api/admin/recognition-hash", hashBody, admin.cookie, false)).status, 403);
  assert.equal((await post("/api/admin/recognition-hash", { ...hashBody, salt: "invalid" }, admin.cookie)).status, 400);
  const hashResponse = await fetch(`${base}/api/admin/recognition-hash`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "x-escala-csrf": "1", cookie: admin.cookie },
    body: JSON.stringify(hashBody),
  });
  assert.equal(hashResponse.status, 200);
  assert.equal((await hashResponse.json()).hash, createHash("sha256").update(`${hashBody.salt}EXEMPLO COMPLETO`).digest("hex"));
  assert.equal((await post("/api/admin/set-pin", { username: memberName, pin: initialPin })).status, 401);
  assert.equal((await post("/api/admin/set-pin", { username: memberName, pin: initialPin }, admin.cookie, false)).status, 403);
  assert.equal((await post("/api/admin/set-pin", { username: memberName, pin: "1111" }, admin.cookie)).status, 400);
  assert.equal((await post("/api/admin/set-pin", { username: "grafex.naoexistente", pin: initialPin }, admin.cookie)).status, 403);
  assert.equal((await post("/api/admin/set-pin", { username: memberName, pin: initialPin }, admin.cookie)).status, 200);
  const member = await post("/api/login", { username: memberName, pin: initialPin });
  assert.equal(member.status, 200);
  assert.equal((await post("/api/admin/recognition-hash", hashBody, member.cookie)).status, 403);
  assert.equal((await post("/api/admin/set-pin", { username: adminName, pin: nextPin }, member.cookie)).status, 403);
  assert.equal((await post("/api/change-pin", { currentPin: nextPin, newPin: nextPin }, member.cookie)).status, 401);
  assert.equal((await post("/api/change-pin", { currentPin: initialPin, newPin: nextPin }, member.cookie)).status, 200);
  assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: member.cookie } })).status, 401);
  assert.equal((await post("/api/login", { username: memberName, pin: initialPin })).status, 401);
  const newSession = await post("/api/login", { username: memberName, pin: nextPin });
  assert.equal(newSession.status, 200);
  assert.equal((await post("/api/admin/set-pin", { username: memberName, pin: initialPin }, admin.cookie)).status, 200);
  assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: newSession.cookie } })).status, 401);
});

test("individual passwords work alongside legacy PINs and can be reset securely", async () => {
  const accounts = new Accounts(":memory:");
  try {
    await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
    accounts.createAccount("grafex.exemplomembro", "militar");
    assert.equal(await accounts.adminSetPin("grafex.exemplomembro", "7482"), true);
    const first = await accounts.authenticate("grafex.exemplomembro", "7482");
    assert.ok(first.session);
    assert.deepEqual(await accounts.changePin("grafex.exemplomembro", "invalida", "SenhaFicticia1!"), { error: "invalid" });
    assert.deepEqual(await accounts.changePin("grafex.exemplomembro", "7482", "SenhaFicticia1!"), { ok: true });
    assert.equal(accounts.session(first.session), null);
    assert.equal((await accounts.authenticate("grafex.exemplomembro", "7482")).error, "invalid");
    const second = await accounts.authenticate("grafex.exemplomembro", "SenhaFicticia1!");
    assert.ok(second.session);
    assert.equal(await accounts.adminSetPin("grafex.exemplomembro", "curta"), false);
    assert.equal(await accounts.adminSetPin("grafex.exemplomembro", "x".repeat(129)), false);
    assert.equal(await accounts.adminSetPin("grafex.exemplomembro", "OutraSenha2!"), true);
    assert.equal(accounts.session(second.session), null);
    assert.ok((await accounts.authenticate("grafex.exemplomembro", "OutraSenha2!")).session);
    accounts.createAccount("grafex.exemplooutro", "militar");
    assert.equal(await accounts.adminSetPin("grafex.exemplooutro", "OutraSenha2!"), true);
    assert.ok((await accounts.authenticate("grafex.exemplooutro", "OutraSenha2!")).session);
    assert.notEqual(accounts.db.prepare("SELECT pin_hash FROM accounts WHERE username = ?").get("grafex.exemplomembro").pin_hash, "OutraSenha2!");
  } finally {
    accounts.close();
  }
});

test("API requires invitations, enforces roles, and persists authentication state", async t => {
  const accounts = new Accounts(":memory:", randomBytes(32));
  const invitation = accounts.bootstrap("grafex.exemplo1");
  assert.throws(() => accounts.bootstrap("grafex.exemplo2"), /banco vazio/);
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, origin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body, session = "", requestOrigin = origin, includeCsrf = true) {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: requestOrigin,
        ...(includeCsrf ? { "x-escala-csrf": "1" } : {}),
        ...(session ? { cookie: session } : {}),
      },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    const cookieHeader = response.headers.get("set-cookie");
    return { status: response.status, result, cookie: cookieHeader?.split(";")[0], cookieHeader };
  }

  assert.equal((await post("/api/activate", { username: "grafex.exemplo1", pin: "6394" }, "", origin, false)).status, 403);
  assert.equal((await post("/api/activate", { username: "grafex.exemplo1", pin: "6394" })).status, 401);
  assert.equal((await post("/api/activate", { username: "grafex.exemplo1", pin: "6394", invitation }, "", "http://attacker.test")).status, 403);
  const admin = await post("/api/activate", { username: "grafex.exemplo1", pin: "6394", invitation });
  assert.equal(admin.status, 200);
  assert.equal(admin.result.user.role, "admin");
  assert.match(admin.cookieHeader, /^__Host-escala_session=/);
  assert.match(admin.cookieHeader, /HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=43200/);
  assert.equal((await post("/api/activate", { username: "grafex.exemplo1", pin: "6394", invitation })).status, 401);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplo3", role: "militar" })).status, 401);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplo3", role: "militar" }, admin.cookie)).status, 201);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplo3", role: "militar" }, admin.cookie)).status, 200);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplo3", role: "operador" }, admin.cookie)).status, 400);
  assert.equal((await post("/api/admin/personnel", { usernames: ["grafex.exemplo4"] })).status, 401);
  assert.equal((await post("/api/admin/personnel", { usernames: ["grafex.exemplo4", "grafex.exemplo5!"] }, admin.cookie)).status, 400);
  assert.equal((await post("/api/admin/personnel", { usernames: ["grafex.exemplo4", "grafex.exemplo4"] }, admin.cookie)).status, 400);
  const personnel = await post("/api/admin/personnel", { usernames: ["grafex.exemplo4", "grafex.exemplo5"] }, admin.cookie);
  assert.equal(personnel.status, 201);
  assert.deepEqual(personnel.result, { created: 2 });
  assert.equal((await post("/api/admin/personnel", { usernames: ["grafex.exemplo4", "grafex.exemplo6"] }, admin.cookie)).status, 400);
  assert.equal((await post("/api/admin/invitations", { username: "grafex.exemplo6" }, admin.cookie)).status, 400);
  const issued = await post("/api/admin/invitations", { username: "grafex.exemplo3" }, admin.cookie);
  assert.equal(issued.status, 200);
  const military = await post("/api/activate", { username: "grafex.exemplo3", pin: "7482", invitation: issued.result.invitation });
  assert.equal(military.status, 200);
  assert.equal(military.result.user.role, "militar");
  assert.equal((await post("/api/admin/invitations", { username: "grafex.exemplo3" }, military.cookie)).status, 403);
  assert.equal((await post("/api/login", { username: "grafex.exemplo3", pin: "7482" })).status, 200);
  const reset = await post("/api/admin/invitations", { username: "grafex.exemplo3" }, admin.cookie);
  assert.equal((await post("/api/activate", { username: "grafex.exemplo3", pin: "8536", invitation: reset.result.invitation })).status, 200);
  const oldSession = await fetch(`${base}/api/session`, { headers: { cookie: military.cookie } });
  assert.equal(oldSession.status, 401);
  assert.equal((await post("/api/login", { username: "grafex.exemplo3", pin: "7482" })).status, 401);
  assert.equal((await post("/api/admin/deactivate", { username: "grafex.exemplo3" }, admin.cookie)).status, 200);
  const session = await fetch(`${base}/api/session`, { headers: { cookie: military.cookie } });
  assert.equal(session.status, 401);
  assert.equal((await post("/api/login", { username: "grafex.exemplo3", pin: "7482" })).status, 401);
  assert.equal((await post("/api/logout", {}, admin.cookie)).status, 200);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplo7", role: "militar" }, admin.cookie)).status, 401);
});

test("five failed PIN attempts lock only the account for five minutes", async () => {
  const accounts = new Accounts(":memory:", randomBytes(32));
  try {
    const invitation = accounts.bootstrap("grafex.exemplo1");
    const started = Date.now();
    assert.ok((await accounts.authenticate("grafex.exemplo1", "6394", invitation, "192.0.2.1")).session);
    const expiry = accounts.db.prepare("SELECT expires FROM sessions").get().expires;
    assert.ok(expiry >= started + 12 * 60 * 60 * 1000);
    assert.ok(expiry <= Date.now() + 12 * 60 * 60 * 1000);
    accounts.createAccount("grafex.exemplo2", "militar");
    await accounts.adminSetPin("grafex.exemplo2", "7482");
    const before = Date.now();
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await accounts.authenticate("grafex.exemplo1", "9998", undefined, "192.0.2.2")).error, "invalid");
    }
    assert.equal((await accounts.authenticate("grafex.exemplo1", "6394", undefined, "192.0.2.3")).error, "blocked");
    assert.ok((await accounts.authenticate("grafex.exemplo2", "7482", undefined, "192.0.2.2")).session);
    const lock = accounts.db.prepare("SELECT blocked_until FROM attempts WHERE subject = ?").get("account:grafex.exemplo1");
    assert.ok(lock.blocked_until >= before + 5 * 60 * 1000);
    assert.ok(lock.blocked_until <= Date.now() + 5 * 60 * 1000);
    assert.equal(accounts.blocked(["account:grafex.exemplo1"], lock.blocked_until), false);
    await accounts.adminSetPin("grafex.exemplo1", "8536");
    assert.ok((await accounts.authenticate("grafex.exemplo1", "8536", undefined, "192.0.2.2")).session);
  } finally {
    accounts.close();
  }
});

test("trusted proxy login uses the forwarded client IP", async t => {
  const seen = [];
  const accounts = {
    authenticate: async (_username, _pin, _invitation, ip) => {
      seen.push(ip);
      return { error: "invalid" };
    },
  };
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, origin, trustProxy: true });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      "x-escala-csrf": "1",
      "x-forwarded-for": "203.0.113.25",
    },
    body: JSON.stringify({ username: "grafex.exemplo7", pin: "1234" }),
  });
  assert.equal(response.status, 401);
  assert.deepEqual(seen, ["203.0.113.25"]);
});

test("accounts and sessions survive database reopen", async () => {
  const directory = mkdtempSync(join(tmpdir(), "escala-api-test-"));
  const path = join(directory, "test.sqlite");
  const pepper = randomBytes(32);
  try {
    let accounts = new Accounts(path, pepper);
    const invitation = accounts.bootstrap("grafex.exemplo1");
    const session = (await accounts.authenticate("grafex.exemplo1", "6394", invitation, "192.0.2.1")).session;
    accounts.close();
    accounts = new Accounts(path, pepper);
    try {
      assert.deepEqual(accounts.session(session), { username: "grafex.exemplo1", role: "admin" });
      assert.ok((await accounts.authenticate("grafex.exemplo1", "6394", undefined, "192.0.2.1")).session);
      assert.equal((await accounts.authenticate("grafex.exemplo1", "6394", invitation, "192.0.2.1")).error, "invalid");
    } finally {
      accounts.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("scale data requires a session, persists with revisions, and denies military writes", async t => {
  const accounts = new Accounts(":memory:", randomBytes(32));
  const dataStore = new SqliteDataStore(":memory:");
  const origin = "http://localhost:3000";
  const adminInvite = accounts.bootstrap("grafex.exemplo1");
  const server = createApi({ accounts, dataStore, origin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function post(path, body, session = "") {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        "x-escala-csrf": "1",
        ...(session ? { cookie: session } : {}),
      },
      body: JSON.stringify(body),
    });
    const cookieHeader = response.headers.get("set-cookie");
    return { status: response.status, result: await response.json(), cookie: cookieHeader?.split(";")[0] };
  }

  const admin = await post("/api/activate", { username: "grafex.exemplo1", pin: "6394", invitation: adminInvite });
  assert.equal(admin.status, 200);
  assert.equal((await fetch(`${base}/api/data`)).status, 401);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplo8", role: "militar" }, admin.cookie)).status, 201);
  const memberInvite = await post("/api/admin/invitations", { username: "grafex.exemplo8" }, admin.cookie);
  const member = await post("/api/activate", {
    username: "grafex.exemplo8", pin: "7482", invitation: memberInvite.result.invitation,
  });
  assert.equal(member.status, 200);

  const data = {
    versao: 3,
    militares: [
      {
        id: 1, posto: "3º Sgt", vinculo: "EP", guerra: "Exemplo1", estado: "ativo", situacao: "apto",
        motorista: false, na_escala: true, papel: "admin", desligado_em: "", motivo_desligamento: "",
        codigo_salt: "", codigo_hash: "", reconhecimento_salt: "", reconhecimento_hash: "",
      },
      {
        id: 2, posto: "Sd", vinculo: "EP", guerra: "Exemplo8", estado: "ativo", situacao: "apto",
        motorista: false, na_escala: true, papel: "militar", desligado_em: "", motivo_desligamento: "",
        codigo_salt: "", codigo_hash: "", reconhecimento_salt: "", reconhecimento_hash: "",
      },
    ],
    servicos: [],
    trocas: [],
    historico_efetivo: [],
  };
  data.militares[1].papel = "operador";
  const saved = await post("/api/data", { data, revision: 0 }, admin.cookie);
  assert.equal(saved.status, 200);
  assert.equal(saved.result.revision, 1);
  assert.equal(saved.result.data.militares[1].papel, "admin");
  assert.equal((await post("/api/data", { data, revision: 0 }, admin.cookie)).status, 409);
  assert.equal((await post("/api/data", { data, revision: 1 }, member.cookie)).status, 403);
  assert.equal((await fetch(`${base}/api/data`, { headers: { cookie: member.cookie } })).status, 200);

  const deactivatedData = structuredClone(data);
  deactivatedData.militares[1].estado = "desligado";
  deactivatedData.militares[1].desligado_em = "2026-01-01";
  deactivatedData.militares[1].motivo_desligamento = "outro";
  const deactivated = await post("/api/data", { data: deactivatedData, revision: 1 }, admin.cookie);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.result.revision, 2);
  assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: member.cookie } })).status, 401);

  const loaded = await fetch(`${base}/api/data`, { headers: { cookie: admin.cookie } });
  assert.equal(loaded.status, 200);
  const loadedResult = await loaded.json();
  assert.equal(loadedResult.revision, 2);
  assert.equal(loadedResult.data.atualizado, deactivated.result.data.atualizado);
  assert.equal(loadedResult.data.militares[0].guerra, "Exemplo1");
  assert.equal("codigo_hash" in loadedResult.data.militares[0], false);
  assert.equal("codigo_salt" in loadedResult.data.militares[0], false);
});

test("roster status and account access change atomically on the shared SQLite database", async t => {
  const dir = mkdtempSync(join(tmpdir(), "escala-status-"));
  const database = join(dir, "test.sqlite");
  const accounts = new Accounts(database);
  let dataStore = new SqliteDataStore(database);
  accounts.bootstrap("grafex.exemploadmin");
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemploadmin", "6394");
  await accounts.adminSetPin("grafex.exemplomembro", "7482");
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: true, na_escala: true,
  });
  const initial = {
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar")],
    servicos: [], trocas: [], historico_efetivo: [],
  };
  dataStore.save(initial, 0);
  dataStore.close();
  dataStore = new SqliteDataStore(database, { syncAccounts: true });
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, dataStore, origin, localLoginList: true });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, session = "") => fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "x-escala-csrf": "1", ...(session ? { cookie: session } : {}) },
    body: JSON.stringify(body),
  });
  const login = async (username, pin) => post("/api/login", { username, pin });
  const admin = await login("grafex.exemploadmin", "6394");
  const adminCookie = admin.headers.get("set-cookie").split(";")[0];
  for (const path of ["/api/activate", "/api/admin/invitations", "/api/admin/personnel", "/api/admin/deactivate"]) {
    assert.equal((await post(path, {}, adminCookie)).status, 404);
  }
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplomembro", role: "admin" }, adminCookie)).status, 403);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.foradoteste", role: "admin" }, adminCookie)).status, 403);
  assert.equal((await post("/api/admin/accounts", { username: "grafex.exemplomembro", role: "militar" }, adminCookie)).status, 200);
  const member = await login("grafex.exemplomembro", "7482");
  const memberCookie = member.headers.get("set-cookie").split(";")[0];
  assert.equal((await fetch(`${base}/api/admin/backup`)).status, 401);
  assert.equal((await fetch(`${base}/api/admin/backup`, { headers: { cookie: memberCookie } })).status, 403);
  const backupResponse = await fetch(`${base}/api/admin/backup`, { headers: { cookie: adminCookie } });
  assert.equal(backupResponse.status, 200);
  assert.equal(backupResponse.headers.get("cache-control"), "no-store");
  assert.equal(backupResponse.headers.get("content-type"), "application/vnd.sqlite3");
  const restoredPath = join(dir, "restored.sqlite");
  const backupContent = Buffer.from(await backupResponse.arrayBuffer());
  const sessionHash = createHash("sha256").update(adminCookie.split("=")[1]).digest("hex");
  assert.equal(backupContent.includes(sessionHash), false);
  writeFileSync(restoredPath, backupContent);
  const restoredAccounts = new Accounts(restoredPath);
  const restoredData = new SqliteDataStore(restoredPath);
  try {
    assert.equal(restoredAccounts.db.prepare("SELECT COUNT(*) AS count FROM sessions").get().count, 0);
    assert.equal(restoredData.load().revision, 1);
    assert.equal(restoredData.load().data.militares.length, 2);
    assert.equal((await restoredAccounts.authenticate("grafex.exemplomembro", "7482", undefined, "127.0.0.1")).user.role, "militar");
    assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: memberCookie } })).status, 200);
  } finally {
    restoredData.close();
    restoredAccounts.close();
  }
  const deactivated = structuredClone(initial);
  deactivated.militares[1].estado = "desligado";
  dataStore.db.exec("CREATE TRIGGER status_test_failure BEFORE UPDATE OF active ON accounts BEGIN SELECT RAISE(ABORT, 'test'); END");
  assert.equal((await post("/api/data", { data: deactivated, revision: 1 }, adminCookie)).status, 500);
  assert.equal(dataStore.load().revision, 1);
  assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: memberCookie } })).status, 200);
  dataStore.db.exec("DROP TRIGGER status_test_failure");
  assert.equal((await post("/api/data", { data: deactivated, revision: 1 }, adminCookie)).status, 200);
  assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: memberCookie } })).status, 401);
  assert.equal((await login("grafex.exemplomembro", "7482")).status, 401);
  assert.equal((await post("/api/data", { data: initial, revision: 1 }, adminCookie)).status, 409);
  assert.equal((await login("grafex.exemplomembro", "7482")).status, 401);
  assert.equal((await post("/api/data", { data: initial, revision: 2 }, adminCookie)).status, 200);
  const reactivated = await login("grafex.exemplomembro", "7482");
  assert.equal(reactivated.status, 200);
  const reactivatedCookie = reactivated.headers.get("set-cookie").split(";")[0];
  const promoted = structuredClone(initial);
  promoted.militares[1].papel = "admin";
  assert.equal((await post("/api/data", { data: promoted, revision: 3 }, adminCookie)).status, 200);
  assert.equal((await fetch(`${base}/api/session`, { headers: { cookie: reactivatedCookie } })).status, 401);
  assert.equal((await (await login("grafex.exemplomembro", "7482")).json()).user.role, "admin");
  assert.equal(accounts.deactivate("grafex.exemplomembro", "grafex.exemploadmin"), true);
  const assigned = await post("/api/admin/set-pin", { username: "grafex.exemplomembro", pin: "8536" }, adminCookie);
  assert.equal(assigned.status, 200);
  assert.deepEqual(await assigned.json(), { ok: true });
  assert.equal((await login("grafex.exemplomembro", "7482")).status, 401);
  assert.equal((await (await login("grafex.exemplomembro", "8536")).json()).user.role, "admin");
  const exportBackup = dataStore.exportBackup.bind(dataStore);
  dataStore.exportBackup = async () => {
    const snapshot = await exportBackup();
    await accounts.logout(adminCookie.split("=")[1]);
    return snapshot;
  };
  assert.equal((await fetch(`${base}/api/admin/backup`, { headers: { cookie: adminCookie } })).status, 401);
});

test("military data excludes administrative records and unrelated past services", async t => {
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: true, na_escala: true, desligado_em: "", motivo_desligamento: "",
    codigo_salt: "", codigo_hash: "", reconhecimento_salt: "a".repeat(32),
    reconhecimento_hash: "b".repeat(64), private_note: "private",
  });
  const now = new Date();
  const earlier = isoToday(new Date(now.getFullYear(), now.getMonth() - 2, 10));
  const anotherEarlier = isoToday(new Date(now.getFullYear(), now.getMonth() - 2, 11));
  const future = isoToday(new Date(now.getFullYear(), now.getMonth() + 2, 10));
  const service = (id, date, militaryId) => ({
    id, data: date, tipo: "motorista", tipo_dia: "normal", private_note: "private",
    itens: [{ militar_id: militaryId, funcao: "motorista", private_note: "private" }],
  });
  const data = {
    versao: 3,
    militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar"),
      person(3, "ExemploOutro", "militar"), person(4, "ExemploAusente", "militar")],
    servicos: [service(1, earlier, 2), service(2, anotherEarlier, 3), service(3, isoToday(), 3), service(4, future, 2)],
    trocas: [{ private_note: "private" }], historico_efetivo: [{ private_note: "private" }],
  };
  const accounts = { session: async token => token === "admin" ? { username: "grafex.exemploadmin", role: "admin" }
    : token === "member" ? { username: "grafex.exemplomembro", role: "militar" } : null };
  const dataStore = { load: async () => ({ data, revision: 1 }) };
  const server = createApi({ accounts, dataStore, origin: "http://localhost:3000" });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const read = async token => (await fetch(`http://127.0.0.1:${server.address().port}/api/data`, {
    headers: { cookie: `__Host-escala_session=${token}` },
  })).json();
  const member = (await read("member")).data;
  assert.deepEqual(member.servicos.map(item => item.id), [1, 3, 4]);
  assert.deepEqual(member.militares.map(item => item.id), [2, 3]);
  assert.deepEqual(member.trocas, []);
  assert.deepEqual(member.historico_efetivo, []);
  assert.equal(JSON.stringify(member).includes("private"), false);
  assert.equal(member.militares.every(item => item.reconhecimento_hash === ""), true);
  assert.equal(validateData(member), true);
  const admin = (await read("admin")).data;
  assert.equal(admin.historico_efetivo.length, 1);
  assert.equal(admin.servicos.length, 4);
});

test("batch PIN generation is authorized, atomic, and revokes older sessions", async t => {
  const dir = mkdtempSync(join(tmpdir(), "escala-generated-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  const dataStore = new SqliteDataStore(database);
  const adminName = "grafex.exemploadmin";
  await accounts.initializeFirstAdmin(adminName, "6394");
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true, desligado_em: "", motivo_desligamento: "",
    codigo_salt: "", codigo_hash: "", reconhecimento_salt: "", reconhecimento_hash: "",
  });
  const data = { versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar"),
    person(3, "ExemploNovo", "militar")],
    servicos: [], trocas: [], historico_efetivo: [] };
  dataStore.save(data, 0);
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemplomembro", "7482");
  const oldMember = await accounts.authenticate("grafex.exemplomembro", "7482", undefined, "127.0.0.1");
  for (let i = 0; i < 5; i += 1) accounts.failure(["account:grafex.exemplomembro"], Date.now());
  const origin = "http://localhost:3000";
  const server = createApi({ accounts, dataStore, origin });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (path, body, session = "") => {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { origin, "content-type": "application/json", "x-escala-csrf": "1", ...(session ? { cookie: session } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const admin = await post("/api/login", { username: adminName, pin: "6394" });
  const memberCookie = `__Host-escala_session=${oldMember.session}`;
  assert.equal((await post("/api/admin/generate-pins", { ids: [2], revision: 1 })).status, 401);
  assert.equal((await post("/api/admin/generate-pins", { ids: [2], revision: 1 }, memberCookie)).status, 403);
  assert.equal((await post("/api/admin/generate-pins", { ids: [1, 2], revision: 1 }, admin.cookie)).status, 400);
  assert.equal((await post("/api/admin/generate-pins", { ids: [2, 2], revision: 1 }, admin.cookie)).status, 400);
  assert.equal((await post("/api/admin/generate-pins", { ids: [2], revision: 2 }, admin.cookie)).status, 409);
  const generated = await post("/api/admin/generate-pins", { ids: [2, 3], revision: 1 }, admin.cookie);
  assert.equal(generated.status, 200);
  assert.equal(generated.data.codes.length, 2);
  assert.equal(generated.data.codes[0].id, 2);
  assert.match(generated.data.codes[0].pin, /^\d{4}$/);
  assert.equal(generated.data.codes[1].id, 3);
  assert.equal(accounts.session(oldMember.session), null);
  assert.ok((await accounts.authenticate("grafex.exemplomembro", generated.data.codes[0].pin, undefined, "127.0.0.1")).session);
  assert.ok((await accounts.authenticate("grafex.exemplonovo", generated.data.codes[1].pin, undefined, "127.0.0.1")).session);
  const stored = accounts.db.prepare("SELECT pin_hash FROM accounts WHERE username = ?").get("grafex.exemplomembro").pin_hash;
  assert.match(stored, /^scrypt\$/);
  assert.notEqual(stored, generated.data.codes[0].pin);
  const originalHash = accounts.hashNewPin.bind(accounts);
  accounts.hashNewPin = async (pin, salt) => {
    const hash = await originalHash(pin, salt);
    dataStore.save(data, 1);
    return hash;
  };
  assert.equal((await post("/api/admin/generate-pins", { ids: [2], revision: 1 }, admin.cookie)).status, 409);
  assert.equal(accounts.db.prepare("SELECT pin_hash FROM accounts WHERE username = ?").get("grafex.exemplomembro").pin_hash, stored);
});

test("health endpoint exposes no account data and responds without a session", async t => {
  const accounts = new Accounts(":memory:", randomBytes(32));
  const dataStore = new SqliteDataStore(":memory:");
  const server = createApi({ accounts, dataStore, origin: "http://localhost:3000" });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  });

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/saude`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { status: "ok" });
});
