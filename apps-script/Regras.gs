function dadosDominio_() {
  const militares = militares_().linhas.map(({ dados }) => ({
    id: dados.id, posto: dados.posto, vinculo: dados.vinculo, guerra: dados.nome_de_guerra,
    situacao: dados.situacao, motorista: dados.motorista, na_escala: dados.na_escala,
    estado: dados.ativo === true ? "ativo" : "desligado", papel: dados.perfil,
  }));
  const itens = registros_("Itens");
  const servicos = registros_("Servicos").map(servico => ({
    id: servico.id, data: dataIso_(servico.data), tipo: servico.tipo, tipo_dia: servico.tipo_dia,
    itens: itens.filter(item => item.servico_id === servico.id)
      .map(item => ({ funcao: item.funcao, militar_id: item.militar_id })),
  }));
  if (militares.some(pessoa => !Number.isSafeInteger(pessoa.id) || pessoa.id < 1) ||
      servicos.some(servico => !Number.isSafeInteger(servico.id) || servico.id < 1 || !parseIsoDate(servico.data)) ||
      new Set(militares.map(pessoa => pessoa.id)).size !== militares.length ||
      new Set(servicos.map(servico => servico.id)).size !== servicos.length ||
      itens.some(item => !servicos.some(servico => servico.id === item.servico_id) ||
        !militares.some(pessoa => pessoa.id === item.militar_id))) {
    throw new Error("Dados operacionais inválidos na planilha.");
  }
  return { militares, servicos };
}

function celula_(valor) {
  if (typeof valor === "string") return { userEnteredValue: { stringValue: valor } };
  if (typeof valor === "number" && Number.isFinite(valor)) return { userEnteredValue: { numberValue: valor } };
  if (typeof valor === "boolean") return { userEnteredValue: { boolValue: valor } };
  throw new Error("Valor inválido para a planilha.");
}

function acrescentarLinhas_(nome, linhas) {
  const folha = planilha_().getSheetByName(nome);
  if (!folha) throw new Error("Aba necessária não encontrada.");
  return {
    appendCells: {
      sheetId: folha.getSheetId(),
      rows: linhas.map(linha => ({ values: linha.map(celula_) })),
      fields: "userEnteredValue",
    },
  };
}

function atualizarCelula_(nome, numeroLinha, coluna, valor) {
  const folha = planilha_().getSheetByName(nome);
  if (!folha) throw new Error("Aba necessária não encontrada.");
  return {
    updateCells: {
      start: { sheetId: folha.getSheetId(), rowIndex: numeroLinha - 1, columnIndex: coluna - 1 },
      rows: [{ values: [celula_(valor)] }],
      fields: "userEnteredValue",
    },
  };
}

function excluirLinha_(nome, numeroLinha) {
  const folha = planilha_().getSheetByName(nome);
  if (!folha) throw new Error("Aba necessária não encontrada.");
  return {
    deleteDimension: {
      range: { sheetId: folha.getSheetId(), dimension: "ROWS", startIndex: numeroLinha - 1, endIndex: numeroLinha },
    },
  };
}

function registrarServico(token, entrada) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const administrador = verificarSessaoSemLock_(token, "admin");
    if (!entrada || typeof entrada !== "object" || Array.isArray(entrada) ||
        typeof entrada.data !== "string" || typeof entrada.tipo !== "string" ||
        typeof entrada.tipo_dia !== "string" || !Array.isArray(entrada.itens) ||
        entrada.itens.some(item => !item || typeof item.funcao !== "string" ||
          !Number.isSafeInteger(item.militar_id) || item.militar_id < 1)) {
      throw new Error("Dados do serviço inválidos.");
    }
    const dados = dadosDominio_();
    const propriedades = PropertiesService.getScriptProperties();
    const contador = propriedades.getProperty("ULTIMO_SERVICO_ID");
    const ultimoId = contador === null ? 0 : Number(contador);
    if (!Number.isSafeInteger(ultimoId) || ultimoId < 0) throw new Error("Contador de serviço inválido.");
    const proximoId = Math.max(ultimoId, ...dados.servicos.map(servico => servico.id)) + 1;
    if (!Number.isSafeInteger(proximoId)) throw new Error("Não há identificador disponível.");
    const servico = {
      id: proximoId, data: entrada.data, tipo: entrada.tipo, tipo_dia: entrada.tipo_dia,
      itens: entrada.itens.map(item => ({ funcao: item.funcao, militar_id: item.militar_id })),
    };
    const validacao = validateService(dados, servico);
    if (!validacao.ok) throw new Error(`Serviço recusado: ${validacao.reason}.`);
    propriedades.setProperty("ULTIMO_SERVICO_ID", String(proximoId));
    const requests = [
      acrescentarLinhas_("Servicos", [[servico.id, servico.data, servico.tipo, servico.tipo_dia]]),
      acrescentarLinhas_("Itens", servico.itens.map(item => [servico.id, item.funcao, item.militar_id])),
      acrescentarLinhas_("Registro", [[new Date().toISOString(), administrador.id, "lançar serviço", `Serviço ${servico.id}`]]),
    ];
    Sheets.Spreadsheets.batchUpdate({ requests }, planilha_().getId());
    return servico;
  } finally {
    lock.releaseLock();
  }
}

