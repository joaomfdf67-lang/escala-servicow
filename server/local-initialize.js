import { randomInt } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { DatabaseSync } from "node:sqlite";
import { loginNameForPersonnel } from "../js/auth.js";
import { Accounts } from "./accounts.js";
import { backupLocalDatabase } from "./admin-recovery.js";
import { localConfiguration } from "./local-config.js";
import { validPin, validUsername } from "./security.js";

const config = localConfiguration();
const existed = existsSync(config.database);
let hasAccounts = false;
if (existed) {
  const db = new DatabaseSync(config.database, { readOnly: true });
  try {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'accounts'").get()) {
      throw new Error("Banco existente não contém a tabela de contas. Não foi alterado.");
    }
    hasAccounts = db.prepare("SELECT COUNT(*) AS count FROM accounts").get().count > 0;
  } finally {
    db.close();
  }
}
if (!hasAccounts) {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("A primeira instalação exige um terminal privado e interativo.");
  if (existed) await backupLocalDatabase(config);
  mkdirSync(dirname(config.database), { recursive: true, mode: 0o700 });
  const accounts = new Accounts(config.database, config.pepper);
  try {
    const input = createInterface({ input: stdin, output: stdout });
    let name;
    try {
      name = (await input.question("Nome de guerra do primeiro administrador: ")).trim();
    } finally {
      input.close();
    }
    const username = loginNameForPersonnel({ guerra: name });
    if (!name || name.length > 60 || !validUsername(username)) throw new Error("Nome de guerra inválido.");
    let pin;
    do {
      pin = String(randomInt(10000)).padStart(4, "0");
    } while (!validPin(pin));
    await accounts.initializeFirstAdmin(username, pin);
    stdout.write(`Administrador inicial criado. Código exibido uma única vez: ${pin}\n`);
    stdout.write("Guarde o código em local privado; o administrador poderá alterá-lo após entrar.\n");
  } finally {
    accounts.close();
  }
}
