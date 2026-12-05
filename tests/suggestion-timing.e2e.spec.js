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

test("suggested assignments are available immediately even when transitions are delayed", async ({ page }, testInfo) => {
  const directory = mkdtempSync(join(tmpdir(), "escala-suggest-timing-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  let pin;
  do { pin = String(randomInt(10000)).padStart(4, "0"); } while (!validPin(pin));
  await accounts.initializeFirstAdmin("grafex.exemploadmin", pin);
  const store = new SqliteDataStore(path);
  const person = (id, guerra, papel, motorista) => ({
    id, guerra, papel, motorista, posto: "Sd", vinculo: "EP",
    estado: "ativo", situacao: "apto", na_escala: true,
  });
  store.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin", false), person(2, "ExemploMotorista", "militar", true)],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  const origin = `http://127.0.0.1:${45400 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of pin) await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('nav [data-route="launch"]').click();
    await page.locator("#launch-type").selectOption("motorista");
    await page.locator("#launch-date").fill("2027-01-30");
    await page.locator("#launch-date").press("Tab");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const assigned = await page.evaluate(() => {
      document.startViewTransition = () => ({
        ready: Promise.resolve(), finished: new Promise(() => {}), skipTransition() {},
      });
      [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Sugerir escala").click();
      return document.querySelector('[data-function="motorista"]').value;
    });
    expect(assigned).toBe("2");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