function trocarMilitar(token, servicoId, indice, entrandoId, motivo) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const administrador = verificarSessaoSemLock_(token, "admin");
    if (!Number.isSafeInteger(servicoId) || servicoId < 1 || !Number.isSafeInteger(indice) || indice < 0 ||
        !Number.isSafeInteger(entrandoId) || entrandoId < 1 || typeof motivo !== "string" || motivo.length > 500) {
      throw new Error("Dados da troca inválidos.");
    }
    const dados = dadosDominio_();
    const servico = dados.servicos.find(item => item.id === servicoId);
    const validacao = validateSwap(dados, servico, indice, entrandoId);
    if (!validacao.ok) throw new Error(`Troca recusada: ${validacao.reason}.`);
    const linha = linhasRegistros_("Itens").filter(item => item.dados.servico_id === servicoId)[indice];
    if (!linha || linha.dados.militar_id !== validacao.leavingId) throw new Error("Itens do serviço inconsistentes.");
    const agora = new Date().toISOString();
    const requests = [
      atualizarCelula_("Itens", linha.numero, 3, entrandoId),
      acrescentarLinhas_("Trocas", [[agora, servicoId, validacao.leavingId, entrandoId, administrador.id, motivo]]),
      acrescentarLinhas_("Registro", [[agora, administrador.id, "trocar militar", `Serviço ${servicoId}`]]),
    ];
    Sheets.Spreadsheets.batchUpdate({ requests }, planilha_().getId());
    return { servicoId, saiu: validacao.leavingId, entrou: entrandoId };
  } finally {
    lock.releaseLock();
  }
}

function chaveDesfazer_(token) {
  return `desfazer:${base64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token))}`;
}

function excluirServico(token, servicoId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const administrador = verificarSessaoSemLock_(token, "admin");
    if (!Number.isSafeInteger(servicoId) || servicoId < 1) throw new Error("Serviço inválido.");
    const dados = dadosDominio_();
    const servico = dados.servicos.find(item => item.id === servicoId);
    const linha = linhasRegistros_("Servicos").find(item => item.dados.id === servicoId);
    if (!servico || !linha) throw new Error("Serviço não encontrado.");
    const itens = linhasRegistros_("Itens").filter(item => item.dados.servico_id === servicoId);
    const desfazer = base64_(dadosAleatorios_("desfazer"));
    const chave = chaveDesfazer_(desfazer);
    const cache = CacheService.getScriptCache();
    cache.put(chave, JSON.stringify({
      servico, administrador: administrador.id, sessao: chaveSessao_(token), limite: Date.now() + 10000,
    }), 10);
    const requests = itens.sort((a, b) => b.numero - a.numero).map(item => excluirLinha_("Itens", item.numero));
    requests.push(excluirLinha_("Servicos", linha.numero));
    requests.push(acrescentarLinhas_("Registro", [[new Date().toISOString(), administrador.id, "excluir serviço", `Serviço ${servicoId}`]]));
    try {
      Sheets.Spreadsheets.batchUpdate({ requests }, planilha_().getId());
    } catch (erro) {
      cache.remove(chave);
      throw erro;
    }
    return { desfazer };
  } finally {
    lock.releaseLock();
  }
}

function desfazerExclusao(token, desfazer) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const administrador = verificarSessaoSemLock_(token, "admin");
    if (typeof desfazer !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(desfazer)) throw new Error("Desfazer indisponível.");
    const cache = CacheService.getScriptCache();
    const chave = chaveDesfazer_(desfazer);
    const salvo = cache.get(chave);
    if (!salvo) throw new Error("Desfazer indisponível.");
    const registro = JSON.parse(salvo);
    if (registro.administrador !== administrador.id || registro.sessao !== chaveSessao_(token) ||
        !Number.isFinite(registro.limite) || Date.now() >= registro.limite) throw new Error("Desfazer indisponível.");
    const dados = dadosDominio_();
    const servico = registro.servico;
    if (!servico || dados.servicos.some(item => item.id === servico.id ||
      (item.tipo === servico.tipo && item.data === servico.data)) ||
      servico.itens.some(item => !dados.militares.some(pessoa => pessoa.id === item.militar_id))) {
      throw new Error("O serviço não pode ser restaurado.");
    }
    const requests = [
      acrescentarLinhas_("Servicos", [[servico.id, servico.data, servico.tipo, servico.tipo_dia]]),
      acrescentarLinhas_("Itens", servico.itens.map(item => [servico.id, item.funcao, item.militar_id])),
      acrescentarLinhas_("Registro", [[new Date().toISOString(), administrador.id, "desfazer exclusão", `Serviço ${servico.id}`]]),
    ];
    Sheets.Spreadsheets.batchUpdate({ requests }, planilha_().getId());
    cache.remove(chave);
    return { id: servico.id };
  } finally {
    lock.releaseLock();
  }
}
