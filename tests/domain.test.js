import test from "node:test";
import assert from "node:assert/strict";
import {
  countServices,
  getScaleColor,
  getHistory,
  isDayTypeCompatible,
  mergeRemoteData,
  migrateData,
  normalizeWarName,
  suggestService,
  validateData,
  validateService,
  validateSwap,
} from "../js/domain.js";

function person(id, posto, guerra, options = {}) {
  return {
    id,
    posto: posto.replace(/\s+EV$/, ""),
    vinculo: /\bEV\b/.test(posto) ? "EV" : "EP",
    guerra,
    situacao: options.situacao || "apto",
    motorista: options.motorista || false,
    na_escala: options.na_escala !== false,
    papel: options.papel || "militar",
    estado: "ativo",
    desligado_em: "",
    motivo_desligamento: "",
    codigo_salt: "",
    codigo_hash: "",
    reconhecimento_salt: "",
    reconhecimento_hash: "",
  };
}

function roster() {
  return [
    person(1, "3º Sgt", "Sargento A"),
    person(2, "3º Sgt", "Sargento B"),
    person(3, "Cb", "Cabo A"),
    person(4, "Cb", "Cabo B"),
    person(5, "Sd", "Soldado A"),
    person(6, "Sd", "Soldado B"),
    person(7, "Sd", "Soldado C"),
    person(8, "Sd", "Soldado D"),
    person(14, "Sd", "Soldado E"),
    person(15, "Sd", "Soldado F"),
    person(9, "Sd EV", "Rancho A"),
    person(10, "Sd EV", "Rancho B"),
    person(11, "Sd EV", "Rancho C"),
    person(12, "Sd EV", "Rancho D"),
    person(16, "Sd EV", "Rancho E"),
    person(17, "Sd EV", "Rancho F"),
    person(13, "Cb", "Motorista", { motorista: true }),
    person(18, "Cb", "Motorista B", { motorista: true }),
  ];
}

function completeGuardService(id, date, dayType, ids) {
  return {
    id,
    tipo: "guarda",
    data: date,
    tipo_dia: dayType,
    itens: [
      { funcao: "sgt", militar_id: ids[0] },
      { funcao: "cabo", militar_id: ids[1] },
      ...ids.slice(2, 5).map(militar_id => ({ funcao: "sd", militar_id })),
      ...ids.slice(5, 8).map(militar_id => ({ funcao: "rancho", militar_id })),
    ],
  };
}

function baseData() {
  return { versao: 3, atualizado: "2026-01-01T00:00:00.000Z", militares: roster(), servicos: [], trocas: [], historico_efetivo: [] };
}

test("migrates a legacy file without discarding roster or history", () => {
  const legacyPerson = person(1, "3º Sgt", "Sargento");
  delete legacyPerson.situacao;
  legacyPerson.hash = "legacy-password-hash";
  const legacy = { militares: [legacyPerson], servicos: [] };
  const migrated = migrateData(legacy);
  assert.equal(migrated.versao, 3);
  assert.deepEqual(migrated.trocas, []);
  assert.equal(migrated.militares[0].guerra, "Sargento");
  assert.equal(migrated.militares[0].situacao, "apto");
  assert.equal(migrated.militares[0].hash, undefined);
  assert.equal(legacy.militares[0].situacao, undefined);
});

test("imports a legacy operator as an administrator without modifying the source", () => {
  const legacy = baseData();
  legacy.militares[0].papel = "operador";
  assert.equal(validateData(legacy), true);
  const migrated = migrateData(legacy);
  assert.equal(migrated.militares[0].papel, "admin");
  assert.equal(legacy.militares[0].papel, "operador");
  assert.equal(validateData(migrated), true);
});

test("rejects duplicate war names across ranks, case, and accents", () => {
  const data = baseData();
  data.militares[0].guerra = "José";
  data.militares[1].guerra = "JOSE";
  assert.equal(validateData(data), false);
  assert.equal(normalizeWarName("  José / ExemploSinteticoA "), "jose exemplosinteticoa");
});

