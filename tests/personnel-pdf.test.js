import test from "node:test";
import assert from "node:assert/strict";
import {
  groupPdfTextItems,
  parsePersonnelPdfText,
  validatePdfTextContent,
} from "../js/personnel-pdf.js";

const styles = {
  regular: { fontFamily: "Liberation Sans" },
  boldStyle: { fontFamily: "Liberation Sans Bold" },
  heavyStyle: { fontFamily: "PessoaFicticia Heavy" },
  blackStyle: { fontWeight: 900 },
};

function item(str, x, y, fontName = "regular", width = str.length * 7) {
  return { str, transform: [1, 0, 0, 10, x, y], width, fontName };
}

function textContent(items) {
  return { items, styles };
}

test("validates the PDF.js text content shape with actionable errors", () => {
  assert.equal(validatePdfTextContent(textContent([])), true);
  assert.throws(() => validatePdfTextContent({ items: [{}] }), /item de texto 0/);
  assert.throws(() => validatePdfTextContent(null), /objeto/);
});

test("groups nearby baselines and separates distant X columns", () => {
  const groups = groupPdfTextItems([
    item("PessoaFicticia Tres", 160, 700, "boldStyle"),
    item("Cb", 30, 701),
    item("Sd", 30, 680),
  ]);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].columns.length, 2);
  assert.equal(groups[0].columns[0].text, "Cb");
  assert.equal(groups[0].columns[1].text, "PessoaFicticia Tres");
});

test("extracts the complete second-column name, bold war name, and rank-column affiliation", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Sd", 25, 700),
    item("EV", 52, 700),
    item("PessoaFicticiaQuatro", 170, 700, "boldStyle"),
    item("RanchoFicticio", 230, 700, "regular"),
    item("Cb", 25, 680),
    item("EV", 52, 680),
    item("PessoaFicticiaCinco", 170, 680, "boldStyle"),
    item("EV", 220, 680, "regular"),
    item("Cb", 25, 660),
    item("PessoaFicticiaSeis", 170, 660, "boldStyle"),
    item("EV", 220, 660, "regular"),
  ]));

  assert.deepEqual(records.map(({ nome_completo, nome_de_guerra, posto, vinculo }) =>
    ({ nome_completo, nome_de_guerra, posto, vinculo })), [
    { nome_completo: "PessoaFicticiaQuatro RanchoFicticio", nome_de_guerra: "PessoaFicticiaQuatro", posto: "Sd EV", vinculo: "EV" },
    { nome_completo: "PessoaFicticiaCinco EV", nome_de_guerra: "PessoaFicticiaCinco", posto: "Cb EV", vinculo: "EV" },
    { nome_completo: "PessoaFicticiaSeis EV", nome_de_guerra: "PessoaFicticiaSeis", posto: "Cb", vinculo: "EP" },
  ]);
  assert.ok(records.every(record => record.needsReview === false));
});

test("recognizes Black and Heavy font labels and preserves unknown ranks for review", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Subtenente", 20, 700),
    item("PessoaFicticia Dois", 165, 700, "blackStyle"),
    item("Aspirante", 20, 680),
    item("PessoaFicticia Sete", 165, 680, "heavyStyle"),
    item("Alferes", 20, 660),
    item("PessoaFicticia Oito", 165, 660, "regular"),
  ]));

  assert.equal(records.length, 3);
  assert.equal(records[0].posto, "Subtenente");
  assert.equal(records[0].nome_completo, "PessoaFicticia Dois");
  assert.equal(records[0].nome_de_guerra, "PessoaFicticia Dois");
  assert.equal(records[0].vinculo, "EP");
  assert.deepEqual(records[0].reviewReasons, ["unknownPost"]);
  assert.equal(records[1].posto, "Aspirante");
  assert.equal(records[1].nome_completo, "PessoaFicticia Sete");
  assert.equal(records[1].nome_de_guerra, "PessoaFicticia Sete");
  assert.deepEqual(records[1].reviewReasons, ["unknownPost"]);
  assert.equal(records[2].posto, "Alferes");
  assert.equal(records[2].nome_completo, "PessoaFicticia Oito");
  assert.equal(records[2].nome_de_guerra, null);
  assert.deepEqual(records[2].reviewReasons, ["unknownPost", "missingBold"]);
});

test("flags absent or ambiguous bold names without returning guessed names", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Cb", 20, 700),
    item("SemDestaqueFicticio", 165, 700),
    item("Sd", 20, 680),
    item("PessoaFicticia Nove", 165, 680, "boldStyle"),
    item("PessoaFicticia Dez", 400, 680, "blackStyle"),
  ]));

  assert.equal(records.length, 2);
  assert.equal(records[0].nome_completo, "SemDestaqueFicticio");
  assert.equal(records[0].nome_de_guerra, null);
  assert.deepEqual(records[0].reviewReasons, ["missingBold"]);
  assert.equal(records[1].nome_completo, "PessoaFicticia Nove PessoaFicticia Dez");
  assert.equal(records[1].nome_de_guerra, null);
  assert.deepEqual(records[1].reviewReasons, ["ambiguousBold"]);
});

