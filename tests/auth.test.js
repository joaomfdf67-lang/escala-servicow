import assert from "node:assert/strict";
import test from "node:test";
import { findPersonByUsername, loginNameForPersonnel, normalizeLoginName } from "../js/auth.js";

test("builds a login from the war name without rank or accents", () => {
  assert.equal(loginNameForPersonnel({ guerra: "Álvaro da Silva" }), "grafex.alvaro.da.silva");
  assert.equal(normalizeLoginName(" GRAFEX. Álvaro da Silva "), "grafex.alvaro.da.silva");
  assert.equal(loginNameForPersonnel({ guerra: "" }), "");
});

test("only resolves a unique active roster member", () => {
  const data = {
    militares: [
      { id: 1, guerra: "Ferreira", estado: "ativo" },
      { id: 2, guerra: "Lima", estado: "desligado" },
    ],
  };
  assert.equal(findPersonByUsername(data, "grafex.ferreira"), data.militares[0]);
  assert.equal(findPersonByUsername(data, "grafex.lima"), null);
  assert.equal(findPersonByUsername(data, "grafex.desconhecido"), null);
});

test("rejects ambiguous normalized usernames", () => {
  const data = {
    militares: [
      { id: 1, guerra: "Ana Maria", estado: "ativo" },
      { id: 2, guerra: "Ana-Maria", estado: "ativo" },
    ],
  };
  assert.equal(findPersonByUsername(data, "grafex.ana.maria"), null);
});
