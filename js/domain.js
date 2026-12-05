export const DATA_VERSION = 3;
export const MIN_INTERVAL_DAYS = 3;

export const DAY_TYPES = Object.freeze(["normal", "fim_de_semana", "feriado"]);
export const SITUATIONS = Object.freeze(["apto", "dispensa", "baixa", "ferias", "missao"]);
export const PROFILES = Object.freeze(["militar", "admin"]);
export const AFFILIATIONS = Object.freeze(["EP", "EV"]);
export const PERSONNEL_STATES = Object.freeze(["ativo", "desligado"]);

export function normalizeWarName(value) {
  if (typeof value !== "string") return "";
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function extractAffiliation(value) {
  const raw = String(value || "").trim();
  const isEv = /\bEV\b/i.test(raw);
  const posto = raw.replace(/\s+(?:EP|EV)\s*$/i, "").trim();
  return { posto, vinculo: isEv ? "EV" : "EP" };
}

export function normalizePersonnelRank(posto, vinculo) {
  const extracted = extractAffiliation(posto);
  const affiliation = /\bEV\b/i.test(String(posto || "")) ? "EV" : AFFILIATIONS.includes(vinculo) ? vinculo : extracted.vinculo;
  return { posto: extracted.posto, vinculo: affiliation };
}

export function displayRank(person) {
  if (!person) return "";
  const { posto, vinculo } = normalizePersonnelRank(person.posto, person.vinculo);
  return vinculo === "EV" ? `${posto} EV` : posto;
}

export const SERVICE_TYPES = Object.freeze({
  guarda: [
    { key: "sgt", label: "launch.sgt", quantity: 1, eligible: person => person.posto === "3º Sgt" },
    { key: "cabo", label: "launch.cabo", quantity: 1, eligible: person => person.posto === "Cb" },
    { key: "sd", label: "launch.soldier", quantity: 3, eligible: person => person.posto === "Sd" },
    { key: "rancho", label: "launch.ranch", quantity: 3, eligible: person => person.posto === "Sd" && person.vinculo === "EV" },
  ],
  motorista: [
    { key: "motorista", label: "launch.motorist", quantity: 1, eligible: person => person.motorista === true && person.posto !== "3º Sgt" },
  ],
});

export function isOperator(person) {
  return person?.papel === "admin";
}

export function isAdmin(person) {
  return person?.papel === "admin";
}

export function isEligible(person, type) {
  if (!person || person.estado === "desligado" || person.situacao !== "apto" || person.na_escala !== true) return false;
  return type === "motorista"
    ? person.motorista === true && person.posto !== "3º Sgt"
    : type === "guarda" && person.motorista !== true;
}

export function parseIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { year, month, day, timestamp: Date.UTC(year, month - 1, day) };
}

export function getCalendarDayType(date) {
  const parsed = parseIsoDate(date);
  if (!parsed) return null;
  const weekday = new Date(parsed.timestamp).getUTCDay();
  return weekday === 0 || weekday === 6 ? "fim_de_semana" : "normal";
}

export function isDayTypeCompatible(date, dayType) {
  if (!parseIsoDate(date) || !DAY_TYPES.includes(dayType)) return false;
  return dayType === "feriado" || dayType === getCalendarDayType(date);
}

export function getScaleColor(date, dayType) {
  return dayType === "feriado" || dayType === "fim_de_semana" ||
    getCalendarDayType(date) === "fim_de_semana" ? "vermelha" : "preta";
}

