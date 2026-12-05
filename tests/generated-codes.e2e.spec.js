import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("admin generates one-time batch codes and can print cards", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-codes-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  const dataStore = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true, desligado_em: "", motivo_desligamento: "",
    codigo_salt: "", codigo_hash: "", reconhecimento_salt: "", reconhecimento_hash: "",
  });
  dataStore.save({ versao: 3, militares: [
    person(1, "ExemploAdmin", "admin"), person(2, "ExemploA", "militar"), person(3, "ExemploB", "militar"),
  ], servicos: [], trocas: [], historico_efetivo: [] }, 0);
  const origin = `http://127.0.0.1:${44500 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.addInitScript(() => {
      window.print = () => {
        window.__cardsWereReady = document.body.classList.contains("printing-codes");
        window.dispatchEvent(new Event("afterprint"));
      };
    });
    await page.goto(origin);
    await page.locator("#login-name").fill("exemploadmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('[data-route="counts"]').click();
    await page.locator('[data-action="generate-personnel-codes"]').click();
    await page.getByRole("button", { name: "Gerar códigos", exact: true }).last().click();
    await expect(page.locator(".generated-codes .personnel-code")).toHaveCount(2);
    const codesValid = await page.locator(".generated-codes .personnel-code").evaluateAll(nodes =>
      nodes.every(node => /^\d{4}$/.test(node.textContent)));
    expect(codesValid).toBe(true);
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.body.classList.add("printing-codes"));
    const cards = await page.locator(".code-list__item").evaluateAll(nodes => nodes.map(node => {
      const rect = node.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    }));
    expect(cards[0].width).toBeGreaterThan(0);
    expect(cards[0].height).toBeGreaterThan(0);
    expect(cards[1].x).toBeGreaterThan(cards[0].x);
    expect(Math.abs(cards[1].y - cards[0].y)).toBeLessThan(1);
    await page.evaluate(() => document.body.classList.remove("printing-codes"));
    await page.emulateMedia({ media: null });
    await page.getByRole("button", { name: "Imprimir cartões A4" }).click();
    expect(await page.evaluate(() => window.__cardsWereReady)).toBe(true);
    await page.getByRole("button", { name: "Fechar códigos" }).click();
    await expect(page.locator(".generated-codes")).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".generated-codes")).toHaveCount(0);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
