import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { prepareRestore } from "./prepare-restore.js";

if (!stdin.isTTY || !stdout.isTTY) throw new Error("A preparação da restauração exige um terminal privado e interativo.");
const input = createInterface({ input: stdin, output: stdout });
try {
  const source = (await input.question("Caminho do arquivo SQLite de backup: ")).trim().replace(/^"|"$/g, "");
  const pepper = (await input.question("Caminho da configuração antiga, se necessária (ou Enter): ")).trim().replace(/^"|"$/g, "");
  if (!source) throw new Error("Informe o arquivo de backup.");
  const result = await prepareRestore(source, { pepperPath: pepper || undefined });
  stdout.write(`Cópia verificada criada na pasta Escala-backups da sua pasta de usuário: ${result.name}\n`);
  stdout.write("O banco em uso não foi alterado. Pare o servidor e siga as instruções de restauração na documentação.\n");
  stdout.write("Se houver arquivo de configuração antiga, preserve-o junto com o banco; não é possível validar sua correspondência sem testar os códigos.\n");
} finally {
  input.close();
}