export function isoToday(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dayDistance(first, second) {
  const a = parseIsoDate(first);
  const b = parseIsoDate(second);
  if (!a || !b) return Infinity;
  return Math.abs(a.timestamp - b.timestamp) / 86400000;
}

export function migrateData(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Dados da escala devem ser um objeto JSON.");
  }
  if (!Array.isArray(input.militares) || !Array.isArray(input.servicos)) {
    throw new TypeError("Dados da escala precisam conter listas de militares e serviços.");
  }

  const data = JSON.parse(JSON.stringify(input));
  if (data.versao !== undefined && !Number.isInteger(data.versao)) {
    throw new RangeError("A versão dos dados precisa ser um número inteiro.");
  }
  let version = Number.isInteger(data.versao) ? data.versao : 0;
  if (version > DATA_VERSION || version < 0) {
    throw new RangeError("O arquivo foi criado por uma versão incompatível.");
  }

  while (version < DATA_VERSION) {
    if (version === 0) {
      if (data.trocas !== undefined && !Array.isArray(data.trocas)) {
        throw new TypeError("O histórico de trocas está inválido.");
      }
      data.trocas = data.trocas || [];
      data.militares = data.militares.map(person => ({
        situacao: "apto",
        motorista: false,
        na_escala: true,
        papel: "militar",
        ...person,
      }));
      version = 1;
    } else if (version === 1) {
      if (data.trocas !== undefined && !Array.isArray(data.trocas)) {
        throw new TypeError("O histórico de trocas está inválido.");
      }
      data.trocas = data.trocas || [];
      data.militares = data.militares.map(person => ({
        situacao: "apto",
        motorista: false,
        na_escala: true,
        papel: "militar",
        ...person,
      }));
      data.versao = 2;
      version = 2;
    } else if (version === 2) {
      data.militares = data.militares.map(person => {
        const { posto, vinculo } = normalizePersonnelRank(person.posto, person.vinculo);
        const migrated = {
          ...person,
          posto,
          vinculo,
          estado: person.estado === "desligado" ? "desligado" : "ativo",
          desligado_em: person.desligado_em || "",
          motivo_desligamento: person.motivo_desligamento || "",
          codigo_salt: person.codigo_salt || "",
          codigo_hash: person.codigo_hash || "",
          reconhecimento_salt: person.reconhecimento_salt || "",
          reconhecimento_hash: person.reconhecimento_hash || "",
        };
        delete migrated.hash;
        return migrated;
      });
      data.historico_efetivo = Array.isArray(data.historico_efetivo) ? data.historico_efetivo : [];
      data.versao = 3;
      version = 3;
    }
  }

  data.militares = data.militares.map(person => {
    const { posto, vinculo } = normalizePersonnelRank(person.posto, person.vinculo);
    const migrated = {
      ...person,
      papel: person.papel === "operador" ? "admin" : person.papel,
      posto,
      vinculo,
      estado: person.estado === "desligado" ? "desligado" : "ativo",
      desligado_em: person.desligado_em || "",
      motivo_desligamento: person.motivo_desligamento || "",
      codigo_salt: person.codigo_salt || "",
      codigo_hash: person.codigo_hash || "",
      reconhecimento_salt: person.reconhecimento_salt || "",
      reconhecimento_hash: person.reconhecimento_hash || "",
    };
    delete migrated.hash;
    return migrated;
  });
  data.historico_efetivo = Array.isArray(data.historico_efetivo) ? data.historico_efetivo : [];
  data.versao = DATA_VERSION;
  if (!Array.isArray(data.trocas)) throw new TypeError("O histórico de trocas está inválido.");
  return data;
}

export function mergeRemoteData(localInput, remoteInput) {
  const local = migrateData(localInput);
  const remote = migrateData(remoteInput);
  if (!validateData(local) || !validateData(remote)) {
    throw new TypeError("Não foi possível mesclar os dados locais e remotos.");
  }

  const localPeople = new Map(local.militares.map(person => [person.id, person]));
  const remoteIds = new Set(remote.militares.map(person => person.id));
  const militares = remote.militares.map(person => {
    const current = localPeople.get(person.id);
    return current ? { ...person, ...current, posto: person.posto, guerra: person.guerra } : person;
  });
  for (const person of local.militares) {
    if (!remoteIds.has(person.id)) militares.push(person);
  }

  const merged = {
    ...remote,
    militares,
    servicos: local.servicos,
    trocas: local.trocas,
    historico_efetivo: local.historico_efetivo,
  };
  if (!validateData(merged)) throw new TypeError("A mesclagem dos dados gerou um arquivo inválido.");
  return merged;
}

