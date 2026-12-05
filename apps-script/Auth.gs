const ITERACOES_PIN_ = 4000;
const INATIVIDADE_SEGUNDOS_ = 1800;
const SESSAO_MAXIMA_MS_ = 12 * 60 * 60 * 1000;

function base64_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
}

function senhaHash_(pin, sal) {
  const pepper = PropertiesService.getScriptProperties().getProperty("PIN_PEPPER");
  if (!pepper || !sal) throw new Error("Configuração de autenticação incompleta.");
  let valor = `pin:${sal}:${pin}`;
  for (let indice = 0; indice < ITERACOES_PIN_; indice++) {
    valor = base64_(Utilities.computeHmacSha256Signature(valor, pepper));
  }
  return valor;
}

function compararConstante_(primeiro, segundo) {
  if (typeof primeiro !== "string" || typeof segundo !== "string") return false;
  let diferenca = primeiro.length ^ segundo.length;
  const tamanho = Math.max(primeiro.length, segundo.length);
  for (let indice = 0; indice < tamanho; indice++) {
    diferenca |= (primeiro.charCodeAt(indice) || 0) ^ (segundo.charCodeAt(indice) || 0);
  }
  return diferenca === 0;
}

function pinForte_(pin) {
  if (typeof pin !== "string" || !/^\d{4}$/.test(pin)) return false;
  const digitos = [...pin].map(Number);
  const passo = digitos[1] - digitos[0];
  return !(Math.abs(passo) <= 2 && digitos.every((digito, indice) => indice === 0 || digito - digitos[indice - 1] === passo));
}

function chaveSessao_(token) {
  return `sessao:${base64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token))}`;
}

function novaSessao_(militar) {
  const pepper = PropertiesService.getScriptProperties().getProperty("PIN_PEPPER");
  if (!pepper) throw new Error("Configuração de autenticação incompleta.");
  const aleatorio = Array.from({ length: 3 }, () => Utilities.getUuid()).join("");
  const token = base64_(Utilities.computeHmacSha256Signature(`sessao:${aleatorio}`, pepper));
  const sessao = {
    militarId: militar.id,
    marca: chaveSessao_(militar.pin_hash),
    limite: Date.now() + SESSAO_MAXIMA_MS_,
  };
  CacheService.getScriptCache().put(chaveSessao_(token), JSON.stringify(sessao), INATIVIDADE_SEGUNDOS_);
  return token;
}

function verificarSessaoSemLock_(token, perfil) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error("Sessão expirada.");
  const cache = CacheService.getScriptCache();
  const chave = chaveSessao_(token);
  const salvo = cache.get(chave);
  if (!salvo) throw new Error("Sessão expirada.");
  const sessao = JSON.parse(salvo);
  if (!Number.isFinite(sessao.limite) || Date.now() >= sessao.limite) {
    cache.remove(chave);
    throw new Error("Sessão expirada.");
  }
  const militar = militares_().linhas.find(linha => linha.dados.id === sessao.militarId)?.dados;
  if (!militar || militar.ativo !== true || !["militar", "admin"].includes(militar.perfil) ||
      typeof militar.pin_hash !== "string" || !militar.pin_hash ||
      !compararConstante_(sessao.marca, chaveSessao_(militar.pin_hash))) {
    cache.remove(chave);
    throw new Error("Sessão expirada.");
  }
  if (perfil && militar.perfil !== perfil) throw new Error("Acesso não autorizado.");
  cache.put(chave, salvo, Math.min(INATIVIDADE_SEGUNDOS_, Math.max(1, Math.ceil((sessao.limite - Date.now()) / 1000))));
  return militar;
}

function verificarSessao_(token, perfil) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return verificarSessaoSemLock_(token, perfil);
  } finally {
    lock.releaseLock();
  }
}

function candidatos() {
  return militares_().linhas
    .map(linha => linha.dados)
    .filter(militar => militar.ativo === true && ["militar", "admin"].includes(militar.perfil))
    .map(militar => ({ id: militar.id, posto: militar.posto, nome: militar.nome_de_guerra }));
}

function entrar(id, pin) {
  if (!Number.isSafeInteger(id) || id < 1 || typeof pin !== "string" || !/^\d{4}$/.test(pin)) {
    throw new Error("Acesso não autorizado.");
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const { folha, linhas } = militares_();
    const linha = linhas.find(item => item.dados.id === id);
    if (!linha || linha.dados.ativo !== true || !["militar", "admin"].includes(linha.dados.perfil)) {
      throw new Error("Acesso não autorizado.");
    }
    const militar = linha.dados;
    if (Number(militar.bloqueado_ate) > Date.now()) throw new Error("Acesso temporariamente bloqueado.");
    if (!militar.pin_hash || !militar.pin_sal || !compararConstante_(senhaHash_(pin, militar.pin_sal), militar.pin_hash)) {
      const tentativas = Math.max(0, Number(militar.tentativas) || 0) + 1;
      const bloqueadoAte = tentativas >= 5 ? Date.now() + 5 * 60 * 1000 : 0;
      folha.getRange(linha.numero, 14, 1, 2).setValues([[tentativas >= 5 ? 0 : tentativas, bloqueadoAte]]);
      throw new Error("Acesso não autorizado.");
    }
    folha.getRange(linha.numero, 14, 1, 2).setValues([[0, 0]]);
    return { token: novaSessao_(militar), perfil: militar.perfil, id: militar.id };
  } finally {
    lock.releaseLock();
  }
}

function sair(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    verificarSessaoSemLock_(token);
    CacheService.getScriptCache().remove(chaveSessao_(token));
  } finally {
    lock.releaseLock();
  }
}
