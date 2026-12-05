import { expect, test } from "vitest";
import { comparePersonnel, parsePersonnelFile } from "../js/personnel.js";

test("inactive imported personnel require review rather than automatic activation", async () => {
  const parsed = parsePersonnelFile(JSON.stringify({ militares: [
    { posto: "Sd", vinculo: "EV", guerra: "Exemplo", estado: "desligado" },
  ] }));
  const review = await comparePersonnel([], parsed);
  expect(review.novos).toHaveLength(0);
  expect(review.revisar).toHaveLength(1);
  expect(review.revisar[0]).toMatchObject({ reasons: ["importedInactive"] });
  expect(Boolean(review.revisar[0].selected)).toBe(false);
  expect(() => parsePersonnelFile('[{"posto":"Sd","guerra":"Exemplo","estado":"desconhecido"}]')).toThrow();
});
