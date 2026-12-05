import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { countServices, normalizeWarName, suggestService, validateService } from "../nucleo/regras.js";

const source = readFileSync(new URL("../apps-script/Nucleo.gs", import.meta.url), "utf8");
const gas = runInNewContext(`${source}\n({ countServices, normalizeWarName, suggestService, validateService })`);
const plain = value => JSON.parse(JSON.stringify(value));

describe("núcleo gerado para Apps Script", () => {
  it("normaliza nomes da mesma forma, incluindo acentos e separadores", () => {
    for (const value of ["Álfa-Teste", "  ALFA   TESTE ", "", null]) {
      expect(gas.normalizeWarName(value)).toBe(normalizeWarName(value));
    }
  });

  it("preserva sugestão, intervalo e contagens separadas", () => {
    const person = (id, posto, vinculo = "EP", motorista = false) => ({
      id, posto, vinculo, motorista, guerra: `Exemplo ${id}`, situacao: "apto",
      estado: "ativo", na_escala: true,
    });
    const data = {
      militares: [
        person(1, "3º Sgt"), person(2, "Cb"),
        person(3, "Sd"), person(4, "Sd"), person(5, "Sd"),
        person(6, "Sd", "EV"), person(7, "Sd", "EV"), person(8, "Sd", "EV"),
        person(9, "Cb", "EP", true),
      ],
      servicos: [{ id: 1, data: "2026-12-01", tipo: "motorista", tipo_dia: "normal",
        itens: [{ funcao: "motorista", militar_id: 9 }] }],
    };
    const request = { type: "guarda", date: "2026-12-04", dayType: "normal" };
    const expected = suggestService(data, request);
    expect(expected.complete).toBe(true);
    expect(plain(gas.suggestService(data, request))).toEqual(expected);
    const assignments = Object.entries(expected.assignments).flatMap(([funcao, ids]) =>
      ids.map(militar_id => ({ funcao, militar_id })));
    const service = { id: 2, data: request.date, tipo: "guarda", tipo_dia: request.dayType, itens: assignments };
    expect(plain(gas.validateService(data, service))).toEqual(validateService(data, service));
    expect([...gas.countServices(data, "guarda")]).toEqual([...countServices(data, "guarda")]);
    expect(plain(gas.suggestService(data, { type: "motorista", date: "2026-12-02", dayType: "normal" })))
      .toEqual(suggestService(data, { type: "motorista", date: "2026-12-02", dayType: "normal" }));
  });
});
