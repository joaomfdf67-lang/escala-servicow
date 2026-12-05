import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const app = readFileSync(new URL("../apps-script/app.html", import.meta.url), "utf8")
  .replace(/^<script>\s*/, "").replace(/\s*<\/script>\s*$/, "");
const css = readFileSync(new URL("../apps-script/estilo.html", import.meta.url), "utf8")
  .replace(/^.*\n<style>\n/, "").replace(/\n<\/style>\s*$/, "");

test("Google interface signs in, shows personal views and logs out using simulated calls", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.setContent('<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="app"></div></body></html>');
  await page.addStyleTag({ content: css });
  await page.evaluate(() => {
    const calls = {
      candidatos: () => [{ id: 2, posto: "Sd", nome: "Exemplo" }],
      entrar: () => {
        if (window.failLogin) throw new Error("Acesso não autorizado.");
        return { token: "synthetic-session", id: 2, perfil: "militar" };
      },
      consultarEscala: (_, month) => ({
        usuario: { id: 2, perfil: "militar" },
        militares: [{ id: 2, posto: "Sd", guerra: "Exemplo" }],
        servicos: [{ id: 1, data: `${month}-10`, tipo: "motorista", tipo_dia: "normal", itens: [{ funcao: "motorista", militar_id: 2 }] }],
      }),
      sair: () => null,
    };
    window.google = { script: { run: new Proxy({}, {
      get(_, name) {
        if (name === "withSuccessHandler") return success => ({
          withFailureHandler: failure => new Proxy({}, {
            get: (_, method) => (...args) => {
              try { success(calls[method](...args)); } catch (error) { failure(error); }
            },
          }),
        });
      },
    }) } };
  });
  await page.addScriptTag({ content: app });
  await expect(page.getByRole("heading", { name: "Acesse sua escala" })).toBeVisible();
  await expect(page.locator("#pessoa option")).toHaveCount(2);
  await page.locator("#busca").fill("Exem");
  await page.locator("#pessoa").selectOption("2");
  for (let index = 0; index < 4; index++) await page.getByRole("button", { name: "Digitar 5" }).click();
  await expect(page.getByRole("button", { name: "Digitar 5" })).toBeFocused();
  await page.evaluate(() => { window.failLogin = true; });
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Nome ou código incorreto.");
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeDisabled();
  await page.evaluate(() => { window.failLogin = false; });
  for (let index = 0; index < 4; index++) await page.getByRole("button", { name: "Digitar 5" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hoje", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Escala", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Escala do mês" })).toBeVisible();
  await expect(page.getByText("Sd Exemplo")).toBeVisible();
  await page.locator("#mes").fill("2025-03");
  await page.locator("#mes").press("Tab");
  await expect(page.getByRole("heading", { name: /2025-03-10/ })).toBeVisible();
  await page.getByRole("button", { name: "Hoje", exact: true }).click();
  await page.getByRole("button", { name: "Escala", exact: true }).click();
  await expect(page.locator("#mes")).not.toHaveValue("2025-03");
  await page.getByRole("button", { name: "Meu histórico" }).click();
  await expect(page.getByText("Total: 1")).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { name: "Acesse sua escala" })).toBeVisible();
});
