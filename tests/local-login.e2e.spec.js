import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { get } from "node:http";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

test("local login uses the real API and imports a reviewed roster", async ({ page }, testInfo) => {
  const accounts = new Accounts(":memory:", randomBytes(32));
  const dataStore = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemplosintetico");
  await accounts.adminSetPin("grafex.exemplosintetico", "6394");
  const origin = `http://127.0.0.1:${44500 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    expect((await fetch(`${origin}/api/session`)).status).toBe(401);
    for (const path of ["/.env.local", "/docs/dados.json", "/server/accounts.js", "/.local-data/pepper"]) {
      expect((await fetch(`${origin}${path}`)).status).toBe(404);
    }
    const invalidHostStatus = await new Promise((resolve, reject) => {
      get(origin, { headers: { host: "invalid.example" } }, response => {
        response.resume();
        resolve(response.statusCode);
      }).on("error", reject);
    });

    expect(invalidHostStatus).toBe(400);

    const response = await page.goto(origin);
    expect(response.status()).toBe(200);
    await expect(page.locator("#login-name")).toBeVisible();
    await expect(page.locator("#login-candidates option")).toHaveCount(1);
    await page.locator("#login-name").fill("exemplosintetico");
    await page.getByRole("button", { name: "Continuar" }).click();
    const enterPin = async () => {
      for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    };
    await enterPin();
    await expect(page.getByRole("heading", { name: "Inicializar a escala" })).toBeVisible();
    const cookies = await page.context().cookies(origin);
    expect(cookies.some(cookie => cookie.name === "escala_local_session" && cookie.httpOnly)).toBe(true);

    const fixture = JSON.parse(await readFile(new URL("../passagem/exemplos/efetivo-ficticio.json", import.meta.url), "utf8"));
    fixture.militares[0].guerra = "ExemploSintetico";
    fixture.militares[0].papel = "admin";
    await page.locator("#initial-data-file").setInputFiles({
      name: "efetivo.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await page.getByRole("button", { name: "Importar dados iniciais" }).click();
    await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
    await page.locator('[data-action="logout"]').click();
    await expect(page.locator("#login-candidates option")).toHaveCount(fixture.militares.filter(person => person.estado === "ativo").length);
    await page.locator("#login-name").fill("ExemploSintetico");
    await page.getByRole("button", { name: "Continuar" }).click();
    await enterPin();
    await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();

    const member = fixture.militares[1];
    await page.locator(`[data-action="set-personnel-pin"][data-id="${member.id}"]`).click();
    await page.getByLabel("Nova senha ou PIN").fill("7482");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Confirme a nova senha").fill("7482");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.getByText("Senha definida. Entregue-a ao usuário em particular.")).toBeVisible();
    await page.locator('[data-action="logout"]').click();
    await page.locator("#login-name").fill(member.guerra);
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "7482") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Quem está de serviço hoje?" })).toBeVisible();
    await page.getByRole("button", { name: "Alterar senha" }).click();
    await page.getByLabel("Senha ou PIN atual").fill("7482");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Nova senha ou PIN").fill("8536");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await page.getByLabel("Confirme a nova senha").fill("8536");
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();
    await expect(page.getByText("Senha alterada. Entre novamente com a nova senha.")).toBeVisible();
    await page.locator("#login-name").fill(member.guerra);
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "8536") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Quem está de serviço hoje?" })).toBeVisible();
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  }
});

test("recognition works through the local API without SubtleCrypto", async ({ page }, testInfo) => {
  const accounts = new Accounts(":memory:");
  const dataStore = new SqliteDataStore(":memory:");
  accounts.bootstrap("grafex.exemplosintetico");
  await accounts.adminSetPin("grafex.exemplosintetico", "6394");
  const origin = `http://127.0.0.1:${44500 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.addInitScript(() => Object.defineProperty(globalThis.crypto, "subtle", { value: undefined }));
    await page.goto(origin);
    await page.locator("#login-name").fill("exemplosintetico");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await expect(page.getByRole("heading", { name: "Inicializar a escala" })).toBeVisible();
    const result = await page.evaluate(async () => {
      const { createRecognitionSalt, hashRecognitionName } = await import("/js/personnel.js");
      const salt = createRecognitionSalt();
      const first = await hashRecognitionName("Exemplo Completo", salt);
      const second = await hashRecognitionName("EXEMPLO COMPLETO", salt);
      return { salt, first, second };
    });

    expect(result.salt).toMatch(/^[a-f0-9]{32}$/);
    expect(result.first).toMatch(/^[a-f0-9]{64}$/);
    expect(result.first).toBe(result.second);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    dataStore.close();
  }
});
