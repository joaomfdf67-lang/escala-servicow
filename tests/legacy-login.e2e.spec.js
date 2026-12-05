import { once } from "node:events";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("login accepts an authorized legacy username but rejects an unknown one", async ({ page }, testInfo) => {
  const accounts = new Accounts(":memory:");
  const dataStore = new SqliteDataStore(":memory:");
  await accounts.initializeFirstAdmin("grafex.exemplosintetico", "6394");
  const origin = `http://127.0.0.1:${44900 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await expect(page.locator("#login-candidates option")).toHaveCount(1);
    await page.locator("#login-name").fill("grafex.desconhecido");
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByText(/Login não autorizado/)).toBeVisible();
    await page.locator("#login-name").fill("GRAFEX.ExemploSintetico");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Inicializar a escala" })).toBeVisible();
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  }
});
