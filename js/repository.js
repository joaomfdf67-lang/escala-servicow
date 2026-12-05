import { DATA_VERSION, isoToday, migrateData, validateData } from "./domain.js";
import { loadScaleData, saveScaleData } from "./api-client.js";

export async function loadRepository() {
  const result = await loadScaleData();
  const data = migrateData(result.data);
  if (!validateData(data) || !Number.isSafeInteger(result.revision) || result.revision < 1) {
    throw new Error("Os dados recebidos pela API são inválidos.");
  }
  return { data, revision: result.revision, readOnly: false };
}

export async function saveRepository(data, revision, operation = "update") {
  const normalized = migrateData(data);
  normalized.atualizado = new Date().toISOString();
  if (!validateData(normalized)) throw new TypeError("Os dados não passaram pela validação.");
  return await saveScaleData(normalized, revision, operation);
}

export async function importRepositoryFile(file) {
  if (!file) throw new TypeError("Escolha um arquivo JSON.");
  const parsed = migrateData(JSON.parse(await file.text()));
  if (!validateData(parsed)) throw new TypeError("Arquivo inválido ou incompatível.");
  parsed.atualizado = new Date().toISOString();
  return parsed;
}

export async function saveImportedRepository(data, revision) {
  const normalized = migrateData(data);
  if (!validateData(normalized)) throw new TypeError("Arquivo inválido ou incompatível.");
  return await saveRepository(normalized, revision, "import");
}

export function exportRepository(data) {
  const versioned = migrateData(data);
  versioned.versao = DATA_VERSION;
  const blob = new Blob([JSON.stringify(versioned, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `escala-${isoToday()}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
