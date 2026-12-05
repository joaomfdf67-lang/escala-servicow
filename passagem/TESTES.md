# Testes e evidências

## Revisão e leitura de PDF

- Casos sintéticos cobrem cabeçalhos, postos EP/EV, colunas explícitas, nomes em negrito, colunas desconhecidas e valores ausentes ou conflitantes. O PDF original informado pelo usuário não foi disponibilizado.
- O fluxo no navegador usa PDF fictício gerado em memória e banco temporário, valida revisão de vínculo, aplicação, seleção de duplicados e aba Ausentes, incluindo largura de 320 px.
- Resultados: Node 66/66, Vitest 15/15, Apps Script simulado 21/21, proteção Git 4/4 e Playwright 129/129; build aprovado. Uma execução anterior identificou deslocamento de cartões em tela pequena no WebKit; a renderização foi ajustada e os testes focados foram repetidos três vezes em cada navegador antes da suíte completa.

## Senhas e layout

- Testes sintéticos cobrem PIN existente, senha alfanumérica, troca pelo usuário, redefinição pelo administrador e revogação das sessões; não alteram o banco real.
- Playwright verifica a intranet e o layout estático histórico em Chromium, Firefox e WebKit, incluindo 320, 390, 768 e 1280 px. O aviso de insegurança da versão estática foi mantido porque seu cadastro ainda não comprova identidade.
- Resultados: Node 53/53, Vitest 15/15, Apps Script simulado 21/21, proteção Git 4/4 e Playwright 129/129; build aprovado. Uma execução intermediária encontrou expectativas antigas no texto da Ajuda; a orientação foi ajustada e a suíte de navegadores reexecutada integralmente.
- Após o envio, a API de sessão no endereço público observado ainda retornou 404 e os arquivos antigos ainda estavam sendo servidos. O título de acesso recebeu uma verificação adicional de centralização nas duas interfaces.

## Interface Google experimental

- Apps Script em ambiente simulado: 21 testes passaram; interface simulada: 3 testes, um por motor, incluindo tentativa de acesso recusada, troca de mês e largura de 320 px.
- Uma execução inicial detectou que Firefox e WebKit disparam a mudança do mês ao sair do campo; o teste agora reproduz essa interação.
- Os testes não executam o HtmlService, a planilha ou a autenticação em uma conta Google real.
- Suíte completa: Node 52/52, Vitest 15/15, Apps Script simulado 21/21, Playwright 123/123 e build aprovado. Após incorporar a fonte no estilo gerado, a suíte Apps Script e os três testes específicos da interface foram repetidos com sucesso.
- A primeira execução da verificação de arquivos foi chamada sem argumento e falhou; utilizar o modo explícito na verificação antes do commit. A API pública confirmou que o repositório está público, apesar do registro anterior.

## Dois perfis na instalação local — 03/12/2026

- `npm test`: 42/42; Vitest: 11/11; Playwright: 60/60 em Chromium, Firefox e WebKit; build aprovado.
- Testes sintéticos cobrem recusa do perfil antigo em contas novas e normalização antes da gravação de dados importados.
- A página de login e `/api/saude` responderam na instância local atualizada. A entrada com credencial real não foi testada e o acesso pela rede ainda não foi habilitado.

## Reexecução da migração de perfis — 03/12/2026

- Teste sintético verifica reaplicação após reaparecimento de perfis antigos, com conversão de contas e efetivo.
- `npm test`: 42/42; Vitest: 11/11; Playwright: 60/60 nos três motores; build aprovado.

## Reconhecimento sem SubtleCrypto — 03/12/2026

- Com SubtleCrypto simulado como indisponível, teste usa sessão e API SQLite reais em Chromium, Firefox e WebKit. Também foram testadas recusa sem sessão, recusa ao militar, CSRF e validação de entrada.
- `npm test`: 42/42; Vitest: 12/12; Playwright: 63/63; build aprovado. O teste simula a ausência da API no navegador; acesso por IP da intranet ainda não foi habilitado.

