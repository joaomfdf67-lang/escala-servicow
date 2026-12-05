import { existsSync } from "node:fs";
import { Accounts } from "./accounts.js";
import { createApi } from "./api.js";
import { configuration } from "./config.js";
import { SqliteDataStore } from "./sqlite-data-store.js";

const config = configuration();
if (!existsSync(config.database)) throw new Error("Banco ausente. Crie o administrador inicial antes de iniciar a API.");
const origin = process.env.ESCALA_ORIGIN;
if (!origin) throw new Error("Defina ESCALA_ORIGIN com a origem pública do aplicativo.");
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT inválida.");
const accounts = new Accounts(config.database, config.pepper);
const dataStore = new SqliteDataStore(config.database);
const server = createApi({ accounts, dataStore, origin, trustProxy: process.env.ESCALA_TRUST_PROXY === "1" });
server.listen(port, "127.0.0.1", () => console.log(`API disponível em 127.0.0.1:${port}`));
