import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("admin sees the server-recorded service change in the history", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-history-ui-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  let store = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  const person = (id, guerra, motorista) => ({
    id, guerra, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista, na_escala: true, papel: id === 1 ? "admin" : "militar",
  });
  store.save({
    versao: 3, militares: [person(1, "ExemploAdmin", false), person(2, "ExemploMotorista", true)],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  store.close();
  store = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${45300 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('nav [data-route="launch"]').click();
    await page.locator("#launch-type").selectOption("motorista");
    await page.locator("#launch-date").fill("2027-01-30");
    await page.locator("#launch-date").press("Tab");
    await page.getByRole("button", { name: "Sugerir escala" }).click();
    await page.getByRole("button", { name: "Salvar serviço" }).click();
    await expect(page.getByText("Serviço salvo no servidor.", { exact: true })).toBeVisible();
    await page.locator('nav [data-route="counts"]').click();
    const history = page.locator(".personnel-history");
    await expect(history.getByRole("heading", { name: "Histórico de alterações" })).toBeVisible();
    await expect(history).toContainText("Serviço lançado ou restaurado");
    await expect(history).toContainText("ExemploAdmin");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
