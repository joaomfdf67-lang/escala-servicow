# Changelog

## Importação e revisão do efetivo

- Reconhecimento de postos EP/EV, cabeçalhos e tabelas com coluna explícita de nome de guerra, além do formato anterior com negrito. Vínculos ausentes ou conflitantes em coluna explícita exigem revisão.
- A revisão apresenta cada categoria em sua aba, impede seleção em lote de duplicados e mantém ausentes desmarcados; corrigido o acesso à aba Ausentes.
- Removidos o botão e o fluxo de importação por IA das duas interfaces. O teste que usava esse fluxo agora cobre a importação JSON local; testes de PDF usam dados fictícios.
- Ajustados apresentação móvel e transições da revisão, atualizados caches e documentação. O PDF específico informado pelo usuário não foi disponibilizado para teste.

## Senhas e apresentação

- Na intranet SQLite, senhas individuais de 8 a 128 caracteres podem ser definidas pelo administrador, trocadas pelo usuário autenticado e redefinidas pelo administrador, preservando o acesso por PIN.
- Ajustados cabeçalho, tabelas e transições na intranet e na versão estática histórica. A mensagem de PIN duplicado não identifica outra conta; o aviso de insegurança da versão estática foi preservado porque ainda é verdadeiro.
- Centralizado o título de acesso sem faixa de cor e atualizado o cache para entregar o ajuste.

## Interface Google experimental

- Adicionadas telas iniciais de acesso e consulta, navegação por mês e histórico pessoal, com execução simulada nos navegadores.
- O administrador também recebe seus serviços pessoais de outros meses para o histórico; a versão Google continua incompleta e não deve receber dados reais.
- O estilo gerado incorpora a fonte necessária à interface Google, sem depender de um caminho relativo inexistente no HtmlService.

## Infraestrutura da intranet

- Retirados da branch de trabalho os adaptadores, configurações, scripts e dependências específicos de Vercel e Neon; a versão anterior permanece na branch `arquivo-completo` e a publicação existente não foi alterada.
- Removidos os testes exclusivos do adaptador Neon e da lista de deploy Vercel; o build verifica os componentes da intranet.
- Atualizados o roteiro de instalação e a prontidão para priorizar a intranet, mantendo as instruções antigas identificadas como histórico.

## Validação de trocas na intranet

- O servidor valida trocas normais contra a revisão salva, exige autoria e registro correspondentes e preserva o desfazimento.
- Importações históricas explícitas continuam disponíveis ao administrador e são exceção a essa validação; regras de lançamento no servidor continuam pendentes.

## Validação de lançamentos na intranet

- O servidor valida novos serviços contra a revisão salva e mantém o desfazer imediato de exclusões de registros históricos pela mesma sessão.
- Importações históricas explícitas continuam sendo uma exceção administrativa às regras.
- Atualizado o cache da interface para que navegadores existentes recebam os arquivos compatíveis com o servidor.
- Corrigidas as mensagens de indisponibilidade para orientar a verificar a conexão com o servidor, inclusive na interface offline.

## Revisão de efetivo

- Corrigida a leitura do vínculo informado separadamente no JSON da revisão.
- Todas as ocorrências de nomes duplicados importados começam desmarcadas, para revisão antes de aplicar.
- Adicionada leitura local de lista ou arquivo de efetivo JSON diretamente na tela de revisão.
- Registros marcados como desligados no arquivo exigem revisão e não são incluídos automaticamente.

## Histórico administrativo

- Lançamentos, alterações, exclusões e importações de dados geram registros de atividade na gravação do servidor, visíveis ao administrador.
- Atualizadas as orientações de requisitos, segurança e privacidade para distinguir a intranet do histórico anterior.
- Corrigidas as telas Ajuda e Sobre para descrever o acesso por nome e código e alertar que HTTP não cifra a comunicação.

## Simplificação dos perfis

- Interface e contas locais usam os perfis militar e administrador; registros importados com o perfil anterior são convertidos antes de salvar.
- A inicialização local sinaliza dados antigos que ainda precisem da migração de perfis; acrescentadas regressões para a conversão e a autorização.
- Corrigida a reaplicação da migração para tratar registros antigos que reapareçam, preservando o backup e a transação.
- A importação pode calcular o reconhecimento no servidor da mesma origem quando o navegador não disponibiliza SubtleCrypto.
- O servidor local pode atender endereços IPv4 privados identificados na máquina, mediante configuração explícita, com validação da origem e aviso sobre HTTP.
- Adicionados inicializadores para Windows e shell; instalações novas criam um administrador inicial sem convite e preservam bancos existentes.
- O primeiro administrador pode criar o efetivo inicial diretamente na interface, sem arquivo JSON.
- Administradores podem gerar códigos individuais ou para os demais militares ativos e imprimir cartões, com gravação transacional e revogação das sessões anteriores.

