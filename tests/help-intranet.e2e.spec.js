import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("help and about describe the current intranet login", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-help-ui-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  let store = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  store.save({
    versao: 3, militares: [{
      id: 1, guerra: "ExemploAdmin", posto: "Sd", vinculo: "EP", estado: "ativo",
      situacao: "apto", motorista: false, na_escala: true, papel: "admin",
    }], servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  store.close();
  store = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${45400 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('nav [data-route="more"]').click();
    await page.locator('#main-content [data-route="help"]').click();
    await expect(page.getByText(/Escolha seu nome de guerra e digite o código/)).toBeVisible();
    await page.locator('nav [data-route="more"]').click();
    await page.locator('#main-content [data-route="about"]').click();
    await expect(page.getByText(/Escolha seu nome de guerra e informe o código/)).toBeVisible();
    await expect(page.getByText(/HTTP não cifra a comunicação/)).toBeVisible();
    await expect(page.getByText(/grafex\.<nome-de-guerra>/)).toHaveCount(0);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
