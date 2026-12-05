import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("admin launches a service and restores a deleted historical service with SQLite", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-launch-ui-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  let store = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  const person = (id, guerra, motorista) => ({
    id, guerra, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista, na_escala: true, papel: id === 1 ? "admin" : "militar",
  });
  store.save({
    versao: 3,
    militares: [person(1, "ExemploAdmin", false), person(2, "ExemploA", true), person(3, "ExemploB", false)],
    servicos: [{ id: 1, tipo: "motorista", tipo_dia: "normal", data: "2026-12-01", itens: [{ funcao: "motorista", militar_id: 3 }] }],
    trocas: [], historico_efetivo: [],
  }, 0);
  store.close();
  store = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${45000 + testInfo.workerIndex}`;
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
    expect(store.load().data.servicos).toHaveLength(2);
    await page.locator('nav [data-route="scales"]').click();
    await page.locator('[aria-controls="service-actions-1"]').click();
    await page.locator("#service-actions-1").getByRole("button", { name: "Excluir serviço" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir serviço" }).click();
    await expect.poll(() => store.load().data.servicos.length).toBe(1);
    await page.getByRole("button", { name: "Desfazer", exact: true }).click();
    await expect.poll(() => store.load().data.servicos.length).toBe(2);
    expect(store.load().data.servicos.find(service => service.id === 1).itens[0].militar_id).toBe(3);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
