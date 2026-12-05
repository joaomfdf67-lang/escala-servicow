import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test("cached interface explains when the server is unreachable offline", async ({ page, context }) => {
  await page.goto("/status.html");
  await page.evaluate(async () => {
    const old = await caches.open("escala-pwa-v43");
    await old.put("/js/strings.js", new Response("outdated application"));
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  expect(await page.evaluate(() => caches.has("escala-pwa-v43"))).toBe(false);
  await context.setOffline(true);
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Verifique a conexão com o servidor");
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
});