## Acesso opcional à rede interna — 03/12/2026

- `npm test`: 44/44; Vitest: 12/12; Playwright: 63/63; build aprovado. Foram testados Host desconhecido, Origin divergente, CSRF, cookie e sessão com dados fictícios.
- Em endereço IPv4 privado real desta máquina, Chromium acessou por HTTP uma instância com banco em memória e efetuou login e reconhecimento sintéticos em contexto não seguro. Não comprova acesso de outro dispositivo nem configuração de firewall.

## Inicializadores e primeiro administrador — 03/12/2026

- `npm test`: 48/48; Vitest: 12/12; Playwright: 63/63; build aprovado.
- Inicializadores Windows e shell foram executados com bancos fictícios existentes e serviram a tela de login; shell foi executado no Git Bash para Windows, não em Linux nativo.
- Testes cobrem inicialização atômica sem convite, recusa de banco com contas ou dados, recusa sem terminal e seleção do caminho do banco. A criação interativa completa e instalação de dependências em máquina limpa ainda não foram testadas.

## Efetivo inicial pela interface — 03/12/2026

- Chromium, Firefox e WebKit validaram criação com API SQLite real, recusa de nome incompatível e persistência após recarregar, com dados fictícios.
- `npm test`: 48/48; Vitest: 12/12; Playwright: 66/66; build aprovado.

## Geração de códigos — 03/12/2026

- `npm test`: 49/49; Vitest: 12/12; Playwright: 69/69; build aprovado.
- Testes sintéticos cobrem geração de dois códigos, criação de conta, liberação de bloqueio, revogação de sessão, permissões e conflito de revisão durante a geração.
- Os três motores validaram exibição temporária, fechamento e disposição de cartões em duas colunas com mídia de impressão simulada; nenhuma impressão física foi realizada.

## Mudança de pasta — 02/12/2026

- Projeto transferido para `C:\Users\User\Desktop\Escala`, incluindo o histórico Git e arquivos ocultos.
- Os 36 arquivos do destino anterior foram preservados fora do projeto em `C:\Users\User\Desktop\Escala-backup-anterior` e conferidos por SHA-256.
- `npm test`: 23 testes passaram; `npm run test:vitest`: 11 testes passaram; `npm run test:e2e -- --workers=1`: 48 testes passaram; `npm run build`: passou no novo caminho.
- A privacidade do repositório foi confirmada; a revisão de dados e do histórico anterior permanece pendente.

## Baseline anterior às alterações desta tarefa

- `npm test`: 22 testes passaram.
- `npm run test:vitest`: 11 testes passaram.
- `npm run test:e2e -- --workers=1`: 39 testes passaram em Chromium, Firefox e WebKit.

## Alterações desta tarefa — verificado

- `npm test`: 23 testes passaram, incluindo CSRF, cookie `__Host-` e `/api/saude`.
- `npm run test:vitest`: 11 testes passaram.
- `npm run build`: passou; valida assets PWA, fixture fictícia de 40 registros, região Vercel e sintaxe JavaScript.
- `npm audit --audit-level=moderate`: zero vulnerabilidades reportadas.
- `npm run test:e2e -- --workers=1`: 48/48 passaram em Chromium, Firefox e WebKit, incluindo Ajuda por perfil, checagem axe nas telas de Ajuda e navegação militar.
- Varredura limitada de padrões comuns de segredos: zero correspondências em 113 arquivos da árvore de trabalho e no histórico local. Não substitui auditoria de PII nem análise completa de segredos.

Uma execução intermediária identificou uma expectativa de navegação incompatível com o acesso à Ajuda e uma condição de corrida no teste de primeiro acesso. A navegação militar foi mantida enxuta, a Ajuda foi ligada à página inicial e o teste passou a aguardar a confirmação do PIN antes de prosseguir.

## Não comprovado

