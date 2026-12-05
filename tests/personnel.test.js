import { beforeAll, describe, expect, it, vi } from "vitest";
import { createHash, webcrypto } from "node:crypto";
import { canDeletePersonnel, migrateData, normalizePersonnelRank } from "../js/domain.js";
import {
  comparePersonnel,
  createRecognitionSalt,
  createRosterSnapshot,
  hashRecognitionName,
  isIncomingDuplicate,
  isRosterDuplicate,
  restoreRosterSnapshot,
  updatePersonnelStatus,
} from "../js/personnel.js";

beforeAll(() => {
  vi.stubGlobal("crypto", webcrypto);
});

function person(id, posto = "Sd", vinculo = "EP", guerra = `Militar ${id}`) {
  return {
    id,
    posto,
    vinculo,
    guerra,
    papel: "militar",
    situacao: "apto",
    motorista: false,
    na_escala: true,
    estado: "ativo",
    desligado_em: "",
    motivo_desligamento: "",
    codigo_salt: "",
    codigo_hash: "",
    reconhecimento_salt: "",
    reconhecimento_hash: "",
  };
}

function roster(militares = [person(1)]) {
  return { versao: 3, militares, servicos: [], trocas: [], historico_efetivo: [] };
}

describe("normalização e gestão do efetivo", () => {
  it("allows only one war name across all ranks and marks repeated imports", async () => {
    const current = [person(1, "Sd", "EP", "José")];
    expect(isRosterDuplicate(current, "3º Sgt", "EP", "JOSE")).toBe(true);
    expect(isRosterDuplicate(current, "3º Sgt", "EP", "JOSE", 1)).toBe(false);
    expect(isIncomingDuplicate([{ posto: "Sd", guerra: "José" }], 1, "Cb", "EP", "JOSE")).toBe(true);

    const compared = await comparePersonnel([], [
      { posto: "Cb", guerra: "ExemploSinteticoA" },
      { posto: "Sd", guerra: "EXEMPLOSINTETICOA" },
    ]);
    expect(compared.novos).toHaveLength(1);
    expect(compared.revisar).toHaveLength(1);
    expect(compared.revisar[0]).toMatchObject({ selected: false, reasons: ["nome_de_guerra_duplicado"] });
  });

  it("matches an existing military by unique war name when rank changes", async () => {
    const compared = await comparePersonnel([person(1, "Cb", "EP", "ExemploSinteticoA")], [
      { posto: "Sd", vinculo: "EV", guerra: "EXEMPLOSINTETICOA" },
    ]);
    expect(compared.novos).toHaveLength(0);
    expect(compared.mudancas).toHaveLength(1);
    expect(compared.mudancas[0].current.id).toBe(1);
    expect(compared.mudancas[0].record).toMatchObject({ posto: "Sd", vinculo: "EV" });
  });

  it("aplica o vínculo indicado no posto e mantém o padrão explícito", () => {
    expect(normalizePersonnelRank("Sd EV", "EP")).toEqual({ posto: "Sd", vinculo: "EV" });
    expect(normalizePersonnelRank("Sd", "EP")).toEqual({ posto: "Sd", vinculo: "EP" });
    expect(normalizePersonnelRank("Cb EV", "EP")).toEqual({ posto: "Cb", vinculo: "EV" });
  });

  it("migra dados v2, separa Sd EV e remove a senha antiga", () => {
    const old = roster([{
      ...person(1, "Sd EV"),
      hash: "legacy-password-hash",
    }]);
    old.versao = 2;
    const migrated = migrateData(old);
    expect(migrated.versao).toBe(3);
    expect(migrated.militares[0]).toMatchObject({ posto: "Sd", vinculo: "EV", estado: "ativo" });
    expect(migrated.militares[0].hash).toBeUndefined();
    expect(migrated.militares[0].codigo_hash).toBe("");
  });

  it("classifica novos, mudanças, ausentes e iguais pelo hash ou identidade", async () => {
    const changed = person(2, "Cb", "EP", "João");
    changed.reconhecimento_salt = "0123456789abcdef0123456789abcdef";
    changed.reconhecimento_hash = await hashRecognitionName("João da Silva", changed.reconhecimento_salt);
    const current = [person(1, "Sd", "EP", "Alfa"), changed, person(3, "Sd", "EV", "Bravo")];
    const result = await comparePersonnel(current, [
      { posto: "Sd", vinculo: "EP", guerra: "Alfa" },
      { posto: "Sd", vinculo: "EP", guerra: "Silva", nome_completo: "João da Silva" },
      { posto: "Cb", vinculo: "EP", guerra: "Novo" },
    ]);
    expect(result.iguais).toHaveLength(1);
    expect(result.mudancas).toHaveLength(1);
    expect(result.novos).toHaveLength(1);
    expect(result.ausentes).toHaveLength(1);
  });

  it("uses the same-origin API for recognition when SubtleCrypto is unavailable", async () => {
    const salt = "0123456789abcdef0123456789abcdef";
    const hash = createHash("sha256").update(`${salt}EXEMPLO COMPLETO`).digest("hex");
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ hash }) });
    vi.stubGlobal("crypto", { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
    vi.stubGlobal("fetch", fetch);
    try {
      expect(createRecognitionSalt()).toMatch(/^[0-9a-f]{32}$/);
      expect(await hashRecognitionName("Exemplo Completo", salt)).toBe(hash);
      expect(fetch).toHaveBeenCalledWith("/api/admin/recognition-hash", expect.objectContaining({ method: "POST" }));
    } finally {
      vi.unstubAllGlobals();
      vi.stubGlobal("crypto", webcrypto);
    }
  });

  it("desliga e reativa sem apagar o motivo histórico", () => {
    const original = person(1);
    const detached = updatePersonnelStatus(original, "desligado", { date: "2025-01-02T00:00:00.000Z", reason: "baixa" });
    expect(detached).toMatchObject({ estado: "desligado", desligado_em: "2025-01-02T00:00:00.000Z", motivo_desligamento: "baixa" });
    expect(updatePersonnelStatus(detached, "ativo")).toMatchObject({ estado: "ativo", desligado_em: "", motivo_desligamento: "" });
  });

  it("bloqueia exclusão quando há serviço ou troca", () => {
    const data = roster();
    expect(canDeletePersonnel(data, 1)).toBe(true);
    data.servicos.push({ id: 1, data: "2025-01-01", tipo: "guarda", tipo_dia: "normal", itens: [{ militar_id: 1, funcao: "sgt" }] });
    expect(canDeletePersonnel(data, 1)).toBe(false);
    data.servicos = [];
    data.trocas.push({ militar_saiu: 1 });
    expect(canDeletePersonnel(data, 1)).toBe(false);
  });

  it("serializa e restaura um snapshot válido sem alterar os dados", () => {
    const original = roster([person(1, "Sd", "EV", "Brasa")]);
    const restored = restoreRosterSnapshot(createRosterSnapshot(original));
    expect(restored).toEqual(original);
  });
});
