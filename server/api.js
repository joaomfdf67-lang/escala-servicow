import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { findPersonByUsername, loginNameForPersonnel } from "../js/auth.js";
import { isoToday, migrateData, validateData } from "../js/domain.js";
import { validateServiceChanges } from "./service-transitions.js";
import { recordServiceActivity } from "./service-activity.js";
import { normalizeFullName } from "../js/personnel.js";
import { validCredential, validCredentialInput, validUsername } from "./security.js";

const BODY_LIMIT = 8192;
const DATA_BODY_LIMIT = 2 * 1024 * 1024;
const COOKIE_NAME = "__Host-escala_session";

export function isPrivateIPv4(hostname) {
  if (isIP(hostname) !== 4) return false;
  const [a, b] = hostname.split(".").map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 169 && b === 254);
}

function respond(response, status, body, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

function cookie(request, cookieName = COOKIE_NAME) {
  const entries = (request.headers.cookie || "").split(";").map(value => value.trim());
  const found = entries.filter(value => value.startsWith(`${cookieName}=`));
  return found.length === 1 ? found[0].slice(cookieName.length + 1) : "";
}

function withoutLegacyPins(data) {
  return {
    ...data,
    militares: data.militares.map(person => {
      const clean = { ...person };
      delete clean.codigo_hash;
      delete clean.codigo_salt;
      return clean;
    }),
  };
}

function militaryView(data, actor) {
  const month = isoToday().slice(0, 7);
  const services = data.servicos.filter(service => service.data.startsWith(month) ||
    service.itens.some(item => item.militar_id === actor.id))
    .map(service => ({
      id: service.id, data: service.data, tipo: service.tipo, tipo_dia: service.tipo_dia,
      itens: service.itens.map(item => ({ militar_id: item.militar_id, funcao: item.funcao })),
    }));
  const visible = new Set([actor.id, ...services.flatMap(service => service.itens.map(item => item.militar_id))]);
  return {
    versao: data.versao, atualizado: data.atualizado,
    militares: data.militares.filter(person => visible.has(person.id)).map(person => ({
      id: person.id, posto: person.posto, vinculo: person.vinculo, guerra: person.guerra,
      papel: "militar", estado: person.estado,
      situacao: person.id === actor.id ? person.situacao : "apto",
      motorista: person.id === actor.id ? person.motorista : false,
      na_escala: person.id === actor.id ? person.na_escala : true,
      desligado_em: "", motivo_desligamento: "",
      codigo_salt: "", codigo_hash: "", reconhecimento_salt: "", reconhecimento_hash: "",
    })),
    servicos: services, trocas: [], historico_efetivo: [],
  };
}

function activeUsernames(data) {
  return new Set(data.militares
    .filter(person => person.estado === "ativo")
    .map(loginNameForPersonnel)
    .filter(Boolean));
}

function clientIp(request, trustProxy) {
  if (!trustProxy) return request.socket.remoteAddress || "";
  const forwarded = request.headers["x-forwarded-for"];
  const ip = typeof forwarded === "string" ? forwarded.split(",")[0].trim() : "";
  return isIP(ip) ? ip : null;
}

async function readJson(request, limit = BODY_LIMIT) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] || "")) {
    throw new TypeError("content-type");
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new RangeError("body-too-large");
    chunks.push(chunk);
  }
  const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new TypeError("body");
  return result;
}