- PostgreSQL/Neon real: testes usam adaptador/fakes; nenhum banco real foi consultado.
- Deploy de preview ou produção, cabeçalhos recebidos por `curl -I`, bootstrap real e fluxo com sessão.
- Lighthouse, métricas LCP/CLS/tarefas longas, carga de 200 usuários e axe em todas as telas.
- Restauro de backup, rotação/inatividade de sessão, matriz RBAC integral e testes completos de SQLi/XSS/CSRF/IDOR.
- iPhone/Android reais, todos os tamanhos e temas, offline PWA no navegador.

## Deploy público observado

- Página raiz: `200`.
- `/api/session`, `/api/data` e `/api/saude`: `404`; portanto, a Function não está implantada/roteada e o requisito de API anônima `401` falha.
- Nos cabeçalhos selecionados, HSTS estava presente; os novos cabeçalhos de `vercel.json` ainda não foram publicados.
- O repositório GitHub autorizado está público. Não houve push nem criação de issue.

Não interpretar testes de interface com API mockada como prova de integração Neon ou de produção.

## Diagnóstico de login — 02/12/2026

- A raiz publicada respondeu `200`, `/api/session` respondeu `404` e o arquivo de dados publicado respondeu `200`.
- O efetivo publicado possui 40 registros, 39 ativos; o login relatado não foi encontrado. No backup local ele foi resolvido, sem exibir ou copiar dados pessoais.
- A consulta de catálogo do banco padrão Neon não retornou tabelas da aplicação. Nenhuma migração, bootstrap ou importação de dados foi executada.
- Esse diagnóstico não demonstra que o acesso em produção esteja corrigido.

## Login local — 02/12/2026

- Teste ponta a ponta com API e SQLite reais em Chromium, Firefox e WebKit: ativação com convite, importação de efetivo fictício, sessão após recarregar, logout e novo login.
- Verificado que a interface local não serve arquivos de configuração, dados publicados, código do servidor ou pepper, e rejeita Host incorreto.
- A exceção de cookie HTTP local é rejeitada para origem externa, HTTPS e proxy confiável; as verificações de cookie seguro de produção permanecem em `npm test`.
- Resultado: `npm test` 26/26, Vitest 11/11, Playwright 51/51 e build aprovado. Os comandos de configuração e inicialização também foram testados em pasta temporária com dados fictícios; `/` respondeu 200, sessão anônima 401 e arquivo privado 404.

## Ativação Neon — 02/12/2026

- Regressão reproduzida no teste simulado antes da correção; depois, teste cobre os três perfis, convite inválido e reutilização.
- PostgreSQL real em branch isolada com tabelas sintéticas: `EXPLAIN` da consulta antiga retornou SQLSTATE 42703; `EXPLAIN` da consulta corrigida foi aceito. Isso valida a análise SQL, não a execução completa da ativação.
- `npm test`: 27/27; Vitest: 11/11; Playwright: 51/51 em Chromium, Firefox e WebKit; build aprovado.
- Nenhum teste ponta a ponta com Neon real ou implantação em preview foi concluído. Produção não foi modificada.

## Recuperação local — 03/12/2026

- Raiz local e `/api/saude`: HTTP 200; `/api/session` sem sessão: HTTP 401.
- Backup anterior validado com administrador ativo único e login não ambíguo. A correção transacional exigiu conta única não ativada, ausência de sessões e dados importados, e convite correspondente; testes sintéticos confirmaram preservação do convite/bloqueio e recusa após ativação.
- A conta corrigida corresponde ao administrador do backup; o convite continua válido. Nenhum PIN foi definido e o backup não foi importado.
- Playwright local com dados sintéticos: 3/3 aprovados em Chromium, Firefox e WebKit. Um primeiro seletor com barras invertidas não encontrou testes; o seletor pelo nome do arquivo executou os três.

## Senhas individuais — 03/12/2026

