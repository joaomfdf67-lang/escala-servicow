import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("password lifecycle and responsive personnel layout work with the local server", async ({ page }, testInfo) => {
  const directory = mkdtempSync(join(tmpdir(), "escala-password-"));
  const path = join(directory, "test.sqlite");
  const accounts = new Accounts(path);
  const store = new SqliteDataStore(path);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  accounts.createAccount("grafex.exemplomembro", "militar");
  await accounts.adminSetPin("grafex.exemplomembro", "7482");
  const person = (id, guerra, papel) => ({
    id, guerra, papel, posto: "3º Sgt", vinculo: "EP", estado: "ativo", situacao: "apto",
    motorista: false, na_escala: true,
  });

  store.save({
    versao: 3, militares: [person(1, "ExemploAdmin", "admin"), person(2, "ExemploMembro", "militar")],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  const origin = `http://127.0.0.1:${45800 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  const login = async (name, password) => {
    await expect(page.locator("#login-name")).toBeEnabled();
    await page.locator("#login-name").fill(name);
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByLabel("Senha", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar com senha" }).click();
    await expect(page.locator('[data-action="logout"]')).toBeVisible();
  };
  const setPassword = async password => {
    await page.getByLabel("Nova senha ou PIN").fill(password);
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Confirme a nova senha").fill(password);
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  };
  try {
    await page.goto(origin);
    const titleOffsets = await page.locator(".pin-panel").evaluate(panel => {
      const box = panel.getBoundingClientRect();
      const title = panel.querySelector("h1").getBoundingClientRect();
      return Math.abs((box.left + box.right) / 2 - (title.left + title.right) / 2);
    });
    expect(titleOffsets).toBeLessThan(1);
    await login("ExemploAdmin", "6394");
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(page.locator(".personnel-table")).toBeVisible();
      const positions = await page.evaluate(() => {
        const theme = document.querySelector(".theme-toggle").getBoundingClientRect();
        const row = document.querySelector('.personnel-table tbody tr');
        const name = row.cells[0].getBoundingClientRect();
        const profile = row.cells[1].getBoundingClientRect();
        return { themeLeft: theme.left, themeRight: theme.right, nameRight: name.right, nameBottom: name.bottom,
          profileLeft: profile.left, profileTop: profile.top, width: innerWidth };
      });
      expect(positions.themeLeft).toBeGreaterThanOrEqual(0);
      expect(positions.themeRight).toBeLessThanOrEqual(positions.width);
      expect(positions.nameRight <= positions.profileLeft + 0.5 || positions.nameBottom <= positions.profileTop + 0.5, JSON.stringify(positions)).toBe(true);
    }
    for (const route of ["home", "history", "counts"]) {
      await page.locator(`nav [data-route="${route}"]`).click();
      await expect(page.locator("nav .primary-nav__indicator")).toHaveCount(1);
      expect(await page.locator("nav .primary-nav__indicator").evaluate(node => getComputedStyle(node).viewTransitionName)).toBe("none");
    }
    await page.locator('[data-action="set-personnel-pin"][data-id="2"]').click();
    await setPassword("SenhaFicticia1!");
    await expect(page.getByText("Senha definida. Entregue-a ao usuário em particular.")).toBeVisible();
    await page.locator('[data-action="logout"]').click();
    await login("ExemploMembro", "SenhaFicticia1!");
    await page.getByRole("button", { name: "Alterar senha" }).click();
    await page.getByLabel("Senha ou PIN atual").fill("SenhaFicticia1!");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await setPassword("OutraSenha2!");
    await expect(page.getByText("Senha alterada. Entre novamente com a nova senha.")).toBeVisible();
    await login("ExemploMembro", "OutraSenha2!");
    await page.locator('[data-action="logout"]').click();
    await login("ExemploAdmin", "6394");
    await page.locator('[data-action="set-personnel-pin"][data-id="2"]').click();
    await setPassword("Recuperada3!");
    await expect(page.getByText("Senha definida. Entregue-a ao usuário em particular.")).toBeVisible();
    await page.locator('[data-action="logout"]').click();
    await login("ExemploMembro", "Recuperada3!");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("legacy static layout stays readable and retains its security warning", async ({ page }) => {
  const fixture = JSON.parse(readFileSync(new URL("../passagem/exemplos/efetivo-ficticio.json", import.meta.url), "utf8"));
  fixture.militares[0].guerra = "ExemploAdmin";
  fixture.militares[0].papel = "admin";
  await page.route("**/docs/dados.json", route => route.fulfill({ json: fixture }));
  await page.goto("/docs/index.html");
  const titleOffset = await page.locator(".pin-panel").evaluate(panel => {
    const box = panel.getBoundingClientRect();
    const title = panel.querySelector("h1").getBoundingClientRect();
    return Math.abs((box.left + box.right) / 2 - (title.left + title.right) / 2);
  });
  expect(titleOffset).toBeLessThan(1);
  await expect(page.getByText(/o site é estático/)).toBeVisible();
  await page.locator("#login-name").fill("grafex.exemploadmin");
  await page.getByRole("button", { name: "Continuar" }).click();
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    if (attempt === 0) await expect(page.getByText("Digite novamente o PIN escolhido.")).toBeVisible();
  }
  await expect(page.locator(".personnel-table")).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await page.evaluate(() => {
      const theme = document.querySelector(".theme-toggle").getBoundingClientRect();
      const row = document.querySelector(".personnel-table tbody tr");
      const name = row.cells[0].getBoundingClientRect();
      const profile = row.cells[1].getBoundingClientRect();
      return { themeLeft: theme.left, themeRight: theme.right, nameRight: name.right, nameBottom: name.bottom,
        profileLeft: profile.left, profileTop: profile.top, width: innerWidth };
    });
    expect(bounds.themeLeft).toBeGreaterThanOrEqual(0);
    expect(bounds.themeRight).toBeLessThanOrEqual(bounds.width);
    expect(bounds.nameRight <= bounds.profileLeft + 0.5 || bounds.nameBottom <= bounds.profileTop + 0.5, JSON.stringify(bounds)).toBe(true);
  }
});
