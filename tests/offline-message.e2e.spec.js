import { expect, test } from "@playwright/test";

test("login explains a lost connection without claiming local access was disabled", async ({ page }) => {
  await page.route("**/api/session", route => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: "unauthorized" }),
  }));
  await page.route("**/api/login-candidates", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ candidates: [{ username: "grafex.exemplo", name: "Exemplo" }] }),
  }));
  await page.route("**/api/login", route => route.abort());
  await page.goto("/");
  await page.locator("#login-name").fill("Exemplo");
  await page.getByRole("button", { name: "Continuar" }).click();
  for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
  await expect(page.getByText("Sem conexão com o servidor. Verifique a rede e tente novamente.")).toBeVisible();
  await expect(page.getByText(/login local foi desativado/)).toHaveCount(0);
});

test("login offers a clear retry when the roster cannot be loaded", async ({ page }) => {
  await page.route("**/api/session", route => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: "unauthorized" }),
  }));
  await page.route("**/api/login-candidates", route => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Verifique a conexão com o servidor");
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
});