## Em desenvolvimento

- Integrada a interface à API para sessão, ativação por convite, leitura/gravação versionada e emissão de convites pelo administrador.
- Adicionadas inicialização/importação de dados no servidor, suporte Vercel/Neon e sincronização de papéis com as contas.
- Removido o fallback de dados/sessão locais e o cache do efetivo no service worker; a API ainda precisa de configuração e publicação no Vercel.
- Nomes de guerra passam a ser únicos no efetivo inteiro, sem distinção por posto, caixa ou acentuação.

## 3.2.0

- Removido o desbloqueio por frase-senha; o sistema carrega `dados.json` diretamente e permite login com `grafex.<nome-de-guerra>` e PIN individual.
- Pessoas ativas sem PIN podem criá-lo no primeiro acesso; publicada uma cópia inicial sem escalas nem PINs. O cadastro inicial não comprova identidade no site estático.
- Ajustadas margens, tamanho dos textos e controles na tela de login para celulares.
- Atualizado o cache do service worker para `v28`.

## 3.1.0

- Separadas as escalas e contagens de guarda (oito funções) e motorista (uma função).
- Mantida a leitura de serviços históricos antigos que incluíam motorista na guarda.
- Aplicado o intervalo mínimo de três dias também a lançamentos manuais e trocas.
- Corrigida a reabertura rápida de menus de serviço durante a animação de fechamento.
- Atualizado o Vitest para remover vulnerabilidades conhecidas nas dependências de desenvolvimento.
- Adicionadas verificações de CI, atualizações agendadas pelo Dependabot e revisão por CODEOWNERS.
- Adicionada cobertura Playwright nos motores Chromium, Firefox e WebKit.
- Automatizadas verificações WCAG A/AA nas telas principais e corrigidos nomes acessíveis e contraste do menu.
- Corrigido o carregamento local do conjunto de dados publicado em `docs/`.

## 3.0.0

- Renomeada a área de Contagem para Efetivo e reunidas nela as ações de gestão autorizadas por perfil.
- Adicionadas migração para posto/vínculo, estados de ativo/desligado, histórico de alterações e bloqueio de exclusão quando há serviço ou troca associado.
- Adicionados cadastro/edição do efetivo, geração de PINs e importação local de listas por PDF ou JSON de IA com revisão antes de aplicar.
- Adicionado PDF.js 4.10.38 self-hosted e arquivo de prompt de IA editável.
- Adicionadas insígnias centralizadas por posto e vínculo, com gaivotas para 3º Sgt, Cb e Sd EP e sem ícone para Sd EV.

## Próxima versão — prontidão e operação

- Acrescentados endpoint de saúde sem dados pessoais, cabeçalho CSRF obrigatório, cookie `__Host-` e cabeçalhos de segurança/região para Vercel.
- Adicionado `npm run build` para verificar assets PWA e sintaxe dos módulos JavaScript.
- Adicionadas página `/status.html` e rota `/api/saude`, sem dados de usuário.
- Adicionada tela Ajuda com orientações distintas para militar e escalante.
- Anonimizados identificadores de contas em testes novos/alterados e criada fixture exclusivamente fictícia.
- Criada documentação de prontidão, operação, segurança e instalação intranet. O go-live continua bloqueado por privacidade do remoto, autenticação Neon e gates não executados.

## Mudança de pasta

- Transferido o projeto para `C:\Users\User\Desktop\Escala`, preservando os arquivos que já existiam no destino em backup local fora do projeto.
- Tornado privado o repositório; a revisão dos dados e do histórico anteriormente expostos continua pendente.

## Diagnóstico de login

- Identificada a divergência entre o efetivo do site estático e o backup local; API e tabelas de produção ainda não estão prontas. O acesso real continua bloqueado até a implantação protegida e a importação revisada.

## Acesso local

- Adicionado servidor restrito ao próprio computador, com interface e API SQLite na mesma origem e configuração inicial do administrador por convite privado.
- Validado o fluxo local de ativação, importação sintética e login nos três navegadores; o site publicado permanece inalterado.

## Ativação no Neon

- Corrigida a consulta de ativação por convite para obter o perfil da conta, sem buscar uma coluna inexistente na tabela de sessões.
- Acrescentado teste de regressão para perfis, convite inválido e reutilização. O deploy público continua pendente.

