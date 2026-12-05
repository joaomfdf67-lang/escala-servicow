import { DATA_VERSION, isoToday, migrateData, validateData } from "./domain.js";

const STORAGE_KEY = "escala_dados";

function parseAndMigrate(json) {
  return migrateData(JSON.parse(json));
}

export async function loadRepository() {
  let remote = null;
  let remoteError = null;
  try {
    let response = await fetch("./dados.json", { cache: "no-store" });
    if (response.status === 404) {
      response = await fetch("./docs/dados.json", { cache: "no-store" });
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    remote = migrateData(await response.json());
    if (!validateData(remote)) throw new Error("O arquivo publicado não passou pela validação.");
  } catch (error) {
    remoteError = error;
  }

  let rawLocal = null;
  try {
    rawLocal = localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.error("Não foi possível consultar os dados locais.", error);
    if (remote) {
      return {
        data: remote,
        readOnly: true,
        localRecoveryRequired: true,
        remoteUpdateAvailable: false,
        warning: error,
      };
    }
    throw new Error("O armazenamento local não está disponível e não há uma cópia remota.");
  }
  let local = null;
  let localError = null;
  if (rawLocal) {
    try {
      local = parseAndMigrate(rawLocal);
      if (!validateData(local)) throw new Error("Os dados locais não passaram pela validação.");
    } catch (error) {
      localError = error;
    }
  }

  if (localError) {
    if (remote) {
      return {
        data: remote,
        readOnly: true,
        localRecoveryRequired: true,
        remoteUpdateAvailable: false,
        warning: localError,
      };
    }
    throw new Error("Os dados salvos neste aparelho estão inválidos e não há uma cópia remota disponível.");
  }

  if (local && remote) {
    const remoteTime = Date.parse(remote.atualizado || "");
    const localTime = Date.parse(local.atualizado || "");
    return {
      data: local,
      readOnly: false,
      localRecoveryRequired: false,
      remoteUpdateAvailable: Number.isFinite(remoteTime) && (!Number.isFinite(localTime) || remoteTime > localTime),
      remote,
      warning: null,
    };
  }

  if (local) {
    return { data: local, readOnly: false, localRecoveryRequired: false, remoteUpdateAvailable: false, warning: remoteError };
  }
  if (remote) {
    return { data: remote, readOnly: false, localRecoveryRequired: false, remoteUpdateAvailable: false, warning: null };
  }
  throw new Error("Não foi possível carregar o arquivo da escala nem os dados salvos neste aparelho.");
}

export function saveRepository(data) {
  const normalized = migrateData(data);
  normalized.atualizado = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (error) {
    console.error("Não foi possível salvar os dados no armazenamento local.", error);
    throw new Error("storage");
  }
  return normalized;
}

export async function importRepositoryFile(file) {
  if (!file) throw new TypeError("Escolha um arquivo JSON.");
  const parsed = migrateData(JSON.parse(await file.text()));
  if (!validateData(parsed)) throw new TypeError("Arquivo inválido ou incompatível.");
  parsed.atualizado = new Date().toISOString();
  return parsed;
}

export function saveImportedRepository(data) {
  const normalized = migrateData(data);
  if (!validateData(normalized)) throw new TypeError("Arquivo inválido ou incompatível.");
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (error) {
    console.error("Não foi possível salvar o backup importado.", error);
    throw new Error("storage");
  }
  return normalized;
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
