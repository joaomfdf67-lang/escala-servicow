import { describe, expect, it } from "vitest";
import { parsePersonnelPdfText } from "../js/personnel-pdf.js";

function item(str, x, fontName = "regular", width = str.length * 5) {
  return { str, transform: [1, 0, 0, 1, x, 700], width, fontName };
}

function content(items, styles = {}) {
  return { items, styles };
}

describe("leitura local de texto do BI", () => {
  it("junta palavras em negrito contíguas e aplica o vínculo do posto", () => {
    const records = parsePersonnelPdfText(content([
      item("Sd EV", 10, "regular", 32),
      item("Zeta9", 100, "bold", 25),
      item("Eta8", 130, "bold", 30),
      item("Theta7", 165, "regular", 10),
      item("Iota6", 180, "regular", 25),
    ], {
      regular: { fontFamily: "Helvetica" },
      bold: { fontFamily: "Helvetica-Bold" },
    }));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      posto: "Sd EV",
      vinculo: "EV",
      nome_completo: "Zeta9 Eta8 Theta7 Iota6",
      nome_de_guerra: "Zeta9 Eta8",
      needsReview: false,
    });
  });

  it("retorna grupos candidatos quando o negrito é ausente ou ambíguo", () => {
    const absent = parsePersonnelPdfText(content([
      item("Cb", 10, "regular", 14),
      item("Lambda5", 100, "regular", 25),
      item("Mu4", 130, "regular", 30),
    ], { regular: { fontFamily: "Helvetica" } }));
    expect(absent[0]).toMatchObject({ needsReview: true, reviewReasons: ["missingBold"] });
    expect(absent[0].boldCandidates).toEqual(["Lambda5", "Mu4"]);

    const ambiguous = parsePersonnelPdfText(content([
      item("Sd", 10, "regular", 12),
      item("Nu3", 100, "bold", 15),
      item("Xi2", 160, "bold", 25),
    ], { regular: { fontFamily: "Helvetica" }, bold: { fontFamily: "Black" } }));
    expect(ambiguous[0]).toMatchObject({ needsReview: true, reviewReasons: ["ambiguousBold"] });
    expect(ambiguous[0].boldCandidates).toEqual(["Nu3", "Xi2"]);
  });

  it("encaminha postos desconhecidos para revisão sem descartá-los", () => {
    const records = parsePersonnelPdfText(content([
      item("2º Sgt", 10, "regular", 28),
      item("Omicron1", 100, "bold", 25),
    ], { regular: { fontFamily: "Helvetica" }, bold: { fontFamily: "Helvetica Heavy" } }));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      posto: "2º Sgt",
      needsReview: true,
      reviewReasons: ["unknownPost"],
      nome_de_guerra: "Omicron1",
    });
  });
});
