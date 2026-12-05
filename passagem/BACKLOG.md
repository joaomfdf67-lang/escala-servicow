# Backlog de prontidão

## Importação do efetivo

- Testar o PDF específico informado pelo responsável em ambiente privado: ele não foi disponibilizado nesta tarefa. Conferir quantidade, postos, vínculos e nomes antes de aplicar; documentos digitalizados precisam de OCR local.
- A alternativa estática histórica continua insegura e a alternativa Google permanece incompleta; não tratá-las como implantação validada da intranet.

## Senhas e interface

- A nova senha individual funciona no servidor SQLite, não na versão estática histórica nem na alternativa Google. A publicação deve usar um servidor operacional antes de permitir dados reais.
- O site estático continua permitindo cadastro sem comprovação de identidade; não usar para acesso real. O aviso permanece visível até substituir esse fluxo por autenticação no servidor.
- O transporte HTTP da intranet não cifra senhas em trânsito; a rede precisa de proteção ou HTTPS antes de uso sensível.
- O endereço público observado ainda serve arquivos antigos e retorna 404 para a API de sessão; publicação do servidor e teste ponta a ponta continuam pendentes.

## Alternativa Google — etapa experimental

- P0: a API pública do GitHub confirmou que o repositório está público. Interromper pushes e revisar a exposição do histórico; restabelecer privacidade antes de qualquer novo envio.
- Acesso e consultas pessoais iniciais estão implementados com testes simulados; falta testar o serviço real em uma conta Google autorizada.
- Continuam pendentes as telas administrativas, importação com revisão, sugestão, backup e restauração, impressão e a validação completa de segurança e operação. Não usar dados reais nem implantar como produto final.
- A interface ainda não apresenta todos os totais do histórico, insígnias ou estados de erro e acessibilidade completos; o teste de largura cobriu apenas o fluxo inicial em 320 px.

**Atualização de 02/12/2026:** a visibilidade privada foi confirmada; continua pendente a revisão dos dados e do histórico que já estiveram expostos.

Itens restantes; prioridades bloqueiam o go-live até conclusão e evidência.

## Concluído localmente nesta tarefa

- Cabeçalho CSRF adicional e cookie de sessão com prefixo `__Host-`.
- Respostas de erro da API estruturadas sem mensagem livre.
- `vercel.json` declara região `gru1`, cabeçalhos e `no-store` para `/api`.
- Endpoint `/api/saude`, página `/status.html`, build preflight e fixture fictícia com 40 registros.
- Tela Ajuda por perfil, com E2E e axe aprovados nos três motores.
- Documentação de passagem, instruções permanentes e templates de contribuição.

Esses itens ainda precisam ser comprovados no deploy depois de resolver a privacidade do repositório.

| Prioridade | Item | Critério de conclusão |
|---|---|---|
| P0 | Tornar o repositório privado e revisar dados/histórico | Visibilidade privada confirmada; responsável revisa dados existentes sem publicá-los |
| P0 | Autenticar Neon e provisionar preview/prod separados | CLI autenticada; conexões e segredos separados, sem valores em Git |
| P0 | Implementar migrações versionadas e privilégio mínimo | Migração rastreável, banco de teste real, rollback documentado e papel restrito |
| P0 | Completar autorização e regras no servidor | Matriz militar/escalante/admin/anônimo, IDOR e regras em transação cobertas |
| P0 | Cifrar dados pessoais em repouso | AES-256-GCM, índice cego para unicidade e rotação de chave testados |
| P0 | Sessões completas e bootstrap protegido | Cookie host-only, inatividade/expiração absoluta, rotação/revogação e bootstrap de uso único |
| P1 | Recuperar alternativa local solicitada | `MODO_DADOS` e fluxo local criptografado por frase-senha cobertos por regressões |
| P1 | Importar efetivo real pela tela de revisão | Teste sintético ponta a ponta; duplicados desmarcados; sem exportar dados para Git |
| P1 | Trilha de auditoria append-only e logs sem PII | Imutabilidade testada; eventos sem valores pessoais |
| P1 | Backup e restauração | Exportação cifrada, restauração automatizada e resultado comprovado |
| P1 | Provar fluxo de ajuda no deploy | Tela e E2E local concluídos; validar depois que a API for publicada |
| P1 | Testes de produção/aceite | Postgres real, três browsers, mobile, CSP, cabeçalhos, API, bloqueio, sessão e fluxo ponta a ponta |
| P1 | Metas de qualidade | Lighthouse >95, LCP <1,5 s, CLS <0,05, tarefas <50 ms, axe sem violações sérias |
| P2 | Operação e intranet | Monitor com alerta, firewall, configuração TLS e instalação local repetível |
| P2 | Experiência integral | Estados de erro/carregamento/vazio/expiração, impressão A4 e zoom 200% em todas as telas |