- API SQLite: teste de autorização, CSRF, senha inválida, troca com senha atual incorreta, revogação de sessões e redefinição pelo administrador.
- Playwright com SQLite real e efetivo fictício: definição da senha, entrada do militar, troca de senha e novo login em Chromium, Firefox e WebKit.
- Neon: testes com SQL simulado; PostgreSQL real e deploy continuam pendentes.
- Suítes: `npm test` 35/35, Vitest 11/11, Playwright 54/54 nos três motores e build aprovado. Os testes de interface que exigiam o campo removido foram atualizados para o novo fluxo; os testes de compatibilidade da API de convites permanecem.
- A aplicação local atualizada respondeu em sua porta habitual e serviu o novo cache. A senha inicial do administrador real não foi configurada automaticamente nem verificada.

## Alinhamento e proteção do envio — 03/12/2026

- `npm test`: 36/36; Vitest: 11/11; Playwright: 57/57 em Chromium, Firefox e WebKit; `npm run build`: aprovado.
- Geometria do teclado validada nas larguras 320, 390 e 1280 px, em temas claro e escuro, com teclas de pelo menos 44 px e centralização inferior a 1 px.
- A aplicação local respondeu HTTP 200 em `/api/saude` e serviu o cache `v32`; o teclado também foi inspecionado no navegador local.
- A lista de exclusão para Vercel passou em teste com `git check-ignore` num repositório temporário. A interpretação e o conteúdo efetivamente enviados pela CLI da Vercel ainda não foram validados em deploy.
- A suíte inclui testes com API simulada e testes locais com SQLite e dados fictícios; não comprova integração real com Neon nem login publicado.

## Recuperação do administrador para intranet — 03/12/2026

- Salvaguarda anterior criada fora do repositório: SQLite copiado com a API de backup e `integrity_check` aprovado; 36 arquivos do backup anterior conferidos por SHA-256.
- Recuperação testada com dados fictícios: cópia anterior verificável, revogação de sessões, limpeza de bloqueios, seleção ativa e recusa de saída redirecionada.
- `npm test`: 38/38; Vitest: 11/11; Playwright: 57/57 em três motores; build aprovado. O navegador abriu a tela de login da instalação local real.
- O comando foi executado para o único administrador ativo em janela privada; o banco confirmou conta inicializada e bloqueios limpos. A entrada com o código real não foi testada e o efetivo real ainda não foi importado.

## Bloqueio e sessão locais — 03/12/2026

- Regressão SQLite verifica cinco falhas, bloqueio de cinco minutos independente do endereço de origem, outra conta não bloqueada, redefinição e prazo de 12 horas para nova sessão.
- `npm test`: 38/38; Vitest: 11/11; Playwright: 57/57 em três motores; build aprovado.
- A aplicação atualizada foi aberta em navegador contra o banco local; o servidor habitual foi reiniciado e respondeu ao teste de saúde. A entrada com credencial real não foi testada.

## Seleção por nome de guerra — 03/12/2026

- A lista, seleção, falha e nova tentativa foram exercitadas nos três navegadores; o teste local usa SQLite real e dados fictícios, inclusive antes e depois da importação.
- `npm test`: 38/38; Vitest: 11/11; Playwright: 60/60; build aprovado.
- A tela foi aberta contra a instalação real sem exibir seus dados no relatório, e o servidor habitual foi atualizado. A autenticação real com a credencial exibida na janela privada ainda não foi verificada.

## Transição dos códigos locais — 03/12/2026

- Teste sintético confirma que um código legado continua funcionando e que uma redefinição usa scrypt diretamente com sal individual, sem pepper.
- `npm test`: 39/39; Vitest: 11/11; Playwright: 60/60; build aprovado. A tela real foi aberta e o servidor habitual respondeu após reinício.
- Não houve alteração de esquema nem conversão em massa do banco real. Os hashes novos possuem marcador de formato; uma versão anterior do servidor não os entende.

## Configuração local de autenticação — 03/12/2026

- Testes sintéticos cobrem instalação nova sem pepper, recusa da variável de ambiente e falha explícita quando um banco legado perde sua configuração.
- `npm test`: 39/39; Vitest: 11/11; Playwright: 60/60; build aprovado. A instalação real abriu no navegador e a porta habitual respondeu após reinício.

## Migração de perfis — 03/12/2026

