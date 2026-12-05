export class ApiError extends Error {
  constructor(status, code) {
    super(code || `api-http-${status}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code || "";
  }
}

async function request(path, { method = "GET", body } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? { Accept: "application/json" } : {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Escala-CSRF": "1",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    console.error("A API não está acessível.", error);
    throw new ApiError(0, "api_unavailable");
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    console.error("A API retornou uma resposta inválida.", error);
    throw new ApiError(response.status, "invalid_api_response");
  }
  if (!response.ok) throw new ApiError(response.status, result?.error);
  return result;
}

export async function getSession() {
  try {
    const result = await request("/api/session");
    return result.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export function loginAccount(username, pin) {
  return request("/api/login", { method: "POST", body: { username, pin } });
}

export async function getLoginCandidates() {
  const result = await request("/api/login-candidates");
  if (!Array.isArray(result.candidates) || result.candidates.some(candidate =>
    !candidate || typeof candidate.username !== "string" || typeof candidate.name !== "string")) {
    throw new Error("Lista de acesso inválida.");
  }
  return result.candidates;
}

export function changePin(currentPin, newPin) {
  return request("/api/change-pin", { method: "POST", body: { currentPin, newPin } });
}

export async function hashRecognitionOnServer(name, salt) {
  const result = await request("/api/admin/recognition-hash", { method: "POST", body: { name, salt } });
  if (typeof result.hash !== "string" || !/^[0-9a-f]{64}$/.test(result.hash)) {
    throw new Error("Resposta de reconhecimento inválida.");
  }
  return result.hash;
}

export function setPersonnelPin(username, pin) {
  return request("/api/admin/set-pin", { method: "POST", body: { username, pin } });
}

export async function generatePersonnelPins(ids, revision) {
  const result = await request("/api/admin/generate-pins", { method: "POST", body: { ids, revision } });
  if (!Array.isArray(result.codes) || result.codes.length !== ids.length ||
      result.codes.some((item, index) => item?.id !== ids[index] || !/^\d{4}$/.test(item.pin)) ||
      result.revision !== revision + 1 || !Array.isArray(result.activity) ||
      result.activity.length !== ids.length || result.activity.some((entry, index) =>
        !Number.isSafeInteger(entry?.id) || entry.militar_id !== ids[index] ||
        !Number.isSafeInteger(entry.feito_por) || typeof entry.acao !== "string" ||
        typeof entry.posto !== "string" || typeof entry.guerra !== "string" ||
        typeof entry.data_hora !== "string" || !Number.isFinite(Date.parse(entry.data_hora)))) {
    throw new Error("Resposta de códigos inválida.");
  }
  return result;
}

export function logoutAccount() {
  return request("/api/logout", { method: "POST", body: {} });
}

export function loadScaleData() {
  return request("/api/data");
}

export async function downloadDatabaseBackup() {
  const response = await fetch("/api/admin/backup", { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) {
    const result = await response.json();
    throw new ApiError(response.status, result?.error);
  }
  if (response.headers.get("content-type") !== "application/vnd.sqlite3") {
    throw new ApiError(response.status, "invalid_api_response");
  }
  return await response.blob();
}

export function saveScaleData(data, revision, operation = "update") {
  return request("/api/data", { method: "POST", body: { data, revision, operation } });
}

export function createAccount(username, role) {
  return request("/api/admin/accounts", { method: "POST", body: { username, role } });
}
