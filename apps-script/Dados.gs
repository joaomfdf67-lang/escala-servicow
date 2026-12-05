function planilha_() {
  const id = PropertiesService.getScriptProperties().getProperty("PLANILHA_ID");
  if (!id) throw new Error("A planilha não foi configurada.");
  return SpreadsheetApp.openById(id);
}

function militares_() {
  const folha = planilha_().getSheetByName("Militares");
  if (!folha) throw new Error("A aba de militares não foi encontrada.");
  const valores = folha.getDataRange().getValues();
  const cabecalhos = ESQUEMA_PLANILHA_.Militares;
  if (!valores.length || cabecalhos.some((nome, indice) => valores[0][indice] !== nome)) {
    throw new Error("Cabeçalhos da planilha inválidos.");
  }
  const linhas = valores.slice(1).map((valoresLinha, indice) => ({
    numero: indice + 2,
    valores: valoresLinha,
    dados: Object.fromEntries(cabecalhos.map((nome, coluna) => [nome, valoresLinha[coluna]])),
  })).filter(linha => linha.dados.id !== "");
  return { folha, linhas };
}

function linhasRegistros_(nome) {
  const cabecalhos = ESQUEMA_PLANILHA_[nome];
  if (!cabecalhos) throw new Error("Aba não reconhecida.");
  const folha = planilha_().getSheetByName(nome);
  if (!folha) throw new Error("Aba necessária não encontrada.");
  const valores = folha.getDataRange().getValues();
  if (!valores.length || cabecalhos.some((coluna, indice) => valores[0][indice] !== coluna)) {
    throw new Error("Cabeçalhos da planilha inválidos.");
  }
  return valores.slice(1)
    .map((linha, indice) => ({
      numero: indice + 2,
      dados: Object.fromEntries(cabecalhos.map((coluna, colunaIndice) => [coluna, linha[colunaIndice]])),
    }))
    .filter((_, indice) => valores[indice + 1][0] !== "");
}

function registros_(nome) {
  return linhasRegistros_(nome).map(linha => linha.dados);
}

function dataIso_(valor) {
  if (Object.prototype.toString.call(valor) === "[object Date]" && !Number.isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, "America/Sao_Paulo", "yyyy-MM-dd");
  }
  return valor;
}

function consultarEscala(token, mes) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const usuario = verificarSessaoSemLock_(token);
    if (typeof mes !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
      throw new Error("Mês inválido.");
    }
    const pessoas = militares_().linhas.map(linha => linha.dados);
    const itens = registros_("Itens");
    const servicos = registros_("Servicos").map(servico => {
      const data = dataIso_(servico.data);
      if (!parseIsoDate(data)) throw new Error("Data de serviço inválida na planilha.");
      return {
        id: servico.id, data, tipo: servico.tipo, tipo_dia: servico.tipo_dia,
        itens: itens.filter(item => item.servico_id === servico.id)
          .map(item => ({ funcao: item.funcao, militar_id: item.militar_id })),
      };
    }).filter(servico => servico.data.startsWith(`${mes}-`) ||
      servico.itens.some(item => item.militar_id === usuario.id));
    const ids = new Set(servicos.flatMap(servico => servico.itens.map(item => item.militar_id)));
    ids.add(usuario.id);
    const visiveis = usuario.perfil === "admin" ? pessoas : pessoas.filter(pessoa => ids.has(pessoa.id));
    const militares = visiveis.map(pessoa => {
      const basico = { id: pessoa.id, posto: pessoa.posto, vinculo: pessoa.vinculo, guerra: pessoa.nome_de_guerra };
      return usuario.perfil === "admin" ? {
        ...basico, situacao: pessoa.situacao, motorista: pessoa.motorista,
        na_escala: pessoa.na_escala, estado: pessoa.ativo ? "ativo" : "desligado", papel: pessoa.perfil,
      } : basico;
    });
    return { usuario: { id: usuario.id, perfil: usuario.perfil }, militares, servicos };
  } finally {
    lock.releaseLock();
  }
}