## Recuperação da instalação local

- Corrigido o login inicial de exemplo com base no administrador já existente no backup, sem alterar o convite nem remover bloqueios.
- Documentada a inicialização no Windows quando o Node não está no PATH. A ativação e a importação revisada continuam a cargo do responsável.

## Senhas individuais

- Removido o campo de convite da tela de login; o administrador define uma senha individual em Efetivo e cada usuário pode alterá-la após entrar.
- A alteração valida o PIN atual, aplica limite de tentativas e encerra sessões anteriores. O fluxo antigo de convite permanece disponível na API para compatibilidade.
- Adicionada configuração inicial local com entrada protegida e atualização do cache da interface.

## Alinhamento do login e proteção do envio

- Centralizados números, rótulos e ícones do teclado, com teste de geometria em três navegadores, diferentes larguras e temas.
- Adicionada lista de arquivos permitidos para envio pela CLI da Vercel e teste das regras por equivalência com `git check-ignore`. O envio real ainda precisa ser verificado antes de qualquer implantação.
- Atualizado o cache da interface; a publicação e os gates de produção continuam pendentes.

## Recuperação do administrador para a intranet

- Adicionado `npm run admin:resetar` para selecionar uma conta ativa, criar código individual e limpar bloqueios; sessões antigas da conta são revogadas.
- O comando exige terminal interativo privado e cria uma cópia consistente do banco e da configuração de autenticação fora do repositório antes de alterar dados.
- A simplificação dos demais fluxos e a migração para o servidor de intranet ainda não foram concluídas.

## Bloqueio e sessão locais

- No SQLite, cinco falhas bloqueiam apenas a conta por cinco minutos; redefinir seu código pelo administrador limpa o bloqueio e encerra as sessões anteriores.
- Novas sessões locais passam a durar 12 horas. Sessões já criadas mantêm sua expiração original.

## Seleção por nome de guerra

- A tela local lista e permite buscar militares ativos antes da entrada do código; o identificador técnico permanece apenas na comunicação interna.
- Adicionados estados de carregamento, lista vazia e erro com nova tentativa. A lista é acessível sem sessão e está habilitada somente no servidor local nesta etapa.
- Substituído o teste de não enumeração de login pelo teste da lista solicitada, da seleção válida e da rejeição de nomes fora dela.

## Transição dos códigos locais

- Códigos novos ou redefinidos usam scrypt com sal individual sem pepper. Códigos anteriores continuam verificáveis com a configuração anterior, sem redefinição em massa.
- O suporte ao pepper legado ainda é necessário para contas não renovadas; sua remoção completa permanece pendente.

## Configuração local de autenticação

- Instalações novas não criam nem precisam de pepper; a instalação local recusa essa variável de ambiente.
- A configuração em arquivo continua necessária somente para códigos antigos. Os testes anteriores de criação obrigatória do arquivo foram substituídos por regressões dos casos novo e legado.

## Migração de perfis

- Adicionada migração versionada e transacional dos perfis de operador para administrador, com cópia consistente antes da alteração e revogação das sessões afetadas.
- O banco local foi migrado. A remoção do perfil antigo dos controles e da API ainda depende da próxima etapa.

## Consulta do militar na intranet

- Restringida a resposta da API aos dados necessários à escala mensal e ao histórico pessoal do militar, sem registros administrativos ou hashes de reconhecimento.
- A escala de consulta do militar apresenta o mês atual; administrador mantém a visão completa.
- Adicionados testes de regressão de API e navegador com dados fictícios.

## Reativação do efetivo na intranet

- A gravação do efetivo e a atualização das contas SQLite agora compartilham uma transação: desligamento revoga sessões, reativação preserva o código e mudanças de perfil revogam sessões anteriores.
- Acrescentados testes de conflito, rollback e reativação pela interface com dados fictícios.

## Histórico pessoal na intranet

- Exibidos os totais de serviços em fins de semana e feriados no histórico, usando os cálculos já existentes.

## Backup completo da intranet

- Adicionado download administrativo de uma cópia consistente do SQLite, incluindo contas e sem sessões ativas; a exportação JSON continua disponível.
- Testada a restauração em banco fictício, incluindo login e preservação do efetivo.

## Remoção do fluxo de convite na intranet

- Retirados os caminhos de convite da interface; o servidor interno não aceita as rotas antigas de ativação, convite, cadastro em lote ou desligamento separado.
- A criação e a alteração de contas no servidor interno exigem correspondência com o efetivo e seu perfil.

## Senha individual na intranet