Issues correspondentes não foram abertas: o remoto foi encontrado público e `gh` não está instalado. Não publique issues até tornar o projeto privado e verificar a visibilidade.

## Incidente de login — 02/12/2026

- P0: a versão publicada não tem o efetivo autorizado e não dispõe de API operacional. Concluir os gates de segurança e testar o backend em preview antes de publicar; depois o responsável deverá importar o efetivo pela revisão e emitir convites individuais.
- Não transportar o efetivo real para Git, assets públicos, arquivos de teste ou logs, e não permitir cadastro por nome sem comprovação.

## Login local — 02/12/2026

- Implementado servidor limitado a loopback com API SQLite e interface na mesma origem; a configuração do administrador e a importação revisada do efetivo são passos do responsável.
- Permanecem pendentes criptografia local em repouso, controles de intranet e a correção do deploy público.

## Ativação Neon — 02/12/2026

- Corrigido o uso de coluna inexistente na ativação; teste de regressão com adaptador simulado aprovado.
- P0: a Function e o banco ainda precisam ser configurados e testados ponta a ponta em preview. `DATABASE_URL` não aparece nas variáveis Production nem Preview da Vercel; Preview também não tem as demais variáveis necessárias.
- P0: cumprir os gates antes de modificar a produção; nenhuma migração ou importação real foi aplicada nela.

## Recuperação local — 03/12/2026

- Corrigida a conta inicial criada com login de exemplo, preservando convite e bloqueios. A instalação local responde e continua limitada ao mesmo computador.
- P0: o administrador precisa concluir a ativação e revisar o arquivo antes da importação. O bloqueio por tentativas deve expirar normalmente; não contorná-lo.
- P0: a publicação externa permanece inalterada e não deve ser confundida com a instalação local.

## Senhas individuais — 03/12/2026

- Implementados definição de senha pelo administrador e troca pelo próprio usuário; falta verificar o adaptador Neon com PostgreSQL real e publicar em preview antes de produção.
- O administrador local existente precisa ativar seu PIN inicial pela entrada protegida descrita em `AMBIENTE-E-CONFIGURACAO.md`. A importação do efetivo real permanece sob revisão do responsável.

## Alinhamento e envio — 03/12/2026

- Corrigida a centralização do teclado e testadas suas dimensões nos três motores, em larguras de 320, 390 e 1280 px e nos dois temas.
- P0: comprovar a lista efetivamente enviada pela CLI da Vercel; as regras de exclusão foram verificadas por equivalência com Git, sem deploy real.
- P0: configurar e validar preview com PostgreSQL real antes de qualquer implantação em produção. O login público permanece indisponível.

## Nova direção de intranet — 03/12/2026

Os itens antigos de Vercel e Neon ficam registrados para a versão preservada, mas não são requisitos do novo servidor interno. A versão pública existente não deve ser modificada.

