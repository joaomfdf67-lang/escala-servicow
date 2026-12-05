import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { Accounts } from "./accounts.js";
import { backupLocalDatabase } from "./admin-recovery.js";
import { isPrivateIPv4 } from "./api.js";
import { localConfiguration } from "./local-config.js";
import { createLocalApp } from "./local-app.js";
import { SqliteDataStore } from "./sqlite-data-store.js";

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT inválida.");
const intranet = process.env.ESCALA_INTRANET || "0";
if (!["0", "1"].includes(intranet)) throw new Error("ESCALA_INTRANET deve ser 0 ou 1.");
const secure = process.env.COOKIE_SECURE || "0";
if (!["0", "1"].includes(secure)) throw new Error("COOKIE_SECURE deve ser 0 ou 1.");
const config = localConfiguration();
if (!existsSync(config.database)) throw new Error("Banco local ausente. Execute npm run local:setup primeiro.");
const accounts = new Accounts(config.database, config.pepper);
const dataStore = new SqliteDataStore(config.database, { syncAccounts: true });
const stored = dataStore.load();
if (accounts.db.prepare("SELECT 1 FROM accounts WHERE role = 'operador' LIMIT 1").get() ||
    stored?.data?.militares?.some(person => person.papel === "operador")) {
  accounts.close();
  dataStore.close();
  throw new Error("Perfis antigos encontrados. Execute npm run local:migrar-perfis com o servidor parado.");
}
const origin = `http://127.0.0.1:${port}`;
const addresses = intranet === "1"
  ? [...new Set(Object.values(networkInterfaces()).flat().filter(item => item && item.family === "IPv4" && isPrivateIPv4(item.address)).map(item => item.address))]
  : [];
const intranetOrigins = addresses.map(address => `http://${address}:${port}`);
const server = createLocalApp({
  accounts, dataStore, origin, intranetOrigins, cookieSecure: secure === "1",
  backupBeforeImport: () => backupLocalDatabase(config),
});
server.listen(port, intranet === "1" ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`Aplicativo local: ${origin}`);
  for (const address of intranetOrigins) console.log(`Rede interna: ${address}`);
  if (intranet === "1") console.warn("HTTP não cifra códigos nem sessões. Restrinja o acesso no firewall à rede autorizada.");
  if (intranet === "1" && !intranetOrigins.length) console.warn("Nenhum endereço IPv4 privado encontrado; acesso pela rede indisponível.");
  if (secure === "1") console.warn("COOKIE_SECURE exige HTTPS no navegador; o servidor local atende apenas HTTP.");
});
