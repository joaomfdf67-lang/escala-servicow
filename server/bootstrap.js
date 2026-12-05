import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Accounts } from "./accounts.js";
import { configuration } from "./config.js";

const username = process.argv[2];
if (!username) throw new Error("Uso: npm run bootstrap:admin -- grafex.nome");
const config = configuration();
mkdirSync(dirname(config.database), { recursive: true, mode: 0o700 });
const accounts = new Accounts(config.database, config.pepper);
try {
  const invitation = accounts.bootstrap(username);
  console.log(`Convite único para ${username} (válido por 24 horas): ${invitation}`);
  console.log("Entregue o convite ao administrador por canal privado. Ele não será exibido novamente.");
} finally {
  accounts.close();
}
