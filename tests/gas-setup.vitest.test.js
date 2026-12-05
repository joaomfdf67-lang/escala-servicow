import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../apps-script/Setup.gs", import.meta.url), "utf8");

function harness({ active = "owner@example.invalid", effective = "owner@example.invalid", initial = {} } = {}) {
  const state = { properties: { ...initial }, created: 0, released: 0, private: false, sheets: [] };
  const protection = { setDescription() {}, removeEditors() {}, getEditors: () => [], canDomainEdit: () => false };
  const range = () => ({ setValues() {}, protect: () => protection, setDataValidation() {}, insertCheckboxes() {} });
  const sheet = name => ({
    name,
    setName(value) { this.name = value; },
    getName() { return this.name; },
    getMaxRows: () => 1000,
    getRange: range,
    setFrozenRows() {},
  });
  const builder = {
    requireValueInList() { return this; },
    setAllowInvalid() { return this; },
    build() { return {}; },
  };
  const context = {
    Session: {
      getActiveUser: () => ({ getEmail: () => active }),
      getEffectiveUser: () => ({ getEmail: () => effective }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() { state.released++; } }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => state.properties[key] || null,
      setProperties: values => Object.assign(state.properties, values),
    }) },
    SpreadsheetApp: {
      create: () => {
        state.created++;
        const first = sheet("Sheet1");
        state.sheets.push(first);
        return {
          getId: () => "synthetic-id",
          getSheets: () => [first],
          insertSheet: name => { const next = sheet(name); state.sheets.push(next); return next; },
        };
      },
      newDataValidation: () => builder,
      flush() {},
    },
    DriveApp: {
      Access: { PRIVATE: "private" }, Permission: { NONE: "none" },
      getFileById: () => ({ setSharing(access, permission) { state.private = access === "private" && permission === "none"; } }),
    },
    Utilities: { getUuid: () => "synthetic-uuid" },
  };
  const setup = runInNewContext(`${source}\nsetup`, context);
  return { setup, state };
}

describe("configuração inicial da planilha", () => {
  it("nega usuários não proprietários e identidades indisponíveis antes de criar a planilha", () => {
    for (const active of ["", "other@example.invalid"]) {
      const { setup, state } = harness({ active });
      expect(() => setup()).toThrow(/proprietário/);
      expect(state.created).toBe(0);
    }
  });

  it("cria abas privadas uma vez, conservando a configuração existente", () => {
    const { setup, state } = harness();
    setup();
    expect(state.created).toBe(1);
    expect(state.private).toBe(true);
    expect(state.sheets.map(item => item.name)).toEqual(["Militares", "Servicos", "Itens", "Trocas", "Registro", "Config"]);
    expect(state.properties.PLANILHA_ID).toBe("synthetic-id");
    expect(state.properties.PIN_PEPPER).toBeTruthy();
    setup();
    expect(state.created).toBe(1);
    expect(state.released).toBe(2);
  });

  it("recusa configuração parcial sem criar outra planilha", () => {
    const { setup, state } = harness({ initial: { PLANILHA_ID: "synthetic-id" } });
    expect(() => setup()).toThrow(/Configuração incompleta/);
    expect(state.created).toBe(0);
    expect(state.released).toBe(1);
  });
});