export function countServices(data, type = null) {
  const counts = new Map();
  for (const service of data.servicos || []) {
    for (const item of service.itens || []) {
      if (type === "motorista" ? item.funcao !== "motorista" :
        type === "guarda" ? service.tipo !== "guarda" || item.funcao === "motorista" :
          type && service.tipo !== type) continue;
      const current = counts.get(item.militar_id) || { total: 0, preta: 0, vermelha: 0, weekends: 0, holidays: 0, ultimo: "" };
      current.total += 1;
      if (getScaleColor(service.data, service.tipo_dia) === "vermelha") current.vermelha += 1;
      else current.preta += 1;
      if (getCalendarDayType(service.data) === "fim_de_semana") current.weekends += 1;
      if (service.tipo_dia === "feriado") current.holidays += 1;
      if (service.data > current.ultimo) current.ultimo = service.data;
      counts.set(item.militar_id, current);
    }
  }
  return counts;
}

function hasServiceWithinInterval(data, personId, date, excludedServiceId = null) {
  return (data.servicos || []).some(service =>
    String(service.id) !== String(excludedServiceId) &&
    (service.itens || []).some(item => String(item.militar_id) === String(personId)) &&
    dayDistance(date, service.data) < MIN_INTERVAL_DAYS);
}

function candidateComparator(counts, type, dayType, preferNonEv) {
  return (first, second) => {
    const a = counts.get(first.id) || { total: 0, preta: 0, vermelha: 0 };
    const b = counts.get(second.id) || { total: 0, preta: 0, vermelha: 0 };
    const specialKey = dayType === "normal" ? "preta" : "vermelha";
    if (a[specialKey] !== b[specialKey]) return a[specialKey] - b[specialKey];
    if (a.total !== b.total) return a.total - b.total;
    if (preferNonEv) {
      const aEv = first.vinculo === "EV" ? 1 : 0;
      const bEv = second.vinculo === "EV" ? 1 : 0;
      if (aEv !== bEv) return aEv - bEv;
    }
    return String(first.guerra).localeCompare(String(second.guerra), "pt-BR");
  };
}

export function suggestService(data, { type, date, dayType }) {
  const definitions = SERVICE_TYPES[type];
  if (!definitions || !parseIsoDate(date) || !DAY_TYPES.includes(dayType)) {
    return { assignments: {}, missing: [], complete: false };
  }
  if (!isDayTypeCompatible(date, dayType)) {
    return { assignments: {}, missing: [], complete: false, reason: "invalid-day-type" };
  }

  const counts = countServices(data, type);
  const assignments = Object.fromEntries(definitions.map(definition => [definition.key, []]));
  const assigned = new Set();
  const missing = [];
  const priority = { motorista: 0, rancho: 1 };
  const orderedDefinitions = [...definitions].sort((a, b) =>
    (priority[a.key] ?? 2) - (priority[b.key] ?? 2));

  for (const definition of orderedDefinitions) {
    const available = (data.militares || [])
      .filter(person => isEligible(person, type) && definition.eligible(person) && !assigned.has(person.id))
      .filter(person => !hasServiceWithinInterval(data, person.id, date))
      .sort(candidateComparator(counts, type, dayType, definition.key === "sd"));

    for (const person of available.slice(0, definition.quantity)) {
      assignments[definition.key].push(person.id);
      assigned.add(person.id);
    }
    if (assignments[definition.key].length < definition.quantity) {
      missing.push({
        function: definition.key,
        required: definition.quantity,
        available: assignments[definition.key].length,
      });
    }
  }

  return { assignments, missing, complete: missing.length === 0 };
}

