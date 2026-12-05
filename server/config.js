import { resolve } from "node:path";

export function configuration() {
  const encoded = process.env.ESCALA_PIN_PEPPER || "";
  if (!/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
    throw new Error("Defina ESCALA_PIN_PEPPER como 32 bytes aleatórios codificados em base64.");
  }
  return {
    database: resolve(process.env.ESCALA_DATABASE || ".local-data/escala.sqlite"),
    pepper: Buffer.from(encoded, "base64"),
  };
}