- Corrigida a definição de senha para militar ativo cuja conta antiga estava desativada, com verificação de sessão e revisão e revogação das sessões anteriores.

## Documentação da intranet

- Atualizadas as orientações iniciais de instalação, backup e limitações; as instruções antigas de publicação ficaram identificadas como histórico.

## Limpeza da autenticação da intranet

- Removidas funções não utilizadas de geração, verificação e bloqueio de códigos no navegador; a autenticação e o bloqueio continuam no servidor.
- Atualizado o cache do aplicativo para distribuir o código simplificado. O site público histórico em `docs` não foi alterado.

## Preparação de restauração da intranet

- Adicionado comando interativo que cria uma cópia isolada e verifica o backup SQLite sem alterar o banco aberto.
- A cópia não contém sessões; backups com códigos legados exigem a configuração anterior. Documentado o procedimento manual para preservação e troca segura.

## Exclusão de serviços

- Gravações comuns no servidor passam a aceitar a exclusão de apenas um serviço por vez, sem alteração simultânea do efetivo; importações históricas continuam no fluxo separado.

## Preservação do administrador em importações

- O servidor recusa documentos que mudem o identificador ou removam o perfil de administrador da conta conectada, evitando a desativação involuntária da sessão ao importar.
- A confirmação da importação alerta para a substituição dos dados e recomenda baixar o backup completo antes de continuar.

## Backup anterior à importação

- O servidor local cria um backup SQLite antes de substituir o documento por importação ou restauração; se o backup falhar, a substituição é recusada.
- O backup inclui a configuração legada quando presente e deve ser protegido fora do repositório.

## Acesso por nome de guerra

- O campo de acesso aceita também o formato de login antigo quando ele corresponde a uma conta da lista autorizada; nomes desconhecidos continuam recusados.
- A orientação do campo esclarece que o nome de guerra pode ser escolhido sem prefixo.

## Registro de códigos

- A geração e a definição administrativa de códigos na intranet registram autor, horário e militar, sem guardar o código no histórico.
- Conta, registro e revisão são alterados na mesma transação; a interface atualiza a revisão antes de novas operações.

## Orientações de acesso e prontidão

- Atualizados os atalhos de acesso no README e a tabela de prontidão da intranet; os procedimentos anteriores continuam identificados como históricos.

## Sugestão de escala

- Corrigida a atualização dos militares sugeridos para que o formulário fique pronto imediatamente, mesmo quando uma transição visual demora.

## Verificação da intranet sem serviços externos

- Adicionado teste que bloqueia requisições externas durante o acesso às principais telas e a revisão local de um PDF fictício.

## Acessibilidade das telas da intranet

- Adicionado teste automatizado de acessibilidade nas telas principais dos dois perfis, com dados fictícios, nos três navegadores.

## Preparação da alternativa Apps Script

- Protegidos os caminhos de credenciais, bancos, planilhas e documentos particulares por regras Git, hook versionado e verificação no CI.
- Acrescentados configuração inicial do clasp e geração do núcleo para Apps Script a partir das regras existentes; a aplicação Google ainda não está implementada.
- Adicionadas orientações iniciais para a informática e detecção de alguns padrões de credenciais no hook e CI; a revisão de dados reais continua necessária.
- Acrescentada configuração inicial de planilha com acesso limitado ao proprietário identificado, cabeçalhos protegidos e validações; testada apenas com serviços simulados.
- Registrada a reprodução das suítes em clone temporário, sem tratar a entrega Google incompleta como aprovada.
- Iniciada autenticação Apps Script com hash iterado, bloqueio por conta e sessão temporária; testada somente com serviços simulados, sem interface ou gestão de códigos.
- Registrados timeouts intermitentes detectados no CI remoto, ainda sem causa determinada.
- Alinhado o critério de códigos fracos da versão Google ao da intranet, incluindo sequências de passo dois.
- Atualizado o diagnóstico do CI: uma execução passou, mas a instabilidade no Chromium continua pendente.
- Iniciada consulta Google protegida por sessão, limitada ao mês e ao histórico pessoal para militares, sem retornar hashes ou sais.
- Acrescentadas operações iniciais para administrador, geração de códigos e troca pelo próprio usuário, com testes simulados de autorização e revogação de sessões.
- Iniciado lançamento de serviços com validação no servidor e gravação agrupada pela API avançada do Google Sheets.
- Acrescentadas troca, exclusão e desfazer de serviço no Apps Script, com validação e testes simulados.
- Iniciado cadastro do efetivo com controle de perfil e desligamento; identificadores de serviço não são reutilizados após exclusão.
