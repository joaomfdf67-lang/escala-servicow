export function isWeakPin(code) {
  return isWeakCode(code);
}

export function isValidCredential(value) {
  return typeof value === "string" && (
    (/^\d{4}$/.test(value) && !isWeakPin(value)) ||
    (value.length >= 8 && value.length <= 128 && /\S/.test(value))
  );
}

function normalizeCallsign(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "");
}

export function normalizeLoginName(value) {
  const raw = String(value || "").trim().replace(/^grafex(?:\.|\s+)?/i, "");
  const callsign = normalizeCallsign(raw);
  return callsign ? `grafex.${callsign}` : "";
}

export function loginNameForPersonnel(person) {
  const callsign = normalizeCallsign(person?.guerra);
  return callsign ? `grafex.${callsign}` : "";
}

export function findPersonByUsername(data, username) {
  const login = normalizeLoginName(username);
  if (!login) return null;
  const matches = (data.militares || []).filter(person =>
    person.estado === "ativo" && loginNameForPersonnel(person) === login);
  return matches.length === 1 ? matches[0] : null;
}

function isWeakCode(code) {
  if (/^(\d)\1{3}$/.test(code) || ["1234", "4321", "0000"].includes(code)) return true;
  const digits = [...code].map(Number);
  const step = digits[1] - digits[0];
  return Math.abs(step) <= 2 && digits.every((digit, index) => index === 0 || digit - digits[index - 1] === step);
}
