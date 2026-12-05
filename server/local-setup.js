import { closeSync, mkdirSync, openSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Accounts } from "./accounts.js";
import { localConfiguration } from "./local-config.js";
import { validUsername } from "./security.js";

const username = process.argv[2];
if (!validUsername(username)) throw new Error("Informe o login do administrador: npm run local:setup -- grafex.nome");
const config = localConfiguration();
const invitationFile = resolve(".local-data", "convite-admin.txt");
mkdirSync(dirname(config.database), { recursive: true, mode: 0o700 });
mkdirSync(dirname(invitationFile), { recursive: true, mode: 0o700 });
const descriptor = openSync(invitationFile, "wx", 0o600);
let accounts;
let bootstrapped = false;
try {
  accounts = new Accounts(config.database, config.pepper);
  const invitation = accounts.bootstrap(username);
  bootstrapped = true;
  writeFileSync(descriptor, invitation, "utf8");
  console.log("Administrador preparado. Abra .local-data\\convite-admin.txt em privado para o primeiro acesso.");
} catch (error) {
  closeSync(descriptor);
  unlinkSync(invitationFile);
  if (bootstrapped) throw new Error("O administrador foi criado, mas não foi possível salvar o convite. O banco precisa de recuperação pelo administrador.", { cause: error });
  throw error;
} finally {
  accounts?.close();
}
closeSync(descriptor);
