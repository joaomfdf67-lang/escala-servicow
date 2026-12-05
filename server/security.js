import { createHmac, scrypt } from "node:crypto";
import { isValidCredential, isWeakPin } from "../js/auth.js";

const usernamePattern = /^grafex\.[a-z0-9]+(?:\.[a-z0-9]+)*$/;

export function validUsername(value) {
  return typeof value === "string" && value.length <= 80 && usernamePattern.test(value);
}

export function validPin(value) {
  return typeof value === "string" && /^\d{4}$/.test(value) && !isWeakPin(value);
}

export function validCredential(value) {
  return isValidCredential(value);
}

export function validCredentialInput(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 128;
}

export function derivePinHash(pepper, pin, salt) {
  const secret = createHmac("sha256", pepper).update(pin).digest();
  return scryptPin(secret, salt);
}

export function deriveSimplePinHash(pin, salt) {
  return scryptPin(pin, salt);
}

function scryptPin(secret, salt) {
  return new Promise((resolve, reject) => {
    scrypt(secret, Buffer.from(salt, "hex"), 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}
