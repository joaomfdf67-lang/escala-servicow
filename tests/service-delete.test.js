import assert from "node:assert/strict";
import { test } from "node:test";
import { validateServiceChanges } from "../server/service-transitions.js";

test("normal deletion permits one service only and does not change personnel", () => {
  const previous = {
    militares: [{ id: 1 }],
    servicos: [{ id: 1 }, { id: 2 }],
    trocas: [],
  };
  const single = { ...previous, servicos: [previous.servicos[0]] };
  assert.equal(validateServiceChanges(previous, single, 1), true);
  assert.equal(validateServiceChanges(previous, { ...single, servicos: [] }, 1), false);
  assert.equal(validateServiceChanges(previous, { ...single, militares: [{ id: 2 }] }, 1), false);
});