- Testes sintéticos cobrem preservação do efetivo e contas, backup anterior, revogação de sessões, execução repetida e rollback de dados inválidos.
- `npm test`: 41/41; Vitest: 11/11; Playwright: 60/60; build aprovado.
- Migração aplicada ao banco local após backup; registro verificado, sem contas no perfil anterior. A tela real abriu após reinício; o efetivo real ainda não foi importado.

## Consulta restrita do militar — 03/12/2026

Teste de API com dados fictícios verificou ausência de histórico administrativo, trocas, hashes e serviços antigos de terceiros, preservando o histórico pessoal e o documento completo do administrador. Teste de interface com API SQLite real verificou hoje, escala mensal e histórico pessoal em Chromium, Firefox e WebKit.

Resultado: `npm test` 50/50, Vitest 12/12, Playwright 72/72 nos três motores e build aprovado. Uma execução simultânea do Playwright interferiu nos arquivos temporários de outra; a suíte foi repetida isoladamente e passou.

## Situação do efetivo e conta — 03/12/2026

Teste em SQLite compartilhado verifica revogação de sessão, reativação com o código anterior, mudança de perfil, conflito de revisão e rollback após falha forçada. Interface testada nos três motores com desligamento, reativação e entrada de conta fictícia.

Resultado: `npm test` 51/51, Vitest 12/12, Playwright 75/75 e build aprovado. O erro SQLite registrado durante o teste é provocado para verificar o rollback.

## Totais do histórico — 03/12/2026

Teste de interface com serviços fictícios de fim de semana e feriado verifica os totais pessoais nos três motores.

Resultado: `npm test` 51/51, Vitest 12/12, Playwright 75/75 e build aprovado.

## Retirada da infraestrutura antiga — 03/12/2026

Foram removidos os testes exclusivos do adaptador Neon e da lista de deploy Vercel, junto com os respectivos componentes. Resultado após a retirada: `npm test` 42/42, Vitest 12/12, Playwright 75/75 nos três motores e build aprovado. A página e a saúde do servidor habitual responderam HTTP 200; não foi feito login real.

## Senha individual — 03/12/2026

Teste com SQLite compartilhado e interface nos três motores cobre senha nova para conta anteriormente desativada, rejeição da senha anterior e login com a nova, usando apenas dados fictícios.

Resultado: `npm test` 51/51, Vitest 12/12, Playwright 75/75 e build aprovado.

## Atualização das orientações — 03/12/2026

Após atualizar a documentação de entrada, a suíte foi repetida: `npm test` 51/51, Vitest 12/12, Playwright 75/75 e build aprovado.

## Rotas antigas de acesso — 03/12/2026

Teste de API verifica que as rotas antigas não estão disponíveis na intranet e que a rota de contas não aceita militar ausente ou perfil incompatível. Interface testada nos três motores com alteração de perfil de militar desligado, reativação e entrada.

Resultado: `npm test` 51/51, Vitest 12/12, Playwright 75/75 e build aprovado.

## Backup completo — 03/12/2026

Com banco fictício, teste verificou acesso restrito, cabeçalho sem cache, ausência de sessões no arquivo e revogação durante a geração. A cópia foi aberta como banco separado e o login de teste funcionou. O download pela interface foi exercitado nos três motores.

Resultado: `npm test` 51/51, Vitest 12/12, Playwright 75/75 e build aprovado.

## Roteiro da intranet — 03/12/2026

Após atualizar o roteiro e a prontidão: `npm test` 42/42, Vitest 12/12, Playwright 75/75 nos três motores e build aprovado. Os testes de interface usam dados fictícios; não houve login com credencial real.

## Trocas no servidor — 03/12/2026

Teste de API com SQLite fictício verifica elegibilidade, intervalo, autoria, histórico, conflito de revisão, troca válida, desfazimento e importação histórica explícita. A interface de troca e desfazimento foi exercitada com SQLite nos três motores.

Resultado: `npm test` 43/43, Vitest 12/12, Playwright 78/78 e build aprovado. Importações históricas não são submetidas às regras de troca; o lançamento novo ainda não é validado no servidor.

