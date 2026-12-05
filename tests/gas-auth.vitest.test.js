import { createHash, createHmac, randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { validPin } from "../server/security.js";

const source = ["Nucleo.gs", "Setup.gs", "Dados.gs", "Auth.gs", "Admin.gs", "Regras.gs"].map(name =>
  readFileSync(new URL(`../apps-script/${name}`, import.meta.url), "utf8")).join("\n");

function harness({ active = "owner@example.invalid" } = {}) {
  let now = Date.UTC(2026, 0, 1);
  let uuid = 0;
  let locked = false;
  const cache = new Map();
  const control = { failBatch: false, batchCount: 0 };
  const properties = { PLANILHA_ID: "synthetic-id", PIN_PEPPER: "synthetic-key" };
  const headers = ["id", "posto", "vinculo", "nome_de_guerra", "nome_normalizado", "situacao", "motorista", "na_escala", "ativo", "desligado_em", "motivo", "pin_hash", "pin_sal", "tentativas", "bloqueado_ate", "perfil"];
  const rows = [
    headers,
    [1, "Sd", "EP", "Exemplo A", "exemplo a", "apto", false, true, true, "", "", "", "salt-a", 0, 0, "admin"],
    [2, "Sd", "EP", "Exemplo B", "exemplo b", "apto", false, true, true, "", "", "", "salt-b", 0, 0, "militar"],
  ];
  const serviceRows = [
    ["id", "data", "tipo", "tipo_dia"],
    [1, "2026-01-03", "motorista", "fim_de_semana"],
    [2, "2025-12-01", "motorista", "normal"],
    [3, "2025-11-03", "motorista", "normal"],
  ];
  const itemRows = [
    ["servico_id", "funcao", "militar_id"],
    [1, "motorista", 1], [2, "motorista", 2], [3, "motorista", 1],
  ];
  const recordRows = [["data_hora", "quem", "acao", "detalhe"]];
  const swapRows = [["data_hora", "servico_id", "saiu", "entrou", "feito_por", "motivo"]];
  const table = (id, values) => ({
    getSheetId: () => id,
    getDataRange: () => ({ getValues: () => values.map(row => [...row]) }),
  });
  const sheet = {
    getSheetId: () => 5,
    getDataRange: () => ({ getValues: () => rows.map(row => [...row]) }),
    getLastRow: () => rows.length,
    getMaxRows: () => 1000,
    getRange: (row, column, height = 1, width = 1) => ({
      getValues: () => Array.from({ length: height }, (_, index) =>
        rows[row - 1 + index].slice(column - 1, column - 1 + width)),
      setValues: values => values.forEach((valueRow, index) => {
        while (rows.length < row + index) rows.push(Array(headers.length).fill(""));
        valueRow.forEach((value, offset) => { rows[row - 1 + index][column - 1 + offset] = value; });
      }),
    }),
  };
  class Clock extends Date { static now() { return now; } }
  const context = {
    Date: Clock,
    Session: {
      getActiveUser: () => ({ getEmail: () => active }),
      getEffectiveUser: () => ({ getEmail: () => "owner@example.invalid" }),
    },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => properties[key] ?? null,
      setProperty: (key, value) => { properties[key] = value; },
    }) },
    SpreadsheetApp: { flush() {}, openById: () => ({ getId: () => "synthetic-id", getSheetByName: name => ({
      Militares: sheet,
      Servicos: table(1, serviceRows),
      Itens: table(2, itemRows),
      Registro: table(3, recordRows),
      Trocas: table(4, swapRows),
    })[name] }) },
    Utilities: {
      getUuid: () => `synthetic-uuid-${uuid++}`,
      base64EncodeWebSafe: bytes => Buffer.from(bytes).toString("base64url"),
      computeHmacSha256Signature: (value, key) => createHmac("sha256", key).update(value).digest(),
      DigestAlgorithm: { SHA_256: "SHA_256" },
      computeDigest: (_, value) => createHash("sha256").update(value).digest(),
    },
    LockService: { getScriptLock: () => ({
      waitLock() { if (locked) throw new Error("nested lock"); locked = true; },
      releaseLock() { locked = false; },
    }) },
    CacheService: { getScriptCache: () => ({
      put: (key, value, ttl) => cache.set(key, { value, expires: now + ttl * 1000 }),
      get: key => { const entry = cache.get(key); return entry && entry.expires > now ? entry.value : null; },
      remove: key => cache.delete(key),
    }) },
    Sheets: { Spreadsheets: { batchUpdate: ({ requests }) => {
      control.batchCount++;
      if (control.failBatch) throw new Error("Falha simulada");
      const original = { 1: serviceRows, 2: itemRows, 3: recordRows, 4: swapRows, 5: rows };
      const copies = Object.fromEntries(Object.entries(original).map(([id, values]) => [id, values.map(row => [...row])]));
      const valueOf = value => value.stringValue ?? value.numberValue ?? value.boolValue;
      for (const request of requests) {
        if (request.appendCells) {
          const target = copies[request.appendCells.sheetId];
          if (!target) throw new Error("invalid sheet");
          for (const row of request.appendCells.rows) target.push(row.values.map(item => valueOf(item.userEnteredValue)));
        } else if (request.updateCells) {
          const { start, rows: changed } = request.updateCells;
          const target = copies[start.sheetId];
          if (!target) throw new Error("invalid sheet");
          changed.forEach((row, rowIndex) => row.values.forEach((cell, columnIndex) => {
            target[start.rowIndex + rowIndex][start.columnIndex + columnIndex] = valueOf(cell.userEnteredValue);
          }));
        } else if (request.deleteDimension) {
          const range = request.deleteDimension.range;
          const target = copies[range.sheetId];
          if (!target || range.dimension !== "ROWS") throw new Error("invalid range");
          target.splice(range.startIndex, range.endIndex - range.startIndex);
        } else {
          throw new Error("invalid request");
        }
      }
      for (const [id, target] of Object.entries(original)) target.splice(0, target.length, ...copies[id]);
    } } },
  };
  const api = runInNewContext(`${source}\n({ senhaHash_, pinForte_, candidatos, entrar, sair, verificarSessao_, consultarEscala, criarAdministrador, resetarAdmin, gerarCodigos, desbloquearMilitar, alterarCodigo, registrarServico, trocarMilitar, excluirServico, desfazerExclusao, salvarMilitar })`, context);
  const newPin = () => {
    let value;
    do { value = String(randomInt(10000)).padStart(4, "0"); } while (!api.pinForte_(value));
    return value;
  };
  const adminPin = newPin();
  const memberPin = newPin();
  rows[1][11] = api.senhaHash_(adminPin, rows[1][12]);
  rows[2][11] = api.senhaHash_(memberPin, rows[2][12]);
  return { api, rows, serviceRows, itemRows, recordRows, swapRows, control, adminPin, memberPin, newPin, advance: ms => { now += ms; } };
}

