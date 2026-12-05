import { displayRank, migrateData, normalizePersonnelRank, normalizeWarName, validateData } from "./domain.js";
import { hashRecognitionOnServer } from "./api-client.js";

export function normalizeFullName(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleUpperCase("pt-BR").replace(/\s+/g, " ").trim();
}

function getCrypto() {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error("crypto-unavailable");
  }
  return globalThis.crypto;
}

function toHex(bytes) {
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function createRecognitionSalt() {
  return toHex(getCrypto().getRandomValues(new Uint8Array(16)));
}

export function updatePersonnelStatus(person, status, { date = new Date().toISOString(), reason = "" } = {}) {
  if (!person || !["ativo", "desligado"].includes(status)) throw new TypeError("personnel-status");
  return status === "desligado"
    ? { ...person, estado: status, desligado_em: date, motivo_desligamento: reason }
    : { ...person, estado: status, desligado_em: "", motivo_desligamento: "" };
}

export function createRosterSnapshot(data) {
  const normalized = migrateData(data);
  if (!validateData(normalized)) throw new TypeError("snapshot-data");
  return JSON.stringify(normalized);
}

export function restoreRosterSnapshot(snapshot) {
  if (typeof snapshot !== "string") throw new TypeError("snapshot-format");
  const normalized = migrateData(JSON.parse(snapshot));
  if (!validateData(normalized)) throw new TypeError("snapshot-data");
  return normalized;
}

export async function hashRecognitionName(fullName, salt) {
  const normalized = normalizeFullName(fullName);
  if (!normalized || !/^[0-9a-f]{32}$/i.test(salt)) throw new TypeError("recognition-input");
  if (!globalThis.crypto?.subtle) return hashRecognitionOnServer(normalized, salt);
  const digest = await getCrypto().subtle.digest("SHA-256", new TextEncoder().encode(`${salt}${normalized}`));
  return toHex(new Uint8Array(digest));
}

function getIncomingName(record) {
  return record.nome_de_guerra || record.nome || record.guerra || "";
}

export function parsePersonnelFile(source) {
  const parsed = JSON.parse(source);
  const records = Array.isArray(parsed) ? parsed : parsed?.militares;
  if (!Array.isArray(records) || !records.length) throw new TypeError("personnel-file-format");
  return records.map(entry => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
        typeof entry.posto !== "string" ||
        !["guerra", "nome_de_guerra", "nome"].some(key => typeof entry[key] === "string") ||
        (entry.vinculo !== undefined && !["EP", "EV"].includes(entry.vinculo)) ||
        (entry.estado !== undefined && !["ativo", "desligado"].includes(entry.estado)) ||
        (entry.nome_completo !== undefined && typeof entry.nome_completo !== "string") ||
        (entry.confianca !== undefined && !["alta", "media", "baixa"].includes(entry.confianca))) {
      throw new TypeError("personnel-file-format");
    }
    const { posto, vinculo } = normalizePersonnelRank(entry.posto, entry.vinculo);
    return {
      posto, vinculo, guerra: getIncomingName(entry).trim(),
      nome_completo: entry.nome_completo || "",
      confianca: entry.confianca || "alta",
      ...(entry.estado === "desligado" ? { needsReview: true, reviewReasons: ["importedInactive"] } : {}),
    };
  });
}

function normalizeRecord(record) {
  const postoSource = record.posto || "";
  const { posto, vinculo } = normalizePersonnelRank(postoSource, record.vinculo);
  return {
    ...record,
    posto,
    vinculo,
    guerra: String(getIncomingName(record)).trim(),
  };
}

function needsReview(record) {
  return record.needsReview === true || record.review === true ||
    !record.guerra || record.confianca === "baixa" ||
    !["3º Sgt", "Cb", "Sd"].includes(normalizePersonnelRank(record.posto, record.vinculo).posto);
}