## Lançamentos no servidor — 03/12/2026

Teste de API com SQLite fictício verifica elegibilidade, intervalo e tentativa de alterar o efetivo junto com o lançamento. Um serviço histórico inelegível foi excluído e restaurado somente pela mesma sessão e sem alteração do conteúdo; outra sessão e uma versão modificada foram recusadas. Lançamento e desfazer da exclusão foram exercitados pela interface nos três motores.

Resultado: `npm test` 44/44, Vitest 12/12, Playwright 81/81 e build aprovado. A importação histórica continua sendo uma exceção administrativa às regras.

## Atualização do cache — 03/12/2026

Com service worker habilitado, o teste criou o cache anterior, ativou a versão atual e verificou a remoção do cache antigo e a entrega do módulo atualizado nos três navegadores.

Resultado: `npm test` 44/44, Vitest 12/12, Playwright 84/84 e build aprovado.

## Indisponibilidade e interface offline — 03/12/2026

Testes simularam falha no login, falha ao carregar o efetivo e navegação offline após instalação do service worker; o esqueleto mostrou orientação de conexão e opção de tentar novamente nos três motores. O cache anterior foi substituído.

Resultado: `npm test` 44/44, Vitest 12/12, Playwright 93/93 e build aprovado.

## Revisão de efetivo — 03/12/2026

Testes fictícios verificaram a desmarcação de todas as ocorrências repetidas, inclusive quando há alteração de cadastro existente. A interface com SQLite preservou o vínculo importado, não aplicou duplicados desmarcados e não gravou o nome completo nos três navegadores.

Resultado: `npm test` 44/44, Vitest 13/13, Playwright 96/96 e build aprovado.

## Arquivo local de efetivo — 03/12/2026

Testes verificaram lista e objeto JSON, rejeição de arquivos inválidos e descarte de configurações de conta. Nos três navegadores, um administrador fictício selecionou arquivo local, revisou duplicados e aplicou apenas o registro marcado ao SQLite.

Resultado: `npm test` 44/44, Vitest 14/14, Playwright 99/99 e build aprovado.

## Situação no arquivo — 03/12/2026

Teste de regressão verifica que registros identificados como desligados são encaminhados desmarcados à revisão e que estado desconhecido é recusado.

Resultado: `npm test` 44/44, Vitest 15/15, Playwright 99/99 e build aprovado.

## Registro administrativo — 03/12/2026

Teste de API verificou autoria, data, lançamento, exclusão, importação, conflito de revisão e ausência do histórico na consulta militar. Nos três navegadores, o histórico de alteração foi visualizado com conta fictícia e SQLite.

Resultado: `npm test` 45/45, Vitest 15/15, Playwright 102/102 e build aprovado.

## Atualização da documentação — 03/12/2026

Após atualizar requisitos, segurança e privacidade: `npm test` 45/45, Vitest 15/15, Playwright 102/102 e build aprovado.

## Ajuda da intranet — 03/12/2026

As telas Ajuda e Sobre foram abertas com SQLite e dados fictícios nos três motores; o teste verificou o fluxo de nome e código e o alerta de HTTP.

Resultado: `npm test` 45/45, Vitest 15/15, Playwright 105/105 e build aprovado.

## Limpeza da autenticação no navegador

Após remover funções sem uso de códigos e bloqueio: `npm test` 45/45, Vitest 15/15, Playwright 105/105 e build aprovado. A saúde do servidor local respondeu HTTP 200.

## Preparação de restauração

Uma cópia fictícia foi preparada com o banco de origem aberto, preservando seus dados e sessões; a cópia removeu sessões e permitiu novo login. Backups sem tabelas ou configuração legada válida foram recusados, sem deixar uma cópia incompleta. O comando recusa terminal não interativo.

Resultado: `npm test` 48/48, Vitest 15/15, Playwright 105/105 e build aprovado. A instalação de um backup na base real não foi executada.

## Exclusão comum de serviços

