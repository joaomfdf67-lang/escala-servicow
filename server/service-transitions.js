import { isDeepStrictEqual } from "node:util";
import { validateService, validateSwap } from "../js/domain.js";

export function validateServiceChanges(previous, next, actorId, restorableService = null) {
  const previousServices = new Map(previous.servicos.map(service => [service.id, service]));
  const nextServices = new Map(next.servicos.map(service => [service.id, service]));
  const added = next.servicos.filter(service => !previousServices.has(service.id));
  const removed = previous.servicos.filter(service => !nextServices.has(service.id));
  const changed = next.servicos
    .filter(service => previousServices.has(service.id) && !isDeepStrictEqual(service, previousServices.get(service.id)));
  const unchangedHistory = previous.trocas.every((swap, index) => isDeepStrictEqual(swap, next.trocas[index]));
  if (!unchangedHistory) return false;
  const addedSwaps = next.trocas.slice(previous.trocas.length);
  if (removed.length > 1 || (removed.length && !isDeepStrictEqual(previous.militares, next.militares))) return false;
  if (added.length) {
    if (added.length !== 1 || removed.length || changed.length || addedSwaps.length ||
        !isDeepStrictEqual(previous.militares, next.militares)) return false;
    return isDeepStrictEqual(added[0], restorableService) || validateService(previous, added[0]).ok;
  }
  if (!changed.length) return addedSwaps.length === 0;
  if (changed.length !== 1 || removed.length || addedSwaps.length !== 1 ||
      !isDeepStrictEqual(previous.militares, next.militares)) {
    return false;
  }

  const service = changed[0];
  const original = previousServices.get(service.id);
  if (!isDeepStrictEqual({ ...service, itens: original.itens }, original) ||
      service.itens.length !== original.itens.length) return false;
  const indexes = service.itens.flatMap((item, index) =>
    isDeepStrictEqual(item, original.itens[index]) ? [] : [index]);
  if (indexes.length !== 1) return false;
  const index = indexes[0];
  const before = original.itens[index];
  const after = service.itens[index];
  if (!isDeepStrictEqual({ ...after, militar_id: before.militar_id }, before)) return false;

  const swap = addedSwaps[0];
  if (swap.servico_id !== original.id || swap.militar_saiu !== before.militar_id ||
      swap.militar_entrou !== after.militar_id || swap.registrado_por !== actorId ||
      typeof swap.data_hora !== "string" || !Number.isFinite(Date.parse(swap.data_hora))) return false;
  return validateSwap(previous, original, index, after.militar_id).ok;
}