export function createApiHandler({ accounts, dataStore = null, origin, trustProxy = false, localHttpCookie = false, allowLocalIntranet = false, cookieSecure = false, sessionSeconds = 43200, localLoginList = false, backupBeforeImport = null }) {
  const url = new URL(origin);
  if (url.origin !== origin || !["https:", "http:"].includes(url.protocol)) throw new Error("ESCALA_ORIGIN deve ser uma origem HTTP(S) sem caminho.");
  const intranet = allowLocalIntranet && localHttpCookie && isPrivateIPv4(url.hostname);
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !intranet) {
    throw new Error("HTTPS é obrigatório fora do localhost.");
  }
  if (localHttpCookie && (url.protocol !== "http:" || (url.hostname !== "127.0.0.1" && !intranet) || trustProxy)) {
    throw new Error("O cookie HTTP local só é permitido em 127.0.0.1 ou intranet autorizada, sem proxy.");
  }
  const cookieName = localHttpCookie ? "escala_local_session" : COOKIE_NAME;
  const cookieAttributes = `HttpOnly; ${!localHttpCookie || cookieSecure ? "Secure; " : ""}SameSite=Strict; Path=/`;
  const setCookie = value => `${cookieName}=${value}; ${cookieAttributes}; Max-Age=${sessionSeconds}`;
  const clearCookie = `${cookieName}=; ${cookieAttributes}; Max-Age=0`;
  const deletedServices = new Map();

  return async (request, response) => {
    try {
      const path = new URL(request.url, origin).pathname;
      if (request.method === "GET" && path === "/api/saude") {
        await Promise.all([
          typeof accounts.health === "function" ? accounts.health() : undefined,
          typeof dataStore?.health === "function" ? dataStore.health() : undefined,
        ]);
        return respond(response, 200, { status: "ok" });
      }
      if (request.method === "GET" && path === "/api/session") {
        const user = await accounts.session(cookie(request, cookieName));
        return respond(response, user ? 200 : 401, user ? { user } : { error: "unauthorized" });
      }
      if (request.method === "GET" && path === "/api/login-candidates" && localLoginList) {
        const result = await dataStore?.load();
        const candidates = result ? result.data.militares.filter(person => person.estado === "ativo")
          .map(person => ({ username: loginNameForPersonnel(person), name: person.guerra }))
          .filter(candidate => validUsername(candidate.username) && findPersonByUsername(result.data, candidate.username))
          : await accounts.loginCandidates();
        candidates.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
        return respond(response, 200, { candidates });
      }
      if (request.method === "GET" && path === "/api/admin/backup") {
        const session = cookie(request, cookieName);
        const user = await accounts.session(session);
        if (!user) return respond(response, 401, { error: "unauthorized" });
        if (user.role !== "admin") return respond(response, 403, { error: "forbidden" });
        if (!dataStore?.syncAccounts || typeof dataStore.exportBackup !== "function") {
          return respond(response, 503, { error: "backup_unavailable" });
        }
        const current = await dataStore.load();
        if (!current || !findPersonByUsername(current.data, user.username)) {
          return respond(response, 403, { error: "not_in_roster" });
        }
        const content = await dataStore.exportBackup();
        const authorized = await accounts.session(session);
        const latest = await dataStore.load();
        if (!authorized || authorized.role !== "admin" || !latest ||
            !findPersonByUsername(latest.data, authorized.username)) {
          return respond(response, 401, { error: "unauthorized" });
        }
        response.writeHead(200, {
          "Content-Type": "application/vnd.sqlite3",
          "Content-Disposition": `attachment; filename="escala-${isoToday()}.sqlite"`,
          "Content-Length": content.length,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        return response.end(content);
      }
      if (request.method === "GET" && path === "/api/data") {
        const user = await accounts.session(cookie(request, cookieName));
        if (!user) return respond(response, 401, { error: "unauthorized" });
        if (!dataStore) return respond(response, 503, { error: "data_unavailable" });
        const result = await dataStore.load();
        const person = result && findPersonByUsername(result.data, user.username);
        if (result && !person) {
          return respond(response, 403, { error: "not_in_roster" });
        }
        return respond(response, result ? 200 : 503, result ? {
          ...result,
          data: user.role === "militar" ? militaryView(result.data, person) : withoutLegacyPins(result.data),
        } : { error: "data_unavailable" });
      }
      if (request.method !== "POST") return respond(response, 404, { error: "not_found" });
      if (request.headers.origin !== origin) return respond(response, 403, { error: "origin" });
      if (request.headers["x-escala-csrf"] !== "1") return respond(response, 403, { error: "csrf" });
      let body;
      try {
        body = await readJson(request, path === "/api/data" ? DATA_BODY_LIMIT : BODY_LIMIT);
      } catch (error) {
        if (error instanceof SyntaxError || error instanceof TypeError || error instanceof RangeError) {
          return respond(response, 400, { error: "invalid_request" });
        }
        throw error;
      }
      if (localLoginList && ["/api/activate", "/api/admin/invitations", "/api/admin/personnel", "/api/admin/deactivate"].includes(path)) {
        return respond(response, 404, { error: "not_found" });
      }
      if (path === "/api/login" || path === "/api/activate") {
        const ip = clientIp(request, trustProxy);
        if (ip === null) return respond(response, 400, { error: "invalid_client_ip" });
        const invitation = path === "/api/activate" ? (typeof body.invitation === "string" ? body.invitation : "") : undefined;
        const result = await accounts.authenticate(body.username, body.pin, invitation, ip);
        if (result.error) return respond(response, result.error === "blocked" ? 429 : 401, { error: result.error });
        return respond(response, 200, { user: result.user }, { "Set-Cookie": setCookie(result.session) });
      }
      const session = cookie(request, cookieName);
      const user = await accounts.session(session);
      if (!user) return respond(response, 401, { error: "unauthorized" });
      if (path === "/api/logout") {
        await accounts.logout(session);
        return respond(response, 200, { ok: true }, { "Set-Cookie": clearCookie });
      }
      if (path === "/api/change-pin") {
        if (!validCredential(body.newPin) || !validCredentialInput(body.currentPin)) {
          return respond(response, 400, { error: "invalid_pin" });
        }
        const ip = clientIp(request, trustProxy);
        if (ip === null) return respond(response, 400, { error: "invalid_client_ip" });
        const result = await accounts.changePin(user.username, body.currentPin, body.newPin, ip);
        if (result.error) return respond(response, result.error === "blocked" ? 429 : 401, { error: result.error });
        return respond(response, 200, { ok: true }, { "Set-Cookie": clearCookie });
      }
      if (path === "/api/data") {
        if (!dataStore) return respond(response, 503, { error: "data_unavailable" });
        if (user.role !== "admin") return respond(response, 403, { error: "forbidden" });
        if (!validateData(body.data) || !Number.isSafeInteger(body.revision) || body.revision < 0) {
          return respond(response, 400, { error: "invalid_data" });
        }
        const normalized = migrateData(body.data);
        const current = await dataStore.load();
        const currentActor = current && findPersonByUsername(current.data, user.username);
        const nextActor = findPersonByUsername(normalized, user.username);
        if ((current && (!currentActor || currentActor.id !== nextActor?.id)) ||
            !nextActor || nextActor.papel !== "admin") {
          return respond(response, 403, { error: "not_in_roster" });
        }
        const now = Date.now();
        for (const [key, deleted] of deletedServices) {
          if (deleted.expires <= now) deletedServices.delete(key);
        }
        const sessionKey = createHash("sha256").update(session).digest("hex");
        const previous = current ? migrateData(current.data) : null;
        const restorable = deletedServices.get(sessionKey)?.service;
        if (previous && current.revision === body.revision && body.operation !== "import" &&
            !validateServiceChanges(previous, normalized, findPersonByUsername(previous, user.username).id, restorable)) {
          return respond(response, 400, { error: "invalid_service_change" });
        }
        if (previous && current.revision === body.revision && body.operation === "import" && backupBeforeImport) {
          try {
            await backupBeforeImport();
          } catch (error) {
            const code = typeof error?.code === "string" && /^[A-Z0-9_]{1,32}$/.test(error.code)
              ? error.code : "backup_failed";
            console.error(JSON.stringify({ event: "backup_before_import_failed", code }));
            return respond(response, 503, { error: "backup_failed" });
          }
        }
        const actor = findPersonByUsername(normalized, user.username);
        const logged = recordServiceActivity(previous, normalized, actor.id, body.operation);
        const saved = await dataStore.save(withoutLegacyPins(logged), body.revision, { session, username: user.username });
        if (saved?.error === "unauthorized") return respond(response, 401, { error: "unauthorized" });
        if (saved && previous && body.operation !== "import") {
          const oldIds = new Set(previous.servicos.map(service => service.id));
          const newIds = new Set(normalized.servicos.map(service => service.id));
          const removed = previous.servicos.filter(service => !newIds.has(service.id));
          const added = normalized.servicos.filter(service => !oldIds.has(service.id));
          if (removed.length === 1 && added.length === 0) {
            const deleted = { service: removed[0], expires: Date.now() + 10000 };
            deletedServices.set(sessionKey, deleted);
            setTimeout(() => {
              if (deletedServices.get(sessionKey) === deleted) deletedServices.delete(sessionKey);
            }, 10000).unref();
          } else if (added.length) {
            deletedServices.delete(sessionKey);
          }
        } else if (saved && body.operation === "import") {
          deletedServices.delete(sessionKey);
        }
        if (saved && current && !dataStore.syncAccounts) {
          const nextActive = activeUsernames(saved.data);
          for (const username of activeUsernames(current.data)) {
            if (!nextActive.has(username)) await accounts.deactivate(username, user.username);
          }
        }
        return respond(response, saved === null ? 409 : 200, saved === null ? { error: "revision_conflict" } : saved);
      }
      if (user.role !== "admin") return respond(response, 403, { error: "forbidden" });
      if (path === "/api/admin/recognition-hash") {
        if (typeof body.name !== "string" || body.name.length > 300 ||
            typeof body.salt !== "string" || !/^[0-9a-f]{32}$/i.test(body.salt)) {
          return respond(response, 400, { error: "invalid_request" });
        }
        const name = normalizeFullName(body.name);
        if (!name) return respond(response, 400, { error: "invalid_request" });
        const hash = createHash("sha256").update(`${body.salt}${name}`, "utf8").digest("hex");
        return respond(response, 200, { hash });
      }
      if (path === "/api/admin/generate-pins") {
        if (!Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 250 ||
            body.ids.some(id => !Number.isSafeInteger(id) || id < 1) ||
            new Set(body.ids).size !== body.ids.length ||
            !Number.isSafeInteger(body.revision) || body.revision < 1) {
          return respond(response, 400, { error: "invalid_request" });
        }
        if (!dataStore || typeof accounts.generatePersonnelPins !== "function") {
          return respond(response, 503, { error: "data_unavailable" });
        }
        const current = await dataStore.load();
        if (!current || current.revision !== body.revision) return respond(response, 409, { error: "revision_conflict" });
        const actor = findPersonByUsername(current.data, user.username);
        if (!actor) return respond(response, 403, { error: "not_in_roster" });
        const targets = body.ids.map(id => current.data.militares.find(person => person.id === id));
        if (targets.some(person => !person || person.estado !== "ativo" || person.id === actor.id ||
            !validUsername(loginNameForPersonnel(person)) ||
            findPersonByUsername(current.data, loginNameForPersonnel(person)) !== person ||
            !["admin", "militar"].includes(person.papel))) {
          return respond(response, 400, { error: "invalid_personnel" });
        }
        const generated = await accounts.generatePersonnelPins(targets.map(person => ({
          id: person.id, username: loginNameForPersonnel(person), role: person.papel,
        })), body.revision, session);
        return respond(response, generated.error === "unauthorized" ? 401 : generated.error ? 409 : 200, generated);
      }
      if (path === "/api/admin/set-pin") {
        if (!validUsername(body.username) || !validCredential(body.pin) || body.username === user.username) {
          return respond(response, 400, { error: "invalid_request" });
        }
        if (!dataStore) return respond(response, 503, { error: "data_unavailable" });
        const current = await dataStore.load();
        const actor = current && findPersonByUsername(current.data, user.username);
        const target = current && findPersonByUsername(current.data, body.username);
        if (!actor || !target) return respond(response, 403, { error: "not_in_roster" });
        if (dataStore.syncAccounts) {
          const result = await accounts.generatePersonnelPins(
            [{ id: target.id, username: body.username, role: target.papel }], current.revision, session, body.pin,
          );
          if (result.error) {
            return respond(response, result.error === "unauthorized" ? 401 : 409, { error: result.error });
          }
          return respond(response, 200, { ok: true });
        }
        await accounts.createAccount(body.username, target.papel);
        const updated = await accounts.adminSetPin(body.username, body.pin);
        return respond(response, updated ? 200 : 400, updated ? { ok: true } : { error: "invalid_account" });
      }
      if (path === "/api/admin/accounts") {
        if (localLoginList) {
          const current = await dataStore?.load();
          const actor = current && findPersonByUsername(current.data, user.username);
          const target = current && findPersonByUsername(current.data, body.username);
          if (!actor || !target || target.id === actor.id || target.papel !== body.role) {
            return respond(response, 403, { error: "not_in_roster" });
          }
        }
        const created = await accounts.createAccount(body.username, body.role);
        if (created) return respond(response, 201, { ok: true });
        const updated = await accounts.setRole(body.username, body.role, user.username);
        return respond(response, updated ? 200 : 400, updated ? { ok: true } : { error: "invalid_account" });
      }
      if (path === "/api/admin/personnel") {
        const created = await accounts.createMilitaryAccounts(body.usernames);
        return respond(response, created ? 201 : 400, created ? { created } : { error: "invalid_personnel" });
      }
      if (path === "/api/admin/invitations") {
        const invitation = await accounts.issueInvitation(body.username);
        return respond(response, invitation ? 200 : 400, invitation ? { invitation, expiresInSeconds: 86400 } : { error: "invalid_account" });
      }
      if (path === "/api/admin/deactivate") {
        const deactivated = await accounts.deactivate(body.username, user.username);
        return respond(response, deactivated ? 200 : 400, deactivated ? { ok: true } : { error: "invalid_account" });
      }
      return respond(response, 404, { error: "not_found" });
    } catch (error) {
      const code = typeof error?.code === "string" && /^[A-Z0-9_]{1,32}$/.test(error.code)
        ? error.code
        : "internal_error";
      console.error(JSON.stringify({ event: "api_internal_error", code }));
      if (!response.headersSent) respond(response, 500, { error: "internal_error" });
      else response.destroy();
    }
  };
}

export function createApi(options) {
  return createServer(createApiHandler(options));
}
