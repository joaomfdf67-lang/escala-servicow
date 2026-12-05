import { once } from "node:events";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("first administrator can create an initial roster without a JSON file", async ({ page }, testInfo) => {
  const accounts = new Accounts(":memory:");
  const dataStore = new SqliteDataStore(":memory:");
  await accounts.initializeFirstAdmin("grafex.exemplosintetico", "6394");
  const origin = `http://127.0.0.1:${44500 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("exemplosintetico");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Inicializar a escala" })).toBeVisible();
    const form = page.locator("#initial-create-form");
    await form.getByLabel("Nome de guerra").fill("OutroExemplo");
    await form.getByRole("button", { name: "Criar efetivo inicial" }).click();
    await expect(form.locator("#initial-create-error")).toContainText("mesmo nome de guerra");
    expect(dataStore.load()).toBeNull();
    await form.getByLabel("Nome de guerra").fill("ExemploSintetico");
    await form.getByLabel("Posto").selectOption("Cb");
    await form.getByLabel("Entra na escala").uncheck();
    await form.getByRole("button", { name: "Criar efetivo inicial" }).click();
    await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
    expect(dataStore.load().data.militares[0]).toMatchObject({
      guerra: "ExemploSintetico", posto: "Cb", papel: "admin", na_escala: false,
    });
    await page.reload();
    await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  }
});