export function validateService(data, service) {
  const definitions = SERVICE_TYPES[service?.tipo];
  if (!definitions || !parseIsoDate(service.data) || !DAY_TYPES.includes(service.tipo_dia)) {
    return { ok: false, reason: "invalid" };
  }
  if (!isDayTypeCompatible(service.data, service.tipo_dia)) {
    return { ok: false, reason: "invalid-day-type" };
  }
  if ((data.servicos || []).some(existing => existing.tipo === service.tipo && existing.data === service.data)) {
    return { ok: false, reason: "duplicate-date" };
  }
  if (!Array.isArray(service.itens) || service.itens.length !== definitions.reduce((sum, item) => sum + item.quantity, 0)) {
    return { ok: false, reason: "incomplete" };
  }

  const ids = new Set();
  const quantities = Object.fromEntries(definitions.map(item => [item.key, 0]));
  for (const item of service.itens) {
    const definition = definitions.find(candidate => candidate.key === item.funcao);
    const person = (data.militares || []).find(candidate => candidate.id === item.militar_id);
    if (!definition || !person || !isEligible(person, service.tipo) || !definition.eligible(person)) {
      return { ok: false, reason: "ineligible" };
    }
    if (hasServiceWithinInterval(data, person.id, service.data)) {
      return { ok: false, reason: "interval" };
    }
    if (ids.has(person.id)) return { ok: false, reason: "duplicate-person" };
    ids.add(person.id);
    quantities[item.funcao] += 1;
  }
  if (definitions.some(item => quantities[item.key] !== item.quantity)) {
    return { ok: false, reason: "incomplete" };
  }
  return { ok: true };
}

function validateHistoricalService(data, service) {
  const currentDefinitions = SERVICE_TYPES[service?.tipo];
  if (!currentDefinitions || !parseIsoDate(service.data) || !DAY_TYPES.includes(service.tipo_dia) ||
    !Array.isArray(service.itens)) {
    return false;
  }
  const legacyIntegratedGuard = service.tipo === "guarda" &&
    service.itens.length === currentDefinitions.reduce((sum, item) => sum + item.quantity, 0) + 1 &&
    service.itens.some(item => item.funcao === "motorista");
  const definitions = legacyIntegratedGuard
    ? [...currentDefinitions, SERVICE_TYPES.motorista[0]]
    : currentDefinitions;
  if (service.itens.length !== definitions.reduce((sum, item) => sum + item.quantity, 0)) return false;
  const used = new Set();
  const quantities = Object.fromEntries(definitions.map(item => [item.key, 0]));
  for (const item of service.itens) {
    const definition = definitions.find(candidate => candidate.key === item.funcao);
    if (!definition || !data.militares.some(person => person.id === item.militar_id) || used.has(item.militar_id)) {
      return false;
    }
    used.add(item.militar_id);
    quantities[item.funcao] += 1;
  }
  return definitions.every(item => quantities[item.key] === item.quantity);
}

export function validateSwap(data, service, itemIndex, enteringId) {
  if (!service || !Array.isArray(service.itens)) return { ok: false, reason: "service-missing" };
  const item = service.itens[itemIndex];
  const definition = item && (SERVICE_TYPES[service.tipo]?.find(candidate => candidate.key === item.funcao) ||
    (service.tipo === "guarda" && item.funcao === "motorista" ? SERVICE_TYPES.motorista[0] : null));
  const entering = (data.militares || []).find(person => person.id === Number(enteringId));
  if (!item || !definition || !entering) return { ok: false, reason: "invalid" };
  const eligibilityType = definition.key === "motorista" ? "motorista" : service.tipo;
  if (!isEligible(entering, eligibilityType) || !definition.eligible(entering)) {
    return { ok: false, reason: "ineligible" };
  }
  if (String(item.militar_id) === String(entering.id)) return { ok: false, reason: "same-person" };
  if (service.itens.some((current, index) => index !== itemIndex && current.militar_id === entering.id)) {
    return { ok: false, reason: "already-on-service" };
  }
  if (hasServiceWithinInterval(data, entering.id, service.data, service.id)) {
    return { ok: false, reason: "interval" };
  }
  return { ok: true, leavingId: item.militar_id, enteringId: entering.id };
}