test("remote roster refresh preserves local services and personnel settings", () => {
  const local = baseData();
  local.servicos.push(completeGuardService(1, "2027-02-01", "normal", [1, 3, 5, 6, 7, 9, 10, 11]));
  local.militares[0].papel = "admin";
  local.militares[0].codigo_salt = "0123456789abcdef0123456789abcdef";
  local.militares[0].codigo_hash = "a".repeat(64);
  local.militares[0].situacao = "baixa";
  local.militares.push(person(99, "Sd", "Registro local", { na_escala: false }));

  const remote = baseData();
  remote.militares[0].guerra = "Nome de guerra atualizado";
  remote.militares.push(person(98, "Sd EV", "Novo registro"));
  const merged = mergeRemoteData(local, remote);

  const updated = merged.militares.find(candidate => candidate.id === 1);
  assert.equal(updated.guerra, "Nome de guerra atualizado");
  assert.equal(updated.papel, "admin");
  assert.equal(updated.codigo_hash, "a".repeat(64));
  assert.equal(updated.situacao, "baixa");
  assert.deepEqual(merged.servicos, local.servicos);
  assert.ok(merged.militares.some(candidate => candidate.id === 98));
  assert.ok(merged.militares.some(candidate => candidate.id === 99));
  assert.equal(validateData(merged), true);
});

test("guard suggestion fills eight positions and leaves drivers to their own roster", () => {
  const data = baseData();
  data.servicos.push(completeGuardService(1, "2027-01-20", "normal", [1, 3, 5, 6, 7, 9, 10, 11]));
  const suggestion = suggestService(data, { type: "guarda", date: "2027-01-22", dayType: "normal" });
  const assigned = Object.values(suggestion.assignments).flat();
  assert.equal(suggestion.complete, true);
  assert.equal(assigned.length, 8);
  assert.equal(new Set(assigned).size, 8);
  assert.equal(suggestion.assignments.sgt[0], 2);
  assert.equal(suggestion.assignments.cabo[0], 4);
  assert.equal(suggestion.assignments.motorista, undefined);
  assert.ok(suggestion.assignments.sd.every(id => [8, 14, 15].includes(id)));
  assert.ok(suggestion.assignments.rancho.every(id => [12, 16, 17].includes(id)));

  const driverSuggestion = suggestService(data, { type: "motorista", date: "2027-01-22", dayType: "normal" });
  assert.deepEqual(driverSuggestion.assignments.motorista, [13, 18].slice(0, 1));
  assert.equal(driverSuggestion.complete, true);
});

test("red-day suggestions group weekends and holidays, while weekdays prioritize black counts", () => {
  const data = baseData();
  data.servicos.push(
    ...["2027-01-04", "2027-01-06", "2027-01-08", "2027-01-11"].map((date, index) => ({
      id: index + 1,
      tipo: "guarda",
      data: date,
      tipo_dia: "normal",
      itens: [{ funcao: "sgt", militar_id: 1 }],
    })),
    { id: 8, tipo: "guarda", data: "2027-01-12", tipo_dia: "feriado", itens: [{ funcao: "sgt", militar_id: 2 }] },
  );
  const redSuggestion = suggestService(data, { type: "guarda", date: "2027-01-24", dayType: "fim_de_semana" });
  const blackSuggestion = suggestService(data, { type: "guarda", date: "2027-01-25", dayType: "normal" });
  assert.equal(redSuggestion.assignments.sgt[0], 1);
  assert.equal(blackSuggestion.assignments.sgt[0], 2);
  assert.equal(getScaleColor("2027-01-10", "normal"), "vermelha");
  assert.equal(isDayTypeCompatible("2027-01-24", "normal"), false);
  assert.equal(isDayTypeCompatible("2027-01-24", "feriado"), true);
  assert.ok((countServices(data, "guarda").get(1)?.total || 0) > (countServices(data, "guarda").get(2)?.total || 0));
  assert.equal(countServices(data, "guarda").get(2)?.vermelha, 1);
  assert.equal(countServices(data, "guarda").get(1)?.preta, 4);
});

test("guard records contain no driver and driver records count separately", () => {
  const data = baseData();
  const suggestion = suggestService(data, { type: "guarda", date: "2027-02-01", dayType: "normal" });
  const items = Object.entries(suggestion.assignments).flatMap(([funcao, ids]) => ids.map(militar_id => ({ funcao, militar_id })));
  const service = { id: 1, tipo: "guarda", data: "2027-02-01", tipo_dia: "normal", itens: items };
  assert.deepEqual(validateService(data, service), { ok: true });
  assert.equal(validateService(data, {
    ...service,
    itens: items.map(item => item.funcao === "cabo" ? { ...item, militar_id: 13 } : item),
  }).reason, "ineligible");
  const driver = { id: 2, tipo: "motorista", data: "2027-02-01", tipo_dia: "normal", itens: [{ funcao: "motorista", militar_id: 13 }] };
  assert.deepEqual(validateService(data, driver), { ok: true });
  const countsData = { ...data, servicos: [service, driver] };
  assert.equal(countServices(countsData, "motorista").get(13)?.total, 1);
  assert.equal(countServices(countsData, "guarda").get(13), undefined);
});