Regressão para exclusão individual, tentativa de exclusão múltipla e alteração simultânea do efetivo: `npm test` 49/49, Vitest 15/15, Playwright 105/105 e build aprovado.

## Identidade do administrador na importação

Com SQLite fictício e API real, a importação recusou alteração do identificador ou do perfil do administrador conectado e aceitou uma restauração que o preserva, mantendo a sessão válida.

Resultado: `npm test` 50/50, Vitest 15/15 e build aprovado. Uma execução Playwright teve falha por tempo de espera no teste de PDF em WebKit; três repetições isoladas e uma nova suíte completa passaram (105/105). A instabilidade pontual não foi reproduzida.

## Backup automático antes de importação

Com SQLite fictício e servidor local, o teste comprovou que falha de backup impede a substituição, revisão desatualizada é recusada, concorrência durante a cópia não sobrescreve a revisão mais recente e uma importação válida preserva o documento anterior na cópia.

Resultado: `npm test` 51/51, Vitest 15/15, Playwright 105/105 e build aprovado.

## Acesso com formato anterior

Com conta fictícia e API local, o teste recusou login desconhecido e confirmou autenticação com o formato anterior nos três navegadores; o fluxo por nome de guerra também foi validado.

Resultado: `npm test` 51/51, Vitest 15/15, Playwright 108/108 e build aprovado. Nenhuma senha ou conta real foi alterada ou testada.

## Registro de alterações de código

Testes com SQLite fictício verificaram autoria e alvo, ausência do código no registro, ocultação para o militar, rejeição de revisão antiga e rollback da conta se o histórico falhar. Nos três navegadores, a interface mostrou os registros e salvou alterações posteriores com a revisão atualizada.

Resultado: `npm test` 52/52, Vitest 15/15, Playwright 111/111 e build aprovado. Uma execução anterior teve falha pontual no teste de sugestão no Firefox; três repetições isoladas e a nova suíte completa passaram.

## Tempo de atualização da sugestão

A regressão reproduziu uma transição atrasada e comprovou que a seleção sugerida está disponível imediatamente; antes da correção, o campo permanecia vazio. O fluxo completo também passou nos três navegadores.

Resultado: `npm test` 52/52, Vitest 15/15, Playwright 114/114 e build aprovado.

## Requisições externas na intranet

Com SQLite e PDF fictícios, um teste bloqueou requisições fora da origem durante login, navegação principal e revisão do PDF; nenhuma requisição externa ocorreu nos três navegadores. Não cobre todos os fluxos nem valida o firewall físico.

Resultado: `npm test` 52/52, Vitest 15/15, Playwright 117/117 e build aprovado. Uma execução anterior teve timeout pontual no teste de troca; três repetições isoladas e a nova suíte completa passaram.

## Acessibilidade das telas principais da intranet

Com SQLite e contas fictícias, axe não identificou violações sérias ou críticas nas telas principais dos perfis administrador e militar, incluindo acesso, teclado de código e Ajuda, em Chromium, Firefox e WebKit. São estados específicos com dados de teste; isso não comprova acessibilidade integral nem substitui testes manuais. Uma execução anterior do Firefox encerrou a página após análise do teclado; a análise foi colocada ao final do fluxo e os três motores passaram.

Resultado: `npm test` 52/52, Vitest 15/15, Playwright 120/120 e build aprovado.

## Preparação Apps Script — proteção de arquivos

Três testes verificaram caminhos privados, exceções fictícias e recusa de arquivo preparado para commit em um repositório temporário. A verificação de arquivos rastreados passou. Suítes existentes: Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado. A verificação de caminhos não é uma varredura completa do conteúdo ou do histórico.

## Núcleo Apps Script

O arquivo gerado é executado em contexto JavaScript isolado e comparado às regras existentes para normalização, sugestão, intervalo, validação e contagens. A verificação de sincronização impede que a cópia gerada fique desatualizada no CI. Isso não comprova execução no Google Apps Script.

Resultado: núcleo 2/2, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado.

## Orientações de entrega e verificação de credenciais