export function validateData(input) {
  let data;
  try {
    data = migrateData(input);
  } catch {
    return false;
  }

  const people = new Map();
  const warNames = new Set();
  for (const person of data.militares) {
    if (!person || !Number.isSafeInteger(person.id) || person.id < 1 || people.has(person.id) ||
      typeof person.posto !== "string" || !person.posto.trim() ||
      typeof person.guerra !== "string" || !person.guerra.trim() ||
      !PROFILES.includes(person.papel) || !SITUATIONS.includes(person.situacao) ||
      !AFFILIATIONS.includes(person.vinculo) || !PERSONNEL_STATES.includes(person.estado) ||
      typeof person.motorista !== "boolean" || typeof person.na_escala !== "boolean" ||
      typeof person.desligado_em !== "string" || typeof person.motivo_desligamento !== "string" ||
      typeof person.codigo_salt !== "string" || typeof person.codigo_hash !== "string" ||
      typeof person.reconhecimento_salt !== "string" || typeof person.reconhecimento_hash !== "string" ||
      (person.codigo_hash && !/^[0-9a-f]{64}$/.test(person.codigo_hash)) ||
      (person.codigo_salt && !/^[0-9a-f]{32}$/.test(person.codigo_salt)) ||
      (person.reconhecimento_hash && !/^[0-9a-f]{64}$/.test(person.reconhecimento_hash)) ||
      (person.reconhecimento_salt && !/^[0-9a-f]{32}$/.test(person.reconhecimento_salt)) ||
      person.hash !== undefined) return false;
    const warName = normalizeWarName(person.guerra);
    if (!warName || warNames.has(warName)) return false;
    warNames.add(warName);
    people.set(person.id, person);
  }

  const services = new Map();
  const dates = new Set();
  for (const service of data.servicos) {
    if (!service || !Number.isSafeInteger(service.id) || service.id < 1 || services.has(service.id)) return false;
    const dateKey = `${service.tipo}|${service.data}`;
    if (dates.has(dateKey) || !validateHistoricalService(data, service)) {
      return false;
    }
    dates.add(dateKey);
    services.set(service.id, service);
  }

  const swapIds = new Set();
  for (const swap of data.trocas) {
    if (!swap || !Number.isSafeInteger(swap.id) || swap.id < 1 || swapIds.has(swap.id) ||
      !services.has(swap.servico_id) || !people.has(swap.militar_saiu) ||
      !people.has(swap.militar_entrou) || !people.has(swap.registrado_por) ||
      (swap.data_hora !== undefined && (typeof swap.data_hora !== "string" || !Number.isFinite(Date.parse(swap.data_hora)))) ||
      (swap.motivo !== undefined && typeof swap.motivo !== "string")) return false;
    swapIds.add(swap.id);
  }
  const historyIds = new Set();
  for (const entry of data.historico_efetivo) {
    if (!entry || !Number.isSafeInteger(entry.id) || historyIds.has(entry.id) ||
      typeof entry.data_hora !== "string" || !Number.isFinite(Date.parse(entry.data_hora)) ||
      typeof entry.acao !== "string" || !entry.acao ||
      typeof entry.posto !== "string" || typeof entry.guerra !== "string" ||
      !people.has(entry.feito_por) ||
      (entry.militar_id !== undefined && !Number.isSafeInteger(entry.militar_id))) return false;
    historyIds.add(entry.id);
  }
  return true;
}

export function getHistory(data, personId, today = isoToday()) {
  const services = (data.servicos || [])
    .filter(service => (service.itens || []).some(item => item.militar_id === personId))
    .sort((a, b) => b.data.localeCompare(a.data));
  const last = services.find(service => service.data < today) || null;
  const next = [...services].filter(service => service.data >= today).sort((a, b) => a.data.localeCompare(b.data))[0] || null;
  return {
    services,
    total: services.length,
    preta: services.filter(service => getScaleColor(service.data, service.tipo_dia) === "preta").length,
    vermelha: services.filter(service => getScaleColor(service.data, service.tipo_dia) === "vermelha").length,
    weekends: services.filter(service => getCalendarDayType(service.data) === "fim_de_semana").length,
    holidays: services.filter(service => service.tipo_dia === "feriado").length,
    last,
    next,
  };
}

export function personnelHasHistory(data, personId) {
  const personIdText = String(personId);
  return (data.servicos || []).some(service =>
    (service.itens || []).some(item => String(item.militar_id) === personIdText)) ||
    (data.trocas || []).some(swap =>
      [swap.militar_saiu, swap.militar_entrou, swap.registrado_por].some(id => String(id) === personIdText));
}

export function canDeletePersonnel(data, personId) {
  return !personnelHasHistory(data, personId);
}