test("legacy standalone driver services count only toward the driver rotation", () => {
  const data = baseData();
  data.servicos.push({
    id: 1,
    tipo: "motorista",
    data: "2027-01-21",
    tipo_dia: "feriado",
    itens: [{ funcao: "motorista", militar_id: 18 }],
  });
  assert.equal(countServices(data, "guarda").get(18), undefined);
  assert.equal(countServices(data, "motorista").get(18)?.total, 1);
});

test("history classifies a weekend as red even if an old record marked it normal", () => {
  const data = baseData();
  data.servicos.push({
    id: 1,
    tipo: "guarda",
    data: "2027-01-10",
    tipo_dia: "normal",
    itens: [{ funcao: "sgt", militar_id: 1 }],
  });
  const history = getHistory(data, 1, "2027-01-11");
  assert.equal(history.preta, 0);
  assert.equal(history.vermelha, 1);
});

test("suggestion leaves a role blank rather than violating the minimum interval", () => {
  const data = baseData();
  data.servicos.push(completeGuardService(1, "2027-01-20", "normal", [1, 3, 5, 6, 7, 9, 10, 11]));
  data.militares = data.militares.filter(person => person.id !== 2);
  const suggestion = suggestService(data, { type: "guarda", date: "2027-01-22", dayType: "normal" });
  assert.equal(suggestion.complete, false);
  assert.deepEqual(suggestion.assignments.sgt, []);
  assert.ok(suggestion.missing.some(item => item.function === "sgt"));
});

test("new services require full composition, eligibility, and no duplicates", () => {
  const data = baseData();
  const suggestion = suggestService(data, { type: "guarda", date: "2027-02-01", dayType: "normal" });
  const items = Object.entries(suggestion.assignments).flatMap(([funcao, ids]) => ids.map(militar_id => ({ funcao, militar_id })));
  const service = { id: 1, tipo: "guarda", data: "2027-02-01", tipo_dia: "normal", itens: items };
  assert.deepEqual(validateService(data, service), { ok: true });
  assert.equal(validateService(data, { ...service, itens: items.slice(1) }).reason, "incomplete");
  assert.equal(validateService(data, { ...service, data: "2027-02-30" }).reason, "invalid");
  assert.equal(validateService(data, { ...service, data: "2027-02-06" }).reason, "invalid-day-type");
  assert.equal(suggestService(data, { type: "guarda", date: "2027-02-06", dayType: "normal" }).reason, "invalid-day-type");
  data.militares.find(candidate => candidate.id === items[0].militar_id).situacao = "baixa";
  assert.equal(validateService(data, service).reason, "ineligible");
});

test("swap eligibility prevents the wrong role and duplicate assignment", () => {
  const data = baseData();
  const service = completeGuardService(1, "2027-02-01", "normal", [1, 3, 5, 6, 7, 9, 10, 11]);
  data.servicos.push(service);
  assert.equal(validateSwap(data, service, 0, 3).reason, "ineligible");
  assert.equal(validateSwap(data, service, 2, 6).reason, "already-on-service");
  assert.deepEqual(validateSwap(data, service, 0, 3), { ok: false, reason: "ineligible" });
});

test("manual assignments and swaps enforce the minimum interval", () => {
  const data = baseData();
  data.servicos.push({
    id: 1,
    tipo: "guarda",
    data: "2027-01-30",
    tipo_dia: "normal",
    itens: [{ funcao: "sgt", militar_id: 1 }],
  });
  const newGuard = completeGuardService(2, "2027-02-01", "normal", [1, 3, 5, 6, 7, 9, 10, 11]);
  assert.equal(validateService(data, newGuard).reason, "interval");
  assert.deepEqual(validateService(data, { ...newGuard, data: "2027-02-02" }), { ok: true });

  const target = {
    id: 3,
    tipo: "guarda",
    data: "2027-02-01",
    tipo_dia: "normal",
    itens: [{ funcao: "sgt", militar_id: 2 }],
  };
  data.servicos.push(target);
  assert.equal(validateSwap(data, target, 0, 1).reason, "interval");
});

test("historical services remain valid after current situation changes", () => {
  const data = baseData();
  data.servicos.push(completeGuardService(1, "2027-02-01", "normal", [1, 3, 5, 6, 7, 9, 10, 11]));
  data.militares.find(candidate => candidate.id === 1).situacao = "baixa";
  data.militares.find(candidate => candidate.id === 3).motorista = true;
  assert.equal(validateData(data), true);
  assert.equal(getHistory(data, 1, "2027-02-02").total, 1);
});
