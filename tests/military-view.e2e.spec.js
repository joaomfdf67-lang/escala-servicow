import { once } from "node:events";
import { expect, test } from "@playwright/test";
import { isoToday } from "../js/domain.js";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("military sees the monthly schedule and their complete history", async ({ page }, testInfo) => {
  const accounts = new Accounts(":memory:");
  const dataStore = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemploadmin");
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemplomembro", "7482");
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: true, na_escala: true,
  });
  const now = new Date();
  const oldWeekend = new Date(now.getFullYear(), now.getMonth() - 2, 10);
  oldWeekend.setDate(oldWeekend.getDate() + (6 - oldWeekend.getDay()));
  const oldDate = isoToday(oldWeekend);
  const nextHoliday = new Date(now.getFullYear(), now.getMonth() + 2, 10);
  nextHoliday.setDate(nextHoliday.getDate() + (8 - nextHoliday.getDay()) % 7);
  const nextDate = isoToday(nextHoliday);
  const service = (id, data, militaryId, tipo_dia = "normal") => ({
    id, data, tipo: "motorista", tipo_dia,
    itens: [{ militar_id: militaryId, funcao: "motorista" }],
  });
  dataStore.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar")],
    servicos: [service(1, oldDate, 2), service(2, isoToday(), 1), service(3, nextDate, 2, "feriado")],
    trocas: [], historico_efetivo: [],
  }, 0);
  const origin = `http://127.0.0.1:${44700 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploMembro");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "7482") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Quem está de serviço hoje?" })).toBeVisible();
    await expect(page.getByText("ExemploAdmin", { exact: true })).toBeVisible();
    await page.locator('nav [data-route="scales"]').click();
    await expect(page.getByRole("heading", { name: "Escalas deste mês" })).toBeVisible();
    await expect(page.locator(".schedule-entry")).toHaveCount(1);
    await expect(page.getByText("ExemploAdmin", { exact: true })).toBeVisible();
    await page.locator('nav [data-route="history"]').click();
    await expect(page.locator(".list-stack__item").filter({ hasText: "Total de serviços" }).locator("strong")).toHaveText("2");
    await expect(page.locator(".list-stack__item").filter({ hasText: "Serviços em fins de semana" }).locator("strong")).toHaveText("1");
    await expect(page.locator(".list-stack__item").filter({ hasText: "Serviços em feriados" }).locator("strong")).toHaveText("1");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  }
});