- Recuperação do administrador: comando com backup e teste sintético implementado; executado para o único administrador ativo em terminal privado. A entrada real pela interface ainda não foi verificada.
- P0: migrar autenticação, perfis, bloqueio, sessão e geração individual/em lote de códigos para o modelo simplificado, preservando as contas.
- P0: unificar servidor e SQLite, suportar acesso seguro à rede interna e impedir dependências de internet, com migração e backup.
- P0: verificar e completar regras, autorização, interface, importação, histórico, impressão e backups no novo modelo.
- P1: criar inicializadores Windows e Linux e documentação de operação para a equipe sucessora.

O SQLite já aplica bloqueio por conta e sessão de 12 horas para sessões novas. A configuração de cookie para a rede interna e as demais mudanças de autenticação continuam pendentes.

A seleção pesquisável por nome está disponível no servidor local. A lista é anônima por necessidade do novo fluxo; o servidor ainda não está liberado para a rede interna e o efetivo real não foi importado.

Códigos recém-definidos no SQLite usam scrypt com sal, sem pepper; contas antigas continuam no formato legado. Falta migrar as contas restantes e eliminar com segurança a dependência da configuração anterior.

Instalações novas já dispensam pepper e a variável de ambiente não é aceita no servidor local. A migração dos códigos legados continua pendente; não apagar a configuração antiga enquanto houver contas nesse formato.

A migração versionada de operadores para administradores foi aplicada ao banco local com backup prévio. Falta retirar o perfil anterior dos controles, das rotas e da importação.

Os controles e a API SQLite agora aceitam somente militar e administrador; importações de dados antigos são normalizadas antes de salvar. Ainda faltam a revisão integral de permissões e a retirada do código de infraestrutura anterior.

A migração também corrige perfis antigos que reapareçam após sua primeira aplicação, sempre com backup prévio.

O cálculo de reconhecimento de efetivo tem alternativa via API quando SubtleCrypto não está disponível. Ainda falta validar toda a aplicação por HTTP em endereço de rede real.

O acesso por IPv4 privado pode ser habilitado explicitamente e foi testado com conta fictícia por HTTP em um endereço real desta máquina. Não foram testados dispositivos móveis físicos, firewall ou todos os fluxos nessa rede. A instalação habitual permanece restrita a loopback.

Inicializadores Windows e shell foram adicionados e testados com bancos fictícios já inicializados. A criação interativa inicial foi testada no núcleo, mas ainda não foi exercitada em uma instalação limpa com terminal real nem em Linux nativo. A importação inicial ainda exige JSON revisado contendo o administrador.

A interface agora permite iniciar o efetivo com o registro do próprio administrador sem JSON; a importação de backup inicial continua disponível.

Geração individual ou em lote e cartões de código estão implementados para SQLite. O layout foi testado em mídia de impressão simulada, não em impressora física; permanece necessária a revisão integral das permissões e dos demais fluxos.

A consulta do militar recebe somente serviços do mês atual e seus próprios serviços em outros meses, além dos militares necessários para exibi-los. Histórico administrativo, trocas e hashes de reconhecimento não são enviados a esse perfil. Ainda falta validar integralmente a autorização e as regras de gravação no servidor.

Desligamento, reativação e alteração de perfil agora sincronizam contas e efetivo em uma transação no servidor SQLite. Reativação conserva o código anterior somente para o mesmo registro e nome; após alterar um nome, o administrador precisa gerar novo código. A sincronização de outros fluxos legados ainda precisa de revisão.

O histórico pessoal agora mostra também totais de fins de semana e feriados. Outros fluxos da experiência e sua validação integral permanecem pendentes.

O administrador pode baixar um SQLite consistente com contas e dados, sem sessões, e a restauração foi exercitada em banco fictício. Ainda falta um procedimento automatizado e assistido de restauração para a instalação real; preserve separadamente a configuração necessária aos códigos antigos.

