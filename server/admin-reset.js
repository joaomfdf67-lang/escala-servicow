import { randomInt } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Accounts } from "./accounts.js";
import { backupLocalDatabase, recoverAdministrator, recoveryCandidates } from "./admin-recovery.js";
import { localConfiguration } from "./local-config.js";
import { validPin } from "./security.js";

if (!stdin.isTTY || !stdout.isTTY) {
  throw new Error("Execute este comando diretamente em um terminal privado, sem redirecionar a saída.");
}
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--admin-atual")) {
  throw new Error("Opção inválida.");
}
const config = localConfiguration();
const backupDirectory = await backupLocalDatabase(config);
const accounts = new Accounts(config.database, config.pepper);
try {
  const candidates = recoveryCandidates(accounts.db);
  if (!candidates.length) throw new Error("Não há militar ativo para selecionar.");
  let selected;
  if (args[0] === "--admin-atual") {
    const admins = candidates.filter(candidate => candidate.role === "admin");
    if (admins.length !== 1) throw new Error("Não há exatamente um administrador ativo; execute o comando sem opções.");
    [selected] = admins;
  } else {
    candidates.forEach((candidate, index) => stdout.write(`${index + 1}. ${candidate.label}\n`));
    const input = createInterface({ input: stdin, output: stdout });
    let answer;
    try {
      answer = await input.question("Número do administrador: ");
    } finally {
      input.close();
    }
    if (!/^[1-9]\d*$/.test(answer.trim())) throw new Error("Seleção inválida.");
    selected = candidates[Number(answer.trim()) - 1];
    if (!selected) throw new Error("Seleção inválida.");
  }
  let pin;
  do {
    pin = String(randomInt(10000)).padStart(4, "0");
  } while (!validPin(pin));
  await recoverAdministrator(accounts, selected.username, pin);
  stdout.write(`Administrador recuperado. Código exibido uma única vez: ${pin}\n`);
  stdout.write(`Backup anterior à alteração: ${backupDirectory}\n`);
} finally {
  accounts.close();
}