describe("autenticação Apps Script simulada", () => {
  it("expõe apenas a lista pública mínima e restringe perfil e token", () => {
    const { api, adminPin, memberPin } = harness();
    expect(JSON.parse(JSON.stringify(api.candidatos()))).toEqual([
      { id: 1, posto: "Sd", nome: "Exemplo A" }, { id: 2, posto: "Sd", nome: "Exemplo B" },
    ]);
    expect(() => api.verificarSessao_("", "admin")).toThrow(/Sessão expirada/);
    const member = api.entrar(2, memberPin);
    expect(() => api.verificarSessao_(member.token, "admin")).toThrow(/não autorizado/);
    const admin = api.entrar(1, adminPin);
    expect(api.verificarSessao_(admin.token, "admin").id).toBe(1);
    api.sair(admin.token);
    expect(() => api.verificarSessao_(admin.token)).toThrow(/Sessão expirada/);
  });

  it("bloqueia após cinco erros e libera após cinco minutos", () => {
    const { api, memberPin, newPin, advance } = harness();
    let wrong = newPin();
    while (wrong === memberPin) wrong = newPin();
    for (let attempt = 0; attempt < 5; attempt++) expect(() => api.entrar(2, wrong)).toThrow(/não autorizado/);
    expect(() => api.entrar(2, memberPin)).toThrow(/bloqueado/);
    advance(5 * 60 * 1000);
    expect(api.entrar(2, memberPin).perfil).toBe("militar");
  });

  it("limita a sessão por inatividade e duração total e invalida conta desligada", () => {
    const { api, rows, memberPin, advance } = harness();
    let session = api.entrar(2, memberPin);
    advance(30 * 60 * 1000);
    expect(() => api.verificarSessao_(session.token)).toThrow(/Sessão expirada/);
    session = api.entrar(2, memberPin);
    for (let index = 0; index < 24; index++) {
      advance(29 * 60 * 1000);
      api.verificarSessao_(session.token);
    }
    advance(24 * 60 * 1000);
    expect(() => api.verificarSessao_(session.token)).toThrow(/Sessão expirada/);
    session = api.entrar(2, memberPin);
    rows[2][8] = false;
    expect(() => api.verificarSessao_(session.token)).toThrow(/Sessão expirada/);
  });

  it("rejeita códigos repetidos, sequenciais e formato inválido", () => {
    const { api } = harness();
    expect(api.pinForte_("0".repeat(4))).toBe(false);
    expect(api.pinForte_("012345".slice(1, 5))).toBe(false);
    expect(api.pinForte_("987654".slice(1, 5))).toBe(false);
    expect(api.pinForte_("12")).toBe(false);
  });

  it("aplica a mesma regra de código forte da intranet", () => {
    const { api } = harness();
    let inconsistencies = 0;
    for (let value = 0; value < 10000; value++) {
      const pin = String(value).padStart(4, "0");
      if (api.pinForte_(pin) !== validPin(pin)) inconsistencies++;
    }
    expect(inconsistencies).toBe(0);
  });

  it("limita consulta ao mês e histórico pessoal, sem devolver credenciais", () => {
    const { api, adminPin, memberPin } = harness();
    expect(() => api.consultarEscala("", "2026-01")).toThrow(/Sessão expirada/);
    const member = api.entrar(2, memberPin);
    const result = JSON.parse(JSON.stringify(api.consultarEscala(member.token, "2026-01")));
    expect(result.servicos.map(item => item.id)).toEqual([1, 2]);
    expect(result.militares.map(item => item.id)).toEqual([1, 2]);
    expect(JSON.stringify(result)).not.toMatch(/pin_hash|pin_sal|tentativas|bloqueado_ate|synthetic-key/);
    const admin = api.entrar(1, adminPin);
    const adminResult = JSON.parse(JSON.stringify(api.consultarEscala(admin.token, "2026-01")));
    expect(adminResult.servicos.map(item => item.id)).toEqual([1, 3]);
    expect(adminResult.militares).toHaveLength(2);
    expect(JSON.stringify(adminResult)).not.toMatch(/pin_hash|pin_sal|tentativas|bloqueado_ate|synthetic-key/);
    expect(() => api.consultarEscala(member.token, "2026-13")).toThrow(/Mês inválido/);
  });

  it("permite só ao administrador gerar códigos e revoga a sessão do destinatário", () => {
    const { api, rows, adminPin, memberPin } = harness();
    const admin = api.entrar(1, adminPin);
    const member = api.entrar(2, memberPin);
    expect(() => api.gerarCodigos("", [])).toThrow(/Sessão expirada/);
    expect(() => api.gerarCodigos(member.token, [1])).toThrow(/não autorizado/);
    expect(() => api.gerarCodigos(admin.token, [2, 2])).toThrow(/inválida/);
    expect(() => api.gerarCodigos(admin.token, [1])).toThrow(/próprio código/);
    rows[2][13] = 4;
    rows[2][14] = 123456;
    const issued = api.gerarCodigos(admin.token, [2]);
    expect(issued).toHaveLength(1);
    expect(issued[0].id).toBe(2);
    expect(api.pinForte_(issued[0].codigo)).toBe(true);
    expect(rows[2][11]).not.toBe(issued[0].codigo);
    expect(rows[2][13]).toBe(0);
    expect(rows[2][14]).toBe(0);
    expect(() => api.verificarSessao_(member.token)).toThrow(/Sessão expirada/);
    expect(api.entrar(2, issued[0].codigo).perfil).toBe("militar");
  });

  it("recupera administrador único e invalida sua sessão anterior", () => {
    const { api, adminPin } = harness();
    const admin = api.entrar(1, adminPin);
    const reset = api.resetarAdmin();
    expect(reset.id).toBe(1);
    expect(api.pinForte_(reset.codigo)).toBe(true);
    expect(() => api.verificarSessao_(admin.token)).toThrow(/Sessão expirada/);
    expect(api.entrar(1, reset.codigo).perfil).toBe("admin");
    expect(() => api.criarAdministrador("Exemplo C")).toThrow(/Já existe/);
  });

  it("permite desbloqueio somente ao administrador", () => {
    const { api, rows, adminPin, memberPin } = harness();
    const admin = api.entrar(1, adminPin);
    const member = api.entrar(2, memberPin);
    rows[2][13] = 4;
    rows[2][14] = 123456;
    expect(() => api.desbloquearMilitar(member.token, 2)).toThrow(/não autorizado/);
    api.desbloquearMilitar(admin.token, 2);
    expect(rows[2][13]).toBe(0);
    expect(rows[2][14]).toBe(0);
  });

  it("cria administrador inicial somente para o proprietário e sem sobrescrever linhas", () => {
    const outsider = harness({ active: "other@example.invalid" });
    expect(() => outsider.api.criarAdministrador("Exemplo C")).toThrow(/proprietário/);
    const { api, rows } = harness();
    rows[1][8] = false;
    expect(() => api.criarAdministrador("=exemplo")).toThrow(/inválido/);
    expect(() => api.criarAdministrador("EXEMPLO B")).toThrow(/já cadastrado/);
    const created = api.criarAdministrador("Exemplo C");
    expect(created.id).toBe(3);
    expect(api.pinForte_(created.codigo)).toBe(true);
    expect(rows[3][11]).not.toBe(created.codigo);
    expect(api.entrar(3, created.codigo).perfil).toBe("admin");
  });

  it("troca o próprio código, verifica o antigo e invalida sessões anteriores", () => {
    const { api, rows, memberPin, newPin, advance } = harness();
    const member = api.entrar(2, memberPin);
    const secondSession = api.entrar(2, memberPin);
    let wrong = newPin();
    while (wrong === memberPin) wrong = newPin();
    const updated = newPin();
    expect(() => api.alterarCodigo("", memberPin, updated)).toThrow(/Sessão expirada/);
    expect(() => api.alterarCodigo(member.token, memberPin, "0".repeat(4))).toThrow(/fraco/);
    for (let attempt = 0; attempt < 5; attempt++) {
      expect(() => api.alterarCodigo(member.token, wrong, updated)).toThrow(/não autorizado/);
    }
    expect(() => api.alterarCodigo(member.token, memberPin, updated)).toThrow(/bloqueado/);
    advance(5 * 60 * 1000);
    api.alterarCodigo(member.token, memberPin, updated);
    expect(rows[2][11]).not.toBe(updated);
    expect(() => api.verificarSessao_(member.token)).toThrow(/Sessão expirada/);
    expect(() => api.verificarSessao_(secondSession.token)).toThrow(/Sessão expirada/);
    expect(api.entrar(2, updated).perfil).toBe("militar");
  });

  it("autoriza e valida lançamento no servidor com gravação agrupada", () => {
    const { api, rows, serviceRows, itemRows, recordRows, control, adminPin, memberPin } = harness();
    rows[2][6] = true;
    const admin = api.entrar(1, adminPin);
    const member = api.entrar(2, memberPin);
    const entry = {
      tipo: "motorista", tipo_dia: "normal", data: "2026-01-08",
      itens: [{ funcao: "motorista", militar_id: 2 }],
    };
    expect(() => api.registrarServico("", null)).toThrow(/Sessão expirada/);
    expect(() => api.registrarServico(member.token, entry)).toThrow(/não autorizado/);
    control.failBatch = true;
    expect(() => api.registrarServico(admin.token, entry)).toThrow(/Falha simulada/);
    expect(serviceRows).toHaveLength(4);
    expect(itemRows).toHaveLength(4);
    expect(recordRows).toHaveLength(1);
    control.failBatch = false;
    const saved = api.registrarServico(admin.token, entry);
    expect(saved.id).toBe(5);
    expect(control.batchCount).toBe(2);
    expect(serviceRows).toHaveLength(5);
    expect(itemRows).toHaveLength(5);
    expect(recordRows).toHaveLength(2);
    expect(recordRows[1][1]).toBe(1);
    expect(() => api.registrarServico(admin.token, entry)).toThrow(/duplicate-date/);
    expect(() => api.registrarServico(admin.token, { ...entry, data: "2026-01-09" })).toThrow(/interval/);
    expect(serviceRows).toHaveLength(5);
    expect(itemRows).toHaveLength(5);
    expect(recordRows).toHaveLength(2);
  });

  it("valida troca e registra autoria em uma única alteração agrupada", () => {
    const { api, rows, itemRows, recordRows, swapRows, control, adminPin, memberPin } = harness();
    rows[2][6] = true;
    const admin = api.entrar(1, adminPin);
    const member = api.entrar(2, memberPin);
    expect(() => api.trocarMilitar(member.token, 1, 0, 2, "")).toThrow(/não autorizado/);
    control.failBatch = true;
    expect(() => api.trocarMilitar(admin.token, 1, 0, 2, "teste")).toThrow(/Falha simulada/);
    expect(itemRows[1][2]).toBe(1);
    expect(swapRows).toHaveLength(1);
    control.failBatch = false;
    api.trocarMilitar(admin.token, 1, 0, 2, "teste");
    expect(itemRows[1][2]).toBe(2);
    expect(swapRows).toHaveLength(2);
    expect(swapRows[1].slice(1, 5)).toEqual([1, 1, 2, 1]);
    expect(recordRows).toHaveLength(2);
    expect(() => api.trocarMilitar(admin.token, 1, 0, 2, "")).toThrow(/same-person/);
  });

  it("exclui e desfaz somente pela mesma sessão dentro do prazo", () => {
    const { api, serviceRows, itemRows, recordRows, adminPin, memberPin, advance } = harness();
    const admin = api.entrar(1, adminPin);
    const secondAdminSession = api.entrar(1, adminPin);
    const member = api.entrar(2, memberPin);
    expect(() => api.excluirServico(member.token, 2)).toThrow(/não autorizado/);
    const result = api.excluirServico(admin.token, 2);
    expect(serviceRows.some(row => row[0] === 2)).toBe(false);
    expect(itemRows.some(row => row[0] === 2)).toBe(false);
    expect(() => api.desfazerExclusao(secondAdminSession.token, result.desfazer)).toThrow(/indisponível/);
    expect(api.desfazerExclusao(admin.token, result.desfazer).id).toBe(2);
    expect(serviceRows.some(row => row[0] === 2)).toBe(true);
    expect(itemRows.some(row => row[0] === 2 && row[2] === 2)).toBe(true);
    expect(recordRows).toHaveLength(3);
    expect(() => api.desfazerExclusao(admin.token, result.desfazer)).toThrow(/indisponível/);
    const expired = api.excluirServico(admin.token, 2);
    advance(10000);
    expect(() => api.desfazerExclusao(admin.token, expired.desfazer)).toThrow(/indisponível/);
  });

  it("não reutiliza o identificador de serviço removido", () => {
    const { api, rows, adminPin } = harness();
    rows[2][6] = true;
    const admin = api.entrar(1, adminPin);
    const entry = {
      tipo: "motorista", tipo_dia: "normal", data: "2026-01-08",
      itens: [{ funcao: "motorista", militar_id: 2 }],
    };
    const first = api.registrarServico(admin.token, entry);
    api.excluirServico(admin.token, first.id);
    const second = api.registrarServico(admin.token, { ...entry, data: "2026-01-12" });
    expect(second.id).toBeGreaterThan(first.id);
  });

  it("restringe cadastro, protege o administrador e revoga credenciais no desligamento", () => {
    const { api, rows, recordRows, adminPin, memberPin, control } = harness();
    const admin = api.entrar(1, adminPin);
    const member = api.entrar(2, memberPin);
    const person = {
      id: null, posto: "Sd", vinculo: "EV", guerra: "Exemplo C", situacao: "apto",
      motorista: false, na_escala: true, ativo: true, perfil: "militar", motivo: "",
    };
    expect(() => api.salvarMilitar(member.token, person)).toThrow(/não autorizado/);
    expect(() => api.salvarMilitar(admin.token, { ...person, guerra: "EXEMPLO B" })).toThrow(/já cadastrado/);
    expect(() => api.salvarMilitar(admin.token, { ...person, id: 1, ativo: false })).toThrow(/administrativa/);
    control.failBatch = true;
    expect(() => api.salvarMilitar(admin.token, person)).toThrow(/Falha simulada/);
    expect(rows).toHaveLength(3);
    control.failBatch = false;
    expect(api.salvarMilitar(admin.token, person).id).toBe(3);
    expect(recordRows).toHaveLength(2);
    const existing = { ...person, id: 2, guerra: "Exemplo B", ativo: false, motivo: "teste" };
    api.salvarMilitar(admin.token, existing);
    expect(rows[2][8]).toBe(false);
    expect(rows[2][11]).toBe("");
    expect(() => api.verificarSessao_(member.token)).toThrow(/Sessão expirada/);
    const reactivated = api.salvarMilitar(admin.token, { ...existing, ativo: true });
    expect(reactivated.exigeCodigo).toBe(true);
    expect(() => api.entrar(2, memberPin)).toThrow(/não autorizado/);
  });
});
