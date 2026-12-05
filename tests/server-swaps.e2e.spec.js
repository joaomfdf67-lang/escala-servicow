import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("admin registers and reverses a swap against the SQLite API", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-swap-ui-"));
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
    militares: [person(1, "ExemploAdmin", false), person(2, "ExemploA", true), person(3, "ExemploB", true)],
    servicos: [{ id: 1, tipo: "motorista", tipo_dia: "normal", data: "2026-12-10", itens: [{ funcao: "motorista", militar_id: 2 }] }],
    trocas: [], historico_efetivo: [],
  }, 0);
  store.close();
  store = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${44900 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('nav [data-route="more"]').click();
    await page.locator('#main-content [data-route="swaps"]').click();
    await page.locator("#swap-service").selectOption("1");
    await page.locator("#swap-leaving").selectOption("0");
    await page.locator("#swap-entering").selectOption("3");
    await page.getByRole("button", { name: "Registrar troca" }).click();
    await expect(page.getByText("Troca registrada e contagens atualizadas.")).toBeVisible();
    expect(store.load().data.servicos[0].itens[0].militar_id).toBe(3);
    await page.getByRole("button", { name: "Desfazer última troca" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Desfazer última troca" }).click();
    await expect(page.getByText("Troca desfeita e registrada no histórico.")).toBeVisible();
    expect(store.load().data.servicos[0].itens[0].militar_id).toBe(2);
    expect(store.load().data.trocas).toHaveLength(2);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
