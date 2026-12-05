import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Accounts } from "./accounts.js";
import { localConfiguration } from "./local-config.js";
import { validPin } from "./security.js";

let input = "";
for await (const chunk of process.stdin) {
  input += chunk.toString("utf8");
  if (input.length > 32) throw new Error("Entrada inválida.");
}
const pin = input.trim();
if (!validPin(pin)) throw new Error("A senha deve ter quatro números e não pode ser uma sequência simples.");
const config = localConfiguration();
const invitation = readFileSync(resolve(".local-data", "convite-admin.txt"), "utf8").trim();
const accounts = new Accounts(config.database, config.pepper);
try {
  const rows = accounts.db.prepare("SELECT username, pin_hash FROM accounts WHERE role = 'admin' AND active = 1").all();
  const count = accounts.db.prepare("SELECT COUNT(*) AS count FROM accounts").get().count;
  if (count !== 1 || rows.length !== 1 || rows[0].pin_hash !== null) {
    throw new Error("A senha inicial só pode ser definida para um administrador ainda não ativado.");
  }
  const result = await accounts.authenticate(rows[0].username, pin, invitation, "127.0.0.1");
  if (result.error) throw new Error(result.error === "blocked"
    ? "A conta está temporariamente bloqueada; aguarde antes de tentar novamente."
    : "Não foi possível ativar o administrador com o convite local.");
  accounts.logout(result.session);
  console.log("Senha inicial configurada. Entre pela interface local.");
} finally {
  accounts.close();
}
