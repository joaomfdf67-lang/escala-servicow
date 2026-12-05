import { randomInt } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { validPin } from "../server/security.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

function randomTestPin() {
  let pin;
  do { pin = String(randomInt(10000)).padStart(4, "0"); } while (!validPin(pin));
  return pin;
}

test("code history remains visible and later changes use the updated revision", async ({ page }, testInfo) => {
  const directory = mkdtempSync(join(tmpdir(), "escala-pin-history-ui-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  const adminPin = randomTestPin();
  await accounts.initializeFirstAdmin("grafex.exemploadmin", adminPin);
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true,
  });
  const initial = new SqliteDataStore(path);
  initial.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar")],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  initial.close();
  const dataStore = new SqliteDataStore(path, { syncAccounts: true });
  const origin = `http://127.0.0.1:${45300 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of adminPin) await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('[data-route="counts"]').click();
    await page.locator('[data-action="generate-personnel-code"][data-id="2"]').click();
    await page.getByRole("dialog").getByRole("button", { name: "Gerar códigos" }).click();
    await expect(page.locator(".generated-codes .personnel-code")).toHaveCount(1);
    await expect(page.locator(".personnel-history").getByText(/Código definido ou renovado/)).toHaveCount(1);
    await page.getByRole("button", { name: "Fechar códigos" }).click();
    const [saved] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith("/api/data") && response.request().method() === "POST"),
      page.locator('[data-action="change-situation"][data-id="2"]').selectOption("ferias"),
    ]);
    expect(saved.status()).toBe(200);
    const manualPin = randomTestPin();
    await page.locator('[data-action="set-personnel-pin"][data-id="2"]').click();
    await page.getByLabel("Nova senha ou PIN").fill(manualPin);
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Confirme a nova senha").fill(manualPin);
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.locator(".personnel-history").getByText(/Código definido ou renovado/)).toHaveCount(2);
    await page.reload();
    await expect(page.locator(".personnel-history").getByText(/Código definido ou renovado/)).toHaveCount(2);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
