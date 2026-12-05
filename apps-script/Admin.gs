function dadosAleatorios_(finalidade) {
  const pepper = PropertiesService.getScriptProperties().getProperty("PIN_PEPPER");
  if (!pepper) throw new Error("Configuração de autenticação incompleta.");
  const aleatorio = Array.from({ length: 3 }, () => Utilities.getUuid()).join("");
  return Utilities.computeHmacSha256Signature(`${finalidade}:${aleatorio}`, pepper);
}

function novoCodigo_() {
  for (let tentativa = 0; tentativa < 100; tentativa++) {
    const bytes = dadosAleatorios_("codigo");
    const valor = ((bytes[0] & 255) << 8) | (bytes[1] & 255);
    if (valor >= 60000) continue;
    const codigo = String(valor % 10000).padStart(4, "0");
    if (pinForte_(codigo)) return codigo;
  }
  throw new Error("Não foi possível gerar um código seguro.");
}

function credencialNova_() {
  const codigo = novoCodigo_();
  const sal = base64_(dadosAleatorios_("sal"));
  return { codigo, sal, hash: senhaHash_(codigo, sal) };
}

function criarAdministrador(nome) {
  exigirProprietario_();
  if (typeof nome !== "string" || !nome.trim() || nome.length > 80 || /^[=+\-@]/.test(nome.trim())) {
    throw new Error("Nome de guerra inválido.");
  }
  const normalizado = normalizeWarName(nome);
  if (!normalizado) throw new Error("Nome de guerra inválido.");
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const { folha, linhas } = militares_();
    if (linhas.some(linha => linha.dados.ativo === true && linha.dados.perfil === "admin")) {
      throw new Error("Já existe administrador ativo.");
    }
    if (linhas.some(linha => normalizeWarName(linha.dados.nome_de_guerra) === normalizado)) {
      throw new Error("Nome de guerra já cadastrado.");
    }
    const ids = linhas.map(linha => linha.dados.id);
    if (ids.some(id => !Number.isSafeInteger(id) || id < 1)) throw new Error("Identificadores inválidos na planilha.");
    const id = Math.max(0, ...ids) + 1;
    if (!Number.isSafeInteger(id)) throw new Error("Não há identificador disponível.");
    const credencial = credencialNova_();
    const proximaLinha = folha.getLastRow() + 1;
    if (proximaLinha > folha.getMaxRows()) throw new Error("A planilha não tem linhas disponíveis.");
    folha.getRange(proximaLinha, 1, 1, ESQUEMA_PLANILHA_.Militares.length).setValues([[
      id, "Sd", "EP", nome.trim(), normalizado, "apto", false, true, true, "", "",
      credencial.hash, credencial.sal, 0, 0, "admin",
    ]]);
    SpreadsheetApp.flush();
    return { id, codigo: credencial.codigo };
  } finally {
    lock.releaseLock();
  }
}

function resetarAdmin() {
  exigirProprietario_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const { folha, linhas } = militares_();
    const administradores = linhas.filter(linha => linha.dados.ativo === true && linha.dados.perfil === "admin");
    if (administradores.length !== 1) throw new Error("É necessário exatamente um administrador ativo para esta recuperação.");
    const linha = administradores[0];
    const credencial = credencialNova_();
    folha.getRange(linha.numero, 12, 1, 4).setValues([[credencial.hash, credencial.sal, 0, 0]]);
    SpreadsheetApp.flush();
    return { id: linha.dados.id, codigo: credencial.codigo };
  } finally {
    lock.releaseLock();
  }
}

function gerarCodigos(token, ids) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const administrador = verificarSessaoSemLock_(token, "admin");
    if (!Array.isArray(ids) || !ids.length || ids.length > 250 ||
        ids.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(ids).size !== ids.length) {
      throw new Error("Lista de militares inválida.");
    }
    if (ids.includes(administrador.id)) throw new Error("Altere seu próprio código pela opção apropriada.");
    const { folha, linhas } = militares_();
    const selecionados = ids.map(id => linhas.find(linha => linha.dados.id === id));
    if (selecionados.some(linha => !linha || linha.dados.ativo !== true)) {
      throw new Error("Militar indisponível.");
    }
    const credenciais = selecionados.map(linha => ({ linha, ...credencialNova_() }));
    const inicio = Math.min(...credenciais.map(item => item.linha.numero));
    const fim = Math.max(...credenciais.map(item => item.linha.numero));
    const bloco = folha.getRange(inicio, 12, fim - inicio + 1, 4).getValues();
    for (const item of credenciais) bloco[item.linha.numero - inicio] = [item.hash, item.sal, 0, 0];
    folha.getRange(inicio, 12, bloco.length, 4).setValues(bloco);
    SpreadsheetApp.flush();
    return credenciais.map(item => ({ id: item.linha.dados.id, codigo: item.codigo }));
  } finally {
    lock.releaseLock();
  }
}

