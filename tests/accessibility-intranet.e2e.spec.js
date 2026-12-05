import { randomInt } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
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

test("main screens have no serious automated accessibility violations for either profile", async ({ page }, testInfo) => {
  test.setTimeout(120000);
  const directory = mkdtempSync(join(tmpdir(), "escala-axe-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  const adminPin = randomTestPin();
  const memberPin = randomTestPin();
  await accounts.initializeFirstAdmin("grafex.exemploadmin", adminPin);
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemplomembro", memberPin);
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true,
  });
  const store = new SqliteDataStore(path);
  store.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar")],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  const origin = `http://127.0.0.1:${45600 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  const check = async label => {
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const violations = result.violations.filter(item => ["serious", "critical"].includes(item.impact));
    expect(violations.map(item => item.id), label).toEqual([]);
  };
  const login = async (name, pin) => {
    await page.locator("#login-name").fill(name);
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of pin) await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.locator('nav [data-route="home"]')).toBeVisible();
    await page.locator('nav [data-route="home"]').click();
    await expect(page.getByRole("heading", { name: "Quem está de serviço hoje?" })).toBeVisible();
  };
  const navigate = async (selector, heading, label) => {
    await page.locator(selector).click();
    await expect(page.getByRole("heading", { name: heading, level: 1, exact: true })).toBeVisible();
    await check(label);
  };
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin);
    await expect(page.locator("#login-name")).toBeEnabled();
    await check("seleção de acesso");
    await login("ExemploAdmin", adminPin);
    await check("hoje administrador");
    for (const [route, heading] of [
      ["scales", "Escalas"], ["launch", "Lançar serviço"], ["history", "Meu histórico"],
      ["swaps", "Trocas de serviço"], ["counts", "Efetivo"], ["more", "Mais"],
    ]) await navigate(`nav [data-route="${route}"]`, heading, heading);
    for (const [route, heading] of [
      ["export", "Exportar escala"], ["data", "Dados e backup"], ["help", "Ajuda"], ["about", "Sobre"],
    ]) {
      await page.locator('nav [data-route="more"]').click();
      await navigate(`#main-content [data-route="${route}"]`, heading, heading);
    }
    await page.locator('[data-action="logout"]').click();
    await expect(page.locator("#login-name")).toBeEnabled();
    await login("ExemploMembro", memberPin);
    await check("hoje militar");
    for (const [route, heading] of [
      ["scales", "Escalas"], ["history", "Meu histórico"],
    ]) await navigate(`nav [data-route="${route}"]`, heading, `militar: ${heading}`);
    await page.locator('nav [data-route="home"]').click();
    await navigate('#main-content [data-route="help"]', "Ajuda", "ajuda do militar");
    await page.locator('[data-action="logout"]').click();
    await expect(page.locator("#login-name")).toBeEnabled();
    await page.locator("#login-name").fill("ExemploMembro");
    await page.getByRole("button", { name: "Continuar" }).click();
    await check("teclado de acesso");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