O servidor interno bloqueia as rotas antigas de convite, ativação, cadastro separado em lote e desligamento separado, e a interface não contém mais o fluxo de convite. A retirada completa dos demais componentes antigos ainda está pendente.

A definição manual de senha também recupera a conta antiga desativada de um registro ativo, sem reutilizar a senha anterior.

As orientações iniciais agora priorizam a intranet e identificam instruções antigas como histórico. Ainda é necessário revisar os demais documentos de passagem para eliminar contradições operacionais.

Os componentes específicos de Vercel e Neon foram retirados da branch de trabalho e preservados em `arquivo-completo`. A revisão dos demais fluxos legados e das regras no servidor continua pendente.

O roteiro de instalação e a tabela de prontidão agora apresentam primeiro o estado da intranet; os procedimentos de publicação anterior estão identificados como históricos.

Trocas normais são validadas no servidor contra a revisão salva e exigem registro correspondente e autoria do administrador conectado. O lançamento novo ainda não é validado no servidor; importações e restaurações históricas explícitas são exceção autorizada e podem substituir serviços e registros. É necessário definir e implementar controles que preservem essas operações sem permitir contornar as regras.

Atualização: lançamentos normais também são validados no servidor contra a revisão salva; o desfazer de exclusão restaura somente o serviço idêntico pela mesma sessão dentro de dez segundos. A exceção de importação histórica permanece e ainda exige controles adicionais.

O cache de interface foi atualizado para não servir a versão incompatível com a identificação de importações. A operação offline e o aviso de desconexão ainda precisam de verificação integral.

Atualização: o esqueleto em cache e o aviso de falha de conexão foram exercitados offline nos três motores. A consulta e as alterações continuam exigindo acesso ao servidor da intranet; dispositivos físicos ainda não foram testados.

A revisão de JSON preserva o vínculo explícito e desmarca todas as ocorrências de nomes repetidos. O fluxo foi testado com dados fictícios e SQLite; a importação real e outros formatos de arquivo ainda precisam de verificação.

A tela de Efetivo também aceita arquivo JSON local, como lista ou documento com `militares`, e encaminha os registros à revisão. A importação considera posto, vínculo e nome de guerra; perfil, motorista e situação devem ser conferidos depois. Não importa automaticamente configurações de conta nem serviços. A importação real continua sob responsabilidade do proprietário.

Registros cujo arquivo indica estado desligado são encaminhados desmarcados à revisão; o importador não os ativa automaticamente.

Lançamentos, alterações e exclusões de serviço, além de importação/restauração de dados, geram registro no histórico visível ao administrador. Esse histórico faz parte do documento restaurável: uma importação pode substituí-lo, e operações de código não são todas registradas nele. A revisão completa do registro administrativo permanece pendente.

Requisitos, segurança e privacidade agora destacam a intranet antes dos diagnósticos históricos. Revisões operacionais e de segurança continuam pendentes.

As telas Ajuda e Sobre agora descrevem o acesso por nome de guerra e código, bem como a ausência de criptografia no HTTP. A revisão integral das demais mensagens e telas continua pendente.

Foram removidas as funções de autenticação antigas e não utilizadas no navegador da intranet; a revisão de outros componentes legados continua pendente.

O comando `backup:preparar` prepara e valida uma cópia isolada sem alterar o banco aberto, preservando a configuração antiga quando necessária. A troca da instalação real continua manual e não foi exercitada com dados reais.

A API restringe exclusões comuns a um serviço por gravação sem alteração simultânea do efetivo. O fluxo de importação histórica continua podendo substituir dados e requer revisão adicional.

A importação JSON agora impede que a identidade ou o perfil do administrador conectado sejam trocados acidentalmente. O fluxo ainda substitui o documento e seu histórico; deve ser precedido por backup completo.

O servidor da intranet cria backup automático antes de importações e restaurações de documento. As cópias não são cifradas e exigem controle de acesso e gestão de espaço; a troca do banco real continua manual.

