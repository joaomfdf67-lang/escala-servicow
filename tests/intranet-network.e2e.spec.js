import { randomInt } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { validPin } from "../server/security.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("intranet screens and local PDF review require no external requests", async ({ page }, testInfo) => {
  const directory = mkdtempSync(join(tmpdir(), "escala-network-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  let pin;
  do { pin = String(randomInt(10000)).padStart(4, "0"); } while (!validPin(pin));
  await accounts.initializeFirstAdmin("grafex.exemploadmin", pin);
  const store = new SqliteDataStore(path);
  store.save({
    versao: 3, militares: [{
      id: 1, guerra: "ExemploAdmin", posto: "Sd", vinculo: "EP", papel: "admin",
      estado: "ativo", situacao: "apto", motorista: false, na_escala: true,
    }],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  const origin = `http://127.0.0.1:${45500 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  const externalRequests = [];
  await page.route("**/*", route => {
    if (new URL(route.request().url()).origin !== origin) {
      externalRequests.push(true);
      return route.abort();
    }
    return route.continue();
  });
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of pin) await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    for (const [route, heading] of [
      ["scales", "Escalas"], ["launch", "Lançar serviço"], ["history", "Meu histórico"],
      ["swaps", "Trocas de serviço"], ["more", "Mais"], ["counts", "Efetivo"],
    ]) {
      await page.locator(`nav [data-route="${route}"]`).click();
      await expect(page.getByRole("heading", { name: heading, level: 1, exact: true })).toBeVisible();
    }
    const pdf = fileURLToPath(new URL("./efetivo-sintetico.pdf", import.meta.url));
    await page.locator("#personnel-pdf").setInputFiles(pdf);
    await expect(page.getByRole("heading", { name: "Revisar atualização do efetivo" })).toBeVisible();
    expect(externalRequests).toHaveLength(0);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
