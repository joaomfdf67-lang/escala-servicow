import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { Accounts } from "../server/accounts.js";
import { createLocalApp } from "../server/local-app.js";
import { SqliteDataStore } from "../server/sqlite-data-store.js";

function syntheticTablePdf() {
  const rows = [
    [20, 800, "POSTO"], [130, 800, "VINCULO"], [250, 800, "NOME DE GUERRA"],
    [20, 780, "3 SGT"], [130, 780, "EP"], [250, 780, "ExemploSargento"],
    [20, 760, "CB"], [130, 760, "EP"], [250, 760, "ExemploCabo"],
    [20, 740, "SD"], [130, 740, "EV"], [250, 740, "ExemploSoldado"],
    [20, 720, "SD"], [250, 720, "ExemploRevisar"],
  ];
  const stream = rows.map(([x, y, value]) => `BT /F1 10 Tf ${x} ${y} Td (${value}) Tj ET`).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}

test("admin reviews a local JSON roster before applying it", async ({ page }, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), "escala-file-ui-"));
  const database = join(dir, "escala.sqlite");
  const accounts = new Accounts(database);
  let store = new SqliteDataStore(database);
  await accounts.initializeFirstAdmin("grafex.exemploadmin", "6394");
  store.save({
    versao: 3,
    militares: [{
      id: 1, guerra: "ExemploAdmin", posto: "Sd", vinculo: "EP", estado: "ativo",
      situacao: "apto", motorista: false, na_escala: true, papel: "admin",
    }],
    servicos: [], trocas: [], historico_efetivo: [],
  }, 0);
  store.close();
  store = new SqliteDataStore(database, { syncAccounts: true });
  const origin = `http://127.0.0.1:${45200 + testInfo.workerIndex}`;
  const server = createLocalApp({ accounts, dataStore: store, origin });
  server.listen(Number(new URL(origin).port), "127.0.0.1");
  await once(server, "listening");
  try {
    await page.goto(origin);
    await page.locator("#login-name").fill("ExemploAdmin");
    await page.getByRole("button", { name: "Continuar" }).click();
    for (const digit of "6394") await page.getByRole("button", { name: `Digitar ${digit}` }).click();
    await page.locator("#personnel-file").setInputFiles({
      name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{"),
    });
    await expect(page.getByText(/Não foi possível ler o efetivo/)).toBeVisible();
    expect(store.load().data.militares).toHaveLength(1);
    const records = [
      { posto: "Sd", vinculo: "EV", guerra: "ExemploUnico", papel: "admin", motorista: true },
      { posto: "Sd", vinculo: "EP", guerra: "ExemploRepetido" },
      { posto: "Cb", vinculo: "EP", guerra: "EXEMPLOREPETIDO" },
    ];
    await page.locator("#personnel-file").setInputFiles({
      name: "efetivo.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ militares: records })),
    });
    await expect(page.getByRole("heading", { name: "Revisar atualização do efetivo" })).toBeVisible();
    expect(store.load().data.militares).toHaveLength(1);
    await expect(page.locator('[data-review-category="revisar"][data-review-check]')).not.toBeChecked();
    await page.getByRole("tab", { name: /Novos/ }).click();
    const newCards = page.locator('.review-card:has([data-review-category="novos"][data-review-check])');
    await expect(newCards).toHaveCount(2);
    const duplicateCard = newCards.filter({ has: page.locator('[data-review-field="guerra"][value="ExemploRepetido"]') });
    await expect(duplicateCard.locator("[data-review-check]")).not.toBeChecked();
    await page.locator('[data-action="apply-personnel-review"]').click();
    await expect(page.getByText(/Efetivo atualizado:/)).toBeVisible();
    const imported = store.load().data.militares.find(person => person.guerra === "ExemploUnico");
    expect(imported).toMatchObject({ vinculo: "EV", papel: "militar", motorista: false });
    expect(store.load().data.militares).toHaveLength(2);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.locator("#personnel-pdf").setInputFiles({
      name: "tabela-ficticia.pdf", mimeType: "application/pdf", buffer: syntheticTablePdf(),
    });
    await expect(page.getByRole("heading", { name: "Revisar atualização do efetivo" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const reviewCard = page.locator('.review-card:has([data-review-category="revisar"][data-review-check])');
    await expect(reviewCard).toHaveCount(1);
    await expect(reviewCard.getByText(/Vínculo ausente ou divergente/)).toBeVisible();
    await expect(reviewCard.locator('[data-review-field="vinculo"]')).toHaveValue("");
    await reviewCard.locator('[data-review-field="guerra"]').fill("ExemploRevisado");
    await reviewCard.locator('[data-review-field="guerra"]').blur();
    await expect(reviewCard.locator("[data-review-check]")).not.toBeChecked();
    await reviewCard.locator('[data-review-field="vinculo"]').selectOption("EV");
    await expect(reviewCard.locator("[data-review-check]")).toBeChecked();
    await page.getByRole("tab", { name: /Novos/ }).click();
    const cards = page.locator('.review-card:has([data-review-category="novos"][data-review-check])');
    await expect(cards).toHaveCount(3);
    await expect(cards.filter({ has: page.locator('[data-review-field="guerra"][value="ExemploSargento"]') }).locator('[data-review-field="posto"]')).toHaveValue("3º Sgt");
    await expect(cards.filter({ has: page.locator('[data-review-field="guerra"][value="ExemploCabo"]') }).locator('[data-review-field="posto"]')).toHaveValue("Cb");
    await expect(cards.filter({ has: page.locator('[data-review-field="guerra"][value="ExemploSoldado"]') }).locator('[data-review-field="vinculo"]')).toHaveValue("EV");
    await page.locator('[data-action="apply-personnel-review"]').click();
    await expect(page.getByText(/Efetivo atualizado:/)).toBeVisible();
    expect(store.load().data.militares.find(person => person.guerra === "ExemploRevisado").vinculo).toBe("EV");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    accounts.close();
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
