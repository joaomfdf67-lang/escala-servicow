function cryptoProvider() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error("crypto-unavailable");
  }
  return globalThis.crypto;
}

function bytesToHex(bytes) {
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function randomPinSalt() {
  return bytesToHex(cryptoProvider().getRandomValues(new Uint8Array(16)));
}

export function isWeakPin(code) {
  return isWeakCode(code);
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

export async function hashCode(salt, code) {
  if (!/^\d{4}$/.test(code)) throw new TypeError("code-format");
  const digest = await cryptoProvider().subtle.digest("SHA-256", new TextEncoder().encode(`${salt}${code}`));
  return bytesToHex(new Uint8Array(digest));
}

export async function verifyPersonPin(person, code) {
  if (!person?.codigo_salt || !person?.codigo_hash || !/^\d{4}$/.test(code)) return false;
  return await hashCode(person.codigo_salt, code) === person.codigo_hash;
}

function isWeakCode(code) {
  if (/^(\d)\1{3}$/.test(code) || ["1234", "4321", "0000"].includes(code)) return true;
  const digits = [...code].map(Number);
  const step = digits[1] - digits[0];
  return Math.abs(step) <= 2 && digits.every((digit, index) => index === 0 || digit - digits[index - 1] === step);
}

export async function codeAlreadyExists(people, code, excludeId) {
  for (const person of people) {
    if (String(person.id) === String(excludeId) || !person.codigo_hash || !person.codigo_salt) continue;
    if (await hashCode(person.codigo_salt, code) === person.codigo_hash) return true;
  }
  return false;
}

export async function generateUniqueCode(people, excludeId) {
  const crypto = cryptoProvider();
  for (let attempt = 0; attempt < 10000; attempt += 1) {
    const sample = new Uint16Array(1);
    crypto.getRandomValues(sample);
    if (sample[0] >= 60000) continue;
    const code = String(sample[0] % 10000).padStart(4, "0");
    if (isWeakCode(code) || await codeAlreadyExists(people, code, excludeId)) continue;
    const salt = randomPinSalt();
    return { code, salt, hash: await hashCode(salt, code) };
  }
  throw new Error("code-generation-failed");
}

export function createPinLockoutStore(storage = globalThis.localStorage, key = "escala_pin_attempts") {
  const empty = { failures: 0, rounds: 0, blockedUntil: 0 };
  const read = () => {
    try {
      const saved = JSON.parse(storage.getItem(key) || "null");
      if (!saved || !Number.isInteger(saved.failures) || !Number.isInteger(saved.rounds) ||
        !Number.isFinite(saved.blockedUntil)) return { ...empty };
      return saved;
    } catch (error) {
      console.error("Não foi possível ler o limite de tentativas do código.", error);
      return { ...empty };
    }
  };
  const write = value => {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error("Não foi possível salvar o limite de tentativas do código.", error);
    }
  };
  return {
    current: read,
    secondsRemaining(now = Date.now()) {
      return Math.max(0, Math.ceil((read().blockedUntil - now) / 1000));
    },
    failure(now = Date.now()) {
      const current = read();
      current.failures += 1;
      if (current.failures >= 5) {
        current.rounds += 1;
        const delay = Math.min(30 * 2 ** (current.rounds - 1), 15 * 60) * 1000;
        current.blockedUntil = now + delay;
        current.failures = 0;
      }
      write(current);
      return Math.max(0, Math.ceil((current.blockedUntil - now) / 1000));
    },
    success() {
      try {
        storage.removeItem(key);
      } catch (error) {
        console.error("Não foi possível limpar as tentativas do código.", error);
      }
    },
  };
}
