import { expect, test } from "vitest";
import { comparePersonnel } from "../js/personnel.js";

test("all occurrences of an imported duplicate remain unselected", async () => {
  const current = [{ id: 1, posto: "Sd", vinculo: "EP", guerra: "ExemploAtual", estado: "ativo" }];
  const compared = await comparePersonnel(current, [
    { posto: "Sd", vinculo: "EP", guerra: "ExemploNovo" },
    { posto: "Cb", vinculo: "EP", guerra: "EXEMPLONOVO" },
    { posto: "Cb", vinculo: "EP", guerra: "ExemploAtual" },
    { posto: "Sd", vinculo: "EP", guerra: "EXEMPLOATUAL" },
  ]);
  expect(compared.novos[0].selected).toBe(false);
  expect(compared.mudancas[0].selected).toBe(false);
  expect(compared.revisar).toHaveLength(2);
  expect(compared.revisar.every(entry => entry.selected === false)).toBe(true);
});