function desbloquearMilitar(token, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    verificarSessaoSemLock_(token, "admin");
    if (!Number.isSafeInteger(id) || id < 1) throw new Error("Militar inválido.");
    const { folha, linhas } = militares_();
    const linha = linhas.find(item => item.dados.id === id && item.dados.ativo === true);
    if (!linha) throw new Error("Militar indisponível.");
    folha.getRange(linha.numero, 14, 1, 2).setValues([[0, 0]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function alterarCodigo(token, atual, novo) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const usuario = verificarSessaoSemLock_(token);
    if (typeof atual !== "string" || !/^\d{4}$/.test(atual) || !pinForte_(novo)) {
      throw new Error("Código inválido ou fraco.");
    }
    const { folha, linhas } = militares_();
    const linha = linhas.find(item => item.dados.id === usuario.id);
    if (!linha) throw new Error("Militar indisponível.");
    if (Number(usuario.bloqueado_ate) > Date.now()) throw new Error("Acesso temporariamente bloqueado.");
    if (!compararConstante_(senhaHash_(atual, usuario.pin_sal), usuario.pin_hash)) {
      const tentativas = Math.max(0, Number(usuario.tentativas) || 0) + 1;
      const bloqueadoAte = tentativas >= 5 ? Date.now() + 5 * 60 * 1000 : 0;
      folha.getRange(linha.numero, 14, 1, 2).setValues([[tentativas >= 5 ? 0 : tentativas, bloqueadoAte]]);
      throw new Error("Acesso não autorizado.");
    }
    const sal = base64_(dadosAleatorios_("sal"));
    const hash = senhaHash_(novo, sal);
    folha.getRange(linha.numero, 12, 1, 4).setValues([[hash, sal, 0, 0]]);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function salvarMilitar(token, entrada) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const administrador = verificarSessaoSemLock_(token, "admin");
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada) ||
        !(entrada.id === null || (Number.isSafeInteger(entrada.id) && entrada.id > 0)) ||
        !["3º Sgt", "Cb", "Sd"].includes(entrada.posto) ||
        !["EP", "EV"].includes(entrada.vinculo) ||
        typeof entrada.guerra !== "string" || entrada.guerra.length > 80 ||
        !normalizeWarName(entrada.guerra) ||
        !["apto", "dispensa", "baixa", "ferias", "missao"].includes(entrada.situacao) ||
        typeof entrada.motorista !== "boolean" || typeof entrada.na_escala !== "boolean" ||
        typeof entrada.ativo !== "boolean" || !["militar", "admin"].includes(entrada.perfil) ||
        typeof entrada.motivo !== "string" || entrada.motivo.length > 500) {
      throw new Error("Dados do militar inválidos.");
    }
    if (entrada.id === administrador.id && (!entrada.ativo || entrada.perfil !== "admin" ||
        normalizeWarName(entrada.guerra) !== normalizeWarName(administrador.nome_de_guerra))) {
      throw new Error("A conta administrativa conectada deve permanecer ativa e identificada.");
    }
    const { linhas } = militares_();
    const normalizado = normalizeWarName(entrada.guerra);
    if (linhas.some(linha => linha.dados.id !== entrada.id &&
        normalizeWarName(linha.dados.nome_de_guerra) === normalizado)) {
      throw new Error("Nome de guerra já cadastrado.");
    }
    const atual = entrada.id === null ? null : linhas.find(linha => linha.dados.id === entrada.id);
    if (entrada.id !== null && !atual) throw new Error("Militar não encontrado.");
    if (entrada.id === null && !entrada.ativo) throw new Error("Novo militar deve estar ativo.");
    const ids = linhas.map(linha => linha.dados.id);
    if (ids.some(id => !Number.isSafeInteger(id) || id < 1)) throw new Error("Identificadores inválidos na planilha.");
    const id = atual ? entrada.id : Math.max(0, ...ids) + 1;
    if (!Number.isSafeInteger(id)) throw new Error("Não há identificador disponível.");
    const manterCodigo = atual && atual.dados.ativo === true && entrada.ativo;
    const valores = [
      id, entrada.posto, entrada.vinculo, entrada.guerra.trim(), normalizado, entrada.situacao,
      entrada.motorista, entrada.na_escala, entrada.ativo,
      entrada.ativo ? "" : (atual?.dados.desligado_em || new Date().toISOString()),
      entrada.ativo ? "" : entrada.motivo,
      manterCodigo ? atual.dados.pin_hash : "", manterCodigo ? atual.dados.pin_sal : "", 0, 0,
      entrada.perfil,
    ];
    const alteracao = atual ? {
      updateCells: {
        start: { sheetId: planilha_().getSheetByName("Militares").getSheetId(), rowIndex: atual.numero - 1, columnIndex: 0 },
        rows: [{ values: valores.map(celula_) }], fields: "userEnteredValue",
      },
    } : acrescentarLinhas_("Militares", [valores]);
    const requests = [
      alteracao,
      acrescentarLinhas_("Registro", [[new Date().toISOString(), administrador.id, atual ? "alterar militar" : "incluir militar", `Militar ${id}`]]),
    ];
    Sheets.Spreadsheets.batchUpdate({ requests }, planilha_().getId());
    return { id, exigeCodigo: !manterCodigo };
  } finally {
    lock.releaseLock();
  }
}
