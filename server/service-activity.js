import { isDeepStrictEqual } from "node:util";

export function recordServiceActivity(previous, next, actorId, operation) {
  const changes = [];
  if (operation === "import") {
    changes.push({ action: "Importação ou restauração de dados", label: "" });
  } else if (previous) {
    const oldServices = new Map(previous.servicos.map(service => [service.id, service]));
    const newServices = new Map(next.servicos.map(service => [service.id, service]));
    for (const service of previous.servicos) {
      if (!newServices.has(service.id)) changes.push({ action: "Serviço excluído", service });
    }
    for (const service of next.servicos) {
      const old = oldServices.get(service.id);
      if (!old) changes.push({ action: "Serviço lançado ou restaurado", service });
      else if (!isDeepStrictEqual(old, service)) changes.push({ action: "Serviço alterado", service });
    }
  }
  if (!changes.length) return next;

  const history = [...next.historico_efetivo];
  const ids = new Set(history.map(entry => entry.id));
  let id = Date.now();
  for (const change of changes) {
    while (ids.has(id)) id += 1;
    ids.add(id);
    history.push({
      id, data_hora: new Date().toISOString(), acao: change.action,
      posto: change.service ? (change.service.tipo === "guarda" ? "Guarda" : "Motorista") : "",
      guerra: change.service?.data || change.label,
      feito_por: actorId,
    });
    id += 1;
  }
  return { ...next, historico_efetivo: history };
}
