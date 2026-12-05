import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("admin can deactivate, change the inactive profile and reactivate a member", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-status-ui-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  let dataStore = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemplomembro", "7482");
  accounts.deactivate("grafex.exemplomembro", "grafex.exemploadmin");
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "Sd", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true,
  });
  dataStore.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar")],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  dataStore.close();
  dataStore = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${44800 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator('nav [data-route="more"]').click();
    await page.locator('[data-route="data"]').click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Baixar backup completo do banco" }).click(),
    ]);
    expect(readFileSync(await download.path()).subarray(0, 16).toString()).toBe("SQLite format 3\u0000");
    await page.locator('[data-route="counts"]').click();
    await page.locator('[data-action="set-personnel-pin"][data-id="2"]').click();
    await page.getByLabel("Nova senha ou PIN").fill("8536");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Confirme a nova senha").fill("8536");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.getByText("Senha definida. Entregue-a ao usuário em particular.")).toBeVisible();
    await page.locator('[data-action="deactivate-personnel"][data-id="2"]').click();
    await page.getByRole("dialog").getByRole("button", { name: "Desligar", exact: true }).click();
    await expect(page.locator('[data-action="reactivate-personnel"][data-id="2"]')).toBeVisible();
    expect(accounts.db.prepare("SELECT active FROM accounts WHERE username = ?").get("grafex.exemplomembro").active).toBe(0);
    const [profileSave] = await Promise.all([
      page.waitForResponse(response => response.url().endsWith("/api/data") && response.request().method() === "POST"),
      page.locator('[data-action="change-profile"][data-id="2"]').selectOption("admin"),
    ]);
    expect(profileSave.status()).toBe(200);
    await expect(page.getByText("Os dados foram salvos, mas o papel da conta não foi sincronizado. Tente alterar o perfil novamente.")).toHaveCount(0);
    await page.locator('[data-action="reactivate-personnel"][data-id="2"]').click();
    await expect(page.locator('[data-action="deactivate-personnel"][data-id="2"]')).toBeVisible();
    expect(accounts.db.prepare("SELECT role FROM accounts WHERE username = ?").get("grafex.exemplomembro").role).toBe("admin");
    await page.locator('[data-action="logout"]').click();
    await page.locator("#login-name").fill("ExemploMembro");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "8536") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