export async function comparePersonnel(currentPeople, incomingRecords) {
  if (!Array.isArray(currentPeople) || !Array.isArray(incomingRecords)) {
    throw new TypeError("A comparação precisa receber listas de pessoas.");
  }
  const result = { novos: [], mudancas: [], ausentes: [], iguais: [], revisar: [] };
  const matchedIds = new Set();
  const incomingWarNames = new Set();
  const activePeople = currentPeople;
  const incomingCounts = new Map();
  for (const rawRecord of incomingRecords) {
    if (!rawRecord || typeof rawRecord !== "object" || Array.isArray(rawRecord)) {
      throw new TypeError("Cada registro importado precisa ser um objeto.");
    }
    const name = normalizeWarName(normalizeRecord(rawRecord).guerra);
    if (name) incomingCounts.set(name, (incomingCounts.get(name) || 0) + 1);
  }

  for (const rawRecord of incomingRecords) {
    if (!rawRecord || typeof rawRecord !== "object" || Array.isArray(rawRecord)) {
      throw new TypeError("Cada registro importado precisa ser um objeto.");
    }
    const record = normalizeRecord(rawRecord);
    const warName = normalizeWarName(record.guerra);
    if (warName && incomingWarNames.has(warName)) {
      result.revisar.push({ record, reasons: ["nome_de_guerra_duplicado"], selected: false });
      continue;
    }
    if (warName) incomingWarNames.add(warName);
    if (needsReview(rawRecord)) {
      result.revisar.push({ record, reasons: rawRecord.reviewReasons || ["revisar"] });
      continue;
    }

    let matches = [];
    if (record.nome_completo) {
      const normalizedName = normalizeFullName(record.nome_completo);
      for (const person of activePeople) {
        if (!person.reconhecimento_salt || !person.reconhecimento_hash) continue;
        const digest = await hashRecognitionName(normalizedName, person.reconhecimento_salt);
        if (digest === person.reconhecimento_hash) matches.push(person);
      }
    }
    if (!matches.length) {
      matches = activePeople.filter(person => normalizeWarName(person.guerra) === warName);
    }

    if (matches.length > 1) {
      result.revisar.push({ record, reasons: ["correspondencia_ambigua"] });
      continue;
    }
    if (!matches.length) {
      result.novos.push({ record, selected: incomingCounts.get(warName) === 1 });
      continue;
    }

    const current = matches[0];
    matchedIds.add(current.id);
    const changed = current.estado === "desligado" || current.posto !== record.posto || current.vinculo !== record.vinculo ||
      current.guerra.toLocaleLowerCase("pt-BR") !== record.guerra.toLocaleLowerCase("pt-BR");
    const entry = { current, record, selected: incomingCounts.get(warName) === 1, reactivate: current.estado === "desligado" };
    result[changed ? "mudancas" : "iguais"].push(entry);
  }

  result.ausentes = activePeople
    .filter(person => person.estado !== "desligado")
    .filter(person => !matchedIds.has(person.id))
    .map(person => ({ current: person, selected: false }));
  return result;
}

export function isRosterDuplicate(people, _posto, _vinculo, guerra, exceptId = null) {
  const name = normalizeWarName(String(guerra || ""));
  return people.some(person =>
    String(person.id) !== String(exceptId) &&
    normalizeWarName(person.guerra) === name);
}

export function isIncomingDuplicate(records, targetIndex, _posto, _vinculo, guerra) {
  const name = normalizeWarName(String(guerra || ""));
  return records.some((item, index) => {
    if (index === targetIndex) return false;
    const record = normalizeRecord(item.record || item);
    return normalizeWarName(record.guerra) === name;
  });
}

export function rosterChangeSummary(result, disabledCount = 0) {
  return {
    newCount: result.novos.filter(item => item.selected).length,
    changedCount: result.mudancas.filter(item => item.selected).length,
    disabledCount,
  };
}

export function rankForReview(person) {
  return displayRank(person);
}