O teste de segurança usa uma credencial fictícia para verificar o bloqueio sem exibição do valor ou caminho. A detecção cobre apenas padrões conhecidos e não é uma varredura completa do histórico nem dos nomes reais. A alternativa Google permanece incompleta.

Resultado: proteção 4/4, núcleo 2/2, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado.

## Planilha Apps Script

Serviços simulados verificam que a criação exige o proprietário identificado, não se repete e recusa configuração incompleta. Também verificam as abas e a solicitação de compartilhamento privado. A execução real, as validações e as permissões na conta Google ainda não foram testadas.

Resultado: proteção 4/4, Apps Script simulado 5/5, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado.

## Clone temporário

Um clone novo da branch de trabalho foi obtido do repositório privado. Sem dependências instaladas, o teste do núcleo falhou por falta de Vitest; após `npm ci`, passaram proteção 4/4, Apps Script simulado 5/5, Node 52/52, Vitest 15/15, Playwright 120/120 e build. O clone temporário foi removido.

Isso comprova apenas a reprodução dos testes existentes. Não é o teste completo de entrega: a implantação Google e a instalação interativa da intranet não foram exercitadas nesse clone.

## Autenticação Apps Script simulada

Os testes cobrem lista mínima de acesso, perfis, token ausente, bloqueio por cinco tentativas, expiração, desligamento, logout e recusa de códigos fracos. A planilha, o cache e os serviços criptográficos são simulados; falta validar no Google e integrar todas as operações de dados.

Resultado: proteção 4/4, Apps Script simulado 9/9, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado.

No GitHub Actions, execuções anteriores terminaram com falhas intermitentes no Chromium: uma delas passou 117 dos 120 testes, com dois timeouts e uma medição de teclado sem elementos. Uma execução posterior passou, mas outra falhou. A causa não está comprovada; as execuções locais e do clone acima não comprovam que o CI remoto esteja estável.

A regra simulada de códigos fracos do Apps Script foi comparada à regra existente da intranet em todas as combinações de quatro dígitos, sem exibir os valores.

Resultado: proteção 4/4, Apps Script simulado 10/10, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado localmente.

Uma consulta simulada confirmou recusa sem sessão, recorte por mês e histórico pessoal, e ausência de hashes, sais e bloqueios no retorno. As operações Google reais ainda não foram exercitadas.

Resultado: proteção 4/4, Apps Script simulado 11/11, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado localmente.

## Administração de códigos no Apps Script

Em memória, a criação e recuperação de administrador, geração de códigos, desbloqueio e troca própria foram testados com perfis e sessões fictícios. Os testes cobrem autorização, bloqueio, códigos fracos, unicidade de nome e revogação de sessões após alteração do hash. A apresentação única ao usuário e a execução nos serviços reais do Google permanecem pendentes.

Resultado: proteção 4/4, Apps Script simulado 16/16, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado localmente.

## Lançamento Apps Script simulado

Os testes negam ausência de sessão e perfil militar, validam repetição e intervalo, e verificam a solicitação agrupada de serviço, itens e registro, incluindo falha simulada. A atomicidade da API avançada e as permissões ainda precisam ser verificadas na conta Google.

Resultado: proteção 4/4, Apps Script simulado 17/17, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado localmente.

## Trocas e exclusões Apps Script simuladas

Os testes verificam autorização, regras de troca, autoria, falha agrupada simulada e desfazer pela mesma sessão dentro do prazo, inclusive expiração e uso único. Ainda faltam testes na API real e na interface Google.

Resultado: proteção 4/4, Apps Script simulado 19/19, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado localmente.

## Efetivo e identificadores Apps Script

Testes simulados cobrem permissão, nomes duplicados, proteção do administrador, falha de gravação, revogação no desligamento e necessidade de novo código na reativação. Uma regressão verifica que o identificador de serviço não é reutilizado após exclusão.

Resultado: proteção 4/4, Apps Script simulado 21/21, Node 52/52, Vitest 15/15, Playwright 120/120 e build aprovado localmente.