test("ignores headings, BI/date text, and page numbers", () => {
  const records = parsePersonnelPdfText(textContent([
    item("POSTO", 20, 800),
    item("NOME", 170, 800),
    item("BI Nº 42 de 03/04/2026", 20, 780),
    item("03/04/2026", 20, 760),
    item("Data: 04/04/2026", 20, 750),
    item("Página 1 de 2", 20, 740),
    item("Cb", 20, 700),
    item("PessoaFicticia Onze", 170, 700, "boldStyle"),
  ]));

  assert.equal(records.length, 1);
  assert.equal(records[0].nome_completo, "PessoaFicticia Onze");
  assert.equal(records[0].nome_de_guerra, "PessoaFicticia Onze");
});

test("reads explicit table columns without requiring bold text or treating headings as people", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Posto/Graduação", 20, 800, "regular", 90),
    item("Nome completo", 180, 800, "regular", 80),
    item("Nome de Guerra", 360, 800, "regular", 80),
    item("3º Sgt", 20, 780, "regular", 30),
    item("Pessoa Ficticia Um", 180, 780, "regular", 100),
    item("ExemploUm", 360, 780),
    item("Cb EP", 20, 760, "regular", 30),
    item("Pessoa Ficticia Dois", 180, 760, "regular", 100),
    item("ExemploDois", 360, 760),
    item("Sd EV", 20, 740, "regular", 30),
    item("Pessoa Ficticia Tres", 180, 740, "regular", 100),
    item("ExemploTres", 360, 740),
  ]));
  assert.deepEqual(records.map(({ posto, vinculo, nome_de_guerra, needsReview }) =>
    ({ posto, vinculo, nome_de_guerra, needsReview })), [
    { posto: "3º Sgt", vinculo: "EP", nome_de_guerra: "ExemploUm", needsReview: false },
    { posto: "Cb", vinculo: "EP", nome_de_guerra: "ExemploDois", needsReview: false },
    { posto: "Sd EV", vinculo: "EV", nome_de_guerra: "ExemploTres", needsReview: false },
  ]);
});

test("leaves missing and unknown table values for review", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Posto", 20, 800, "regular", 30),
    item("Vínculo", 130, 800, "regular", 40),
    item("Nome de Guerra", 250, 800, "regular", 80),
    item("Outra coluna", 430, 800, "regular", 45),
    item("Sd", 20, 780, "regular", 15),
    item("EV", 130, 780, "regular", 10),
    item("ExemploUm", 250, 780),
    item("Apto", 430, 780),
    item("Aspirante", 20, 760, "regular", 45),
    item("EP", 130, 760, "regular", 10),
    item("ExemploDois", 250, 760),
    item("Cb", 20, 740, "regular", 15),
    item("Indefinido", 130, 740, "regular", 50),
    item("Sd EV", 20, 720, "regular", 30),
    item("EP", 130, 720, "regular", 10),
    item("ExemploQuatro", 250, 720),
  ]));
  assert.equal(records[0].posto, "Sd EV");
  assert.equal(records[0].nome_de_guerra, "ExemploUm");
  assert.equal(records[0].needsReview, false);
  assert.deepEqual(records[1].reviewReasons, ["unknownPost"]);
  assert.deepEqual(records[2].reviewReasons, ["missingWarName", "unknownAffiliation"]);
  assert.deepEqual(records[3].reviewReasons, ["unknownAffiliation"]);
});

test("does not import a standalone war-name heading", () => {
  assert.deepEqual(parsePersonnelPdfText(textContent([
    item("Nome", 20, 800),
    item("de Guerra", 160, 800),
  ])), []);
});

test("recognizes a war-name heading split into distant PDF text items", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Posto", 20, 800, "regular", 25),
    item("Nome", 160, 800, "regular", 25),
    item("de Guerra", 250, 800, "regular", 45),
    item("Sd EP", 20, 780, "regular", 25),
    item("ExemploUm", 160, 780, "regular", 45),
  ]));
  assert.equal(records.length, 1);
  assert.equal(records[0].nome_de_guerra, "ExemploUm");
  assert.equal(records[0].posto, "Sd");
  assert.equal(records[0].needsReview, false);
});

test("recognizes compact rank columns without guessing names from uniformly styled text", () => {
  const records = parsePersonnelPdfText(textContent([
    item("3º", 20, 800, "regular", 10),
    item("Sgt", 32, 800, "regular", 15),
    item("ExemploUm", 55, 800, "boldStyle", 50),
    item("Sd EP ExemploDois", 20, 780, "boldStyle", 100),
  ]));
  assert.equal(records[0].posto, "3º Sgt");
  assert.equal(records[0].nome_de_guerra, "ExemploUm");
  assert.equal(records[1].posto, "Sd");
  assert.equal(records[1].nome_de_guerra, null);
  assert.deepEqual(records[1].reviewReasons, ["missingBold"]);
});

test("splits side-by-side page columns before matching bold runs on a shared baseline", () => {
  const records = parsePersonnelPdfText(textContent([
    item("Cb", 20, 700),
    item("PessoaFicticia Doze", 150, 700, "boldStyle"),
    item("Sd", 500, 700),
    item("PessoaFicticia Treze", 630, 700, "boldStyle"),
  ]));

  assert.deepEqual(records.map(record => [record.nome_completo, record.nome_de_guerra, record.posto]), [
    ["PessoaFicticia Doze", "PessoaFicticia Doze", "Cb"],
    ["PessoaFicticia Treze", "PessoaFicticia Treze", "Sd"],
  ]);
});

test("rejects invalid grouping options", () => {
  assert.throws(() => groupPdfTextItems([], { lineTolerance: 0 }), /positivo/);
});
