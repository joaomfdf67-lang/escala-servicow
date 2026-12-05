const ESQUEMA_PLANILHA_ = Object.freeze({
  Militares: ["id", "posto", "vinculo", "nome_de_guerra", "nome_normalizado", "situacao", "motorista", "na_escala", "ativo", "desligado_em", "motivo", "pin_hash", "pin_sal", "tentativas", "bloqueado_ate", "perfil"],
  Servicos: ["id", "data", "tipo", "tipo_dia"],
  Itens: ["servico_id", "funcao", "militar_id"],
  Trocas: ["data_hora", "servico_id", "saiu", "entrou", "feito_por", "motivo"],
  Registro: ["data_hora", "quem", "acao", "detalhe"],
  Config: ["chave", "valor"],
});

function exigirProprietario_() {
  const ativo = Session.getActiveUser().getEmail();
  const efetivo = Session.getEffectiveUser().getEmail();
  if (!ativo || !efetivo || ativo.toLowerCase() !== efetivo.toLowerCase()) {
    throw new Error("Operação permitida somente ao proprietário identificado.");
  }
}

function validarColunas_(folha, colunas) {
  const linhas = folha.getMaxRows() - 1;
  for (const [nome, opcoes] of Object.entries(colunas)) {
    const coluna = ESQUEMA_PLANILHA_[folha.getName()].indexOf(nome) + 1;
    const regra = SpreadsheetApp.newDataValidation()
      .requireValueInList(opcoes, true)
      .setAllowInvalid(false)
      .build();
    folha.getRange(2, coluna, linhas, 1).setDataValidation(regra);
  }
}

function configurarFolha_(folha, nome) {
  const cabecalhos = ESQUEMA_PLANILHA_[nome];
  folha.getRange(1, 1, 1, cabecalhos.length).setValues([cabecalhos]);
  folha.setFrozenRows(1);
  const protecao = folha.getRange(1, 1, 1, cabecalhos.length).protect();
  protecao.setDescription("Cabeçalhos da escala");
  protecao.removeEditors(protecao.getEditors());
  if (protecao.canDomainEdit()) protecao.setDomainEdit(false);
  if (nome === "Militares") {
    validarColunas_(folha, {
      posto: ["3º Sgt", "Cb", "Sd"],
      vinculo: ["EP", "EV"],
      situacao: ["apto", "dispensa", "baixa", "ferias", "missao"],
      perfil: ["militar", "admin"],
    });
    for (const nomeColuna of ["motorista", "na_escala", "ativo"]) {
      const coluna = cabecalhos.indexOf(nomeColuna) + 1;
      folha.getRange(2, coluna, folha.getMaxRows() - 1, 1).insertCheckboxes();
    }
  } else if (nome === "Servicos") {
    validarColunas_(folha, {
      tipo: ["guarda", "motorista"],
      tipo_dia: ["normal", "fim_de_semana", "feriado"],
    });
  }
}

function setup() {
  exigirProprietario_();
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const propriedades = PropertiesService.getScriptProperties();
    const id = propriedades.getProperty("PLANILHA_ID");
    const segredo = propriedades.getProperty("PIN_PEPPER");
    if (id && segredo) return "A planilha já está configurada.";
    if (id || segredo) throw new Error("Configuração incompleta. Não crie outra planilha antes de revisar as propriedades.");
    const planilha = SpreadsheetApp.create("Escala de serviço");
    DriveApp.getFileById(planilha.getId()).setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    const nomes = Object.keys(ESQUEMA_PLANILHA_);
    const primeira = planilha.getSheets()[0];
    primeira.setName(nomes[0]);
    configurarFolha_(primeira, nomes[0]);
    for (const nome of nomes.slice(1)) configurarFolha_(planilha.insertSheet(nome), nome);
    SpreadsheetApp.flush();
    const pepper = Array.from({ length: 3 }, () => Utilities.getUuid()).join("");
    propriedades.setProperties({ PLANILHA_ID: planilha.getId(), PIN_PEPPER: pepper });
    return "Planilha criada. A aplicação ainda não está pronta para uso.";
  } finally {
    lock.releaseLock();
  }
}
