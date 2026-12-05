import { expect, test } from "vitest";
import { parsePersonnelFile } from "../js/personnel.js";

test("personnel JSON accepts lists and exported rosters without importing account settings", () => {
  const records = [
    { posto: "Sd", vinculo: "EV", guerra: "ExemploA", papel: "admin", motorista: true },
    { posto: "Cb", nome_de_guerra: "ExemploB", nome_completo: "Nome ExemploB" },
  ];
  const expected = [
    { posto: "Sd", vinculo: "EV", guerra: "ExemploA", nome_completo: "", confianca: "alta" },
    { posto: "Cb", vinculo: "EP", guerra: "ExemploB", nome_completo: "Nome ExemploB", confianca: "alta" },
  ];
  expect(parsePersonnelFile(JSON.stringify(records))).toEqual(expected);
  expect(parsePersonnelFile(JSON.stringify({ militares: records }))).toEqual(expected);
  expect(() => parsePersonnelFile('{"militares":[]}')).toThrow();
  expect(() => parsePersonnelFile('[{"posto":"Sd","guerra":"Exemplo","vinculo":"outro"}]')).toThrow();
  expect(() => parsePersonnelFile("{")).toThrow();
});
