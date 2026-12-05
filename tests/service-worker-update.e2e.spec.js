import { expect, test } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test("updated worker replaces the previous cached application assets", async ({ page }) => {
  await page.route("**/api/**", route => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ error: "unauthorized" }),
  }));
  await page.goto("/status.html");
  await page.evaluate(async () => {
    const old = await caches.open("escala-pwa-v42");
    await old.put("/js/repository.js", new Response("outdated application"));
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const result = await page.evaluate(async () => ({
    body: await (await fetch("/js/repository.js")).text(),
    oldCacheExists: await caches.has("escala-pwa-v42"),
  }));
  expect(result.oldCacheExists).toBe(false);
  expect(result.body).toContain('saveRepository(normalized, revision, "import")');
  expect(result.body).not.toContain("outdated application");
});