O campo de acesso reconhece o nome de guerra e o formato anterior de login, desde que correspondam à lista autorizada. A entrada com uma conta real continua dependente de verificação pelo responsável.

Geração individual ou em lote e definição manual de códigos pelo administrador da intranet agora são registradas sem o código, em transação com as contas e com revisão incrementada. Importações de documento ainda podem substituir o histórico; mudanças de senha pelo próprio usuário não geram esse registro administrativo.

Os atalhos de acesso no README e a tabela principal de prontidão foram atualizados. A revisão integral dos documentos históricos e as validações operacionais reais continuam pendentes.

Corrigida a condição de corrida na atualização visual da sugestão, reproduzida com uma transição atrasada. A validação física e a revisão integral da interface permanecem pendentes.

O acesso às telas principais e a revisão de PDF fictício foram testados com bloqueio de requisições externas nos três navegadores. Isso não comprova todos os fluxos nem o isolamento da rede física.

As telas principais dos dois perfis passaram pela análise automatizada axe nos três navegadores. Permanecem pendentes a avaliação manual de teclado, zoom, leitores de tela, estados adicionais e dispositivos físicos.

## Alternativa Apps Script

- P0: implementar e testar a aplicação Google, a autorização no servidor, o núcleo compartilhado e a interface antes de considerá-la utilizável.
- P0: revisar o histórico e o conteúdo dos arquivos existentes quanto a dados reais e segredos; a proteção por nome e extensão não substitui essa revisão.
- P0: integrar na main sem substituir alterações remotas nem alterar a publicação existente. A branch de intranet e a main divergiram.
- P1: preparar implantação, documentação de entrega, teste em clone limpo, release e issues. O clasp não está disponível nesta máquina.

O núcleo de regras, o manifesto e componentes de autenticação estão em preparação. O servidor e a interface Apps Script não estão prontos; não implantar nem importar dados reais.

O diretório de entrega contém orientações iniciais, mas o procedimento Google, backup por gatilho, pacote de release e teste de entrega completo continuam pendentes.

A criação das abas, validações e restrição inicial de compartilhamento tem testes simulados. Falta comprovar seu funcionamento e permissões no Google; caso a criação falhe antes de concluir, pode restar uma planilha não vinculada. A administração e as telas continuam ausentes.

Um clone limpo reproduziu as suítes após instalação das dependências. O teste completo de entrega permanece pendente porque a alternativa Google não está implementada e a instalação interativa da intranet não foi exercitada nesse clone.

Componentes iniciais de autenticação e gestão de códigos foram exercitados com serviços simulados. Ainda faltam integração das permissões às operações de dados, interface, revisão e validação no Google. Não implantar nem usar dados reais.

- P1: investigar falhas intermitentes no Chromium do GitHub Actions, incluindo timeouts e uma medição do teclado sem elementos. Uma execução posterior passou, mas outras falharam; as suítes locais completas passaram. A causa ainda não foi determinada.

O critério de códigos fracos do Apps Script foi alinhado ao da intranet e comparado de forma exaustiva. A geração e renovação ainda não foram integradas à interface nem testadas no Google.

Uma consulta de escala protegida e filtrada por perfil foi adicionada e testada em memória. Faltam as demais leituras, escritas transacionais, cache, telas e validação no Google.

Criação e recuperação de administrador, geração e troca de códigos têm testes simulados. Falta integrar e validar a apresentação única dos códigos na interface, inclusive na recuperação pelo editor, sem registrá-los em logs; faltam histórico administrativo e testes no Google.

O lançamento, as trocas e as exclusões usam validação de perfil e requisições agrupadas. Faltam testá-los no Google, além de concluir importação, backup e interface.

Cadastro e alteração do efetivo foram iniciados e testados com serviços simulados. A reativação requer um novo código. A interface, importação, auditoria completa e validação no Google permanecem pendentes.
