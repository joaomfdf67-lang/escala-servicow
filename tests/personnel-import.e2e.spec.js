import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("review preserves the imported affiliation and leaves duplicate names unselected", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-review-ui-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  let store = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  store.save({
    versao: 3,
    militares: [{
      id: 1, guerra: "ExemploAdmin", posto: "Sd", vinculo: "EP", estado: "ativo",
      situacao: "apto", motorista: false, na_escala: true, papel: "admin",
    }],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  store.close();
  store = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${45100 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("button", { name: "Usar IA" })).toHaveCount(0);
    const record = (guerra, vinculo) => ({
      posto: "Sd", vinculo, nome_completo: `Nome ${guerra}`, nome_de_guerra: guerra, confianca: "alta",
    });
    await page.locator("#personnel-file").setInputFiles({
      name: "efetivo.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify([
      record("ExemploUnico", "EV"), record("ExemploRepetido", "EP"), record("EXEMPLOREPETIDO", "EP"),
      ])),
    });
    await expect(page.getByRole("heading", { name: "Revisar atualização do efetivo" })).toBeVisible();
    await expect(page.locator('[data-review-category="revisar"][data-review-check]')).not.toBeChecked();
    await page.locator('[data-action="select-all-review"]').click();
    await expect(page.locator('[data-review-category="revisar"][data-review-check]')).not.toBeChecked();
    await page.getByRole("tab", { name: /Novos/ }).click();
    await expect(page.locator('[data-review-category="revisar"][data-review-check]')).toHaveCount(0);
    const newCards = page.locator('.review-card:has([data-review-category="novos"][data-review-check])');
    await expect(newCards).toHaveCount(2);
    await expect(newCards.filter({ hasText: "Nome ExemploUnico" }).locator("[data-review-check]")).toBeChecked();
    await expect(newCards.filter({ hasText: "Nome ExemploRepetido" }).locator("[data-review-check]")).not.toBeChecked();
    await page.locator('[data-action="select-all-review"]').click();
    await expect(newCards.filter({ hasText: "Nome ExemploRepetido" }).locator("[data-review-check]")).not.toBeChecked();
    await page.getByRole("tab", { name: /Ausentes/ }).click();
    await expect(page.locator('[data-review-category="ausentes"][data-review-check]')).toBeDisabled();
    await page.getByLabel("Esta lista é o efetivo completo").check();
    await expect(page.locator('[data-review-category="ausentes"][data-review-check]')).toBeEnabled();
    await page.getByLabel("Esta lista é o efetivo completo").uncheck();
    await page.locator('[data-action="apply-personnel-review"]').click();
    await expect(page.getByText(/Efetivo atualizado:/)).toBeVisible();
    const data = store.load().data;
    expect(data.militares.find(person => person.guerra === "ExemploUnico").vinculo).toBe("EV");
    expect(data.militares.some(person => person.guerra.toUpperCase() === "EXEMPLOREPETIDO")).toBe(false);
    expect(JSON.stringify(data)).not.toContain("Nome ExemploUnico");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
