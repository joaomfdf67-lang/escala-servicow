# Decisões e mudanças de rumo

## Revisão de efetivo sem IA

A importação usa leitura local do PDF ou JSON na intranet, sem painel de IA. Nomes de guerra em coluna explicitamente identificada dispensam negrito; campos desconhecidos ou contraditórios seguem para revisão. A pessoa responsável deve comparar resultado e documento, pois layouts desconhecidos podem não ser reconhecidos.

## Senhas individuais e apresentação

A intranet permite senhas de 8 a 128 caracteres além dos PINs existentes. A primeira credencial é atribuída pelo administrador; a pessoa autenticada pode trocá-la, e o administrador pode redefini-la se necessário. Não há cadastro por nome sem comprovação. As sessões anteriores são revogadas.

A versão estática histórica não possui autenticação de servidor e continua insegura; corrigir o texto de PIN duplicado não elimina essa limitação. O aviso foi mantido e a senha nova não funciona nessa versão.

O título de acesso das duas interfaces existentes fica centralizado e sem faixa de cor distinta.

## Interface Google experimental

A alternativa Google passa a ter uma interface inicial de consulta, independente da intranet SQLite, sinalizada como incompleta. A consulta inclui o mês solicitado e os serviços pessoais de qualquer perfil para manter o histórico do administrador; isso não comprova integração real com serviços Google.

Uma nova verificação contradiz a confirmação anterior de privacidade: a API pública informa que o repositório está público. Até restabelecer a privacidade e revisar a exposição, não enviar novas alterações.

**02/12/2026:** o projeto foi transferido para `C:\Users\User\Desktop\Escala`; arquivos que já estavam no destino foram preservados em `C:\Users\User\Desktop\Escala-backup-anterior`, fora do projeto e do Git. O repositório foi tornado privado. A branch anterior permanece intacta e a branch de publicação parte da mesma base sem reproduzir identificadores de teste coincidentes com dados do efetivo. e mudanças de rumo

1. **Aplicação local inicial:** o projeto começou como frontend estático com armazenamento local e fluxo de desbloqueio.
2. **Remoção da frase-senha:** uma decisão posterior removeu a frase-senha e adotou login individual `grafex.nome` com PIN.
3. **Efetivo:** a unicidade do nome de guerra passou a ser global, sem distinção por caixa ou acentuação; duplicados de importação exigem revisão.
4. **Escalas:** guarda e motorista passaram a ter listas e contagens separadas; o intervalo mínimo e as regras de elegibilidade são mantidos no domínio.
5. **Backend:** foi iniciado um modo com API, contas por convite, PIN com scrypt, SQLite local e Postgres Neon em Vercel.
6. **Publicação:** a URL pública da aplicação foi usada para configurar Vercel; a existência dessa URL não prova isolamento de intranet.
7. **Última especificação:** a solicitação mais recente exige preservar alternativas locais, adicionar criptografia local e validar o primeiro acesso por frase-senha. Essa direção prevalece, mas os recursos ainda precisam ser implementados e testados; a implementação atual não deve ser descrita como compatível até isso ocorrer.
8. **Privacidade:** nenhum dado pessoal deve ser acrescentado ao Git. A visibilidade atual do remoto foi encontrada como pública; pushes estão bloqueados até a privacidade ser restabelecida e verificada.
9. **Hardening local:** rotas POST exigem Origin e `X-Escala-CSRF`; sessões usam cookie `__Host-`; erros da API são logados sem mensagens potencialmente pessoais. A configuração Vercel agora declara `gru1`, cabeçalhos e `no-store`, mas ainda não foi implantada.
10. **Saúde:** `/api/saude` verifica os armazenamentos disponíveis e `/status.html` apresenta somente disponibilidade. O endpoint foi testado localmente; o deploy público observado ainda retorna 404 para `/api/saude`.
11. **Neon:** a configuração declarativa protege o branch default e expira branches novas após sete dias. `neon init` só vinculou configuração offline e falhou autenticação; não executar deploy nem migrações.

Mudanças futuras devem acrescentar decisões aqui, sem apagar o histórico.

12. **Incidente de login:** o efetivo autorizado não está na versão estática publicada. A recuperação será feita pelo backend protegido, após gates e importação revisada pelo responsável, sem publicar o backup real ou liberar acesso apenas pelo nome.
13. **Acesso local:** foi adicionada uma instalação SQLite restrita a `127.0.0.1`. Para compatibilidade de navegadores com HTTP de loopback, o cookie local não usa `Secure`; produção permanece inalterada e acesso pela rede continua exigindo HTTPS e controles apropriados.
14. **Ativação Neon:** a sessão é criada na mesma consulta que consome o convite, mas o perfil retornado vem da conta atualizada. Foi criada uma branch isolada de teste no Neon, com dados sintéticos; produção não recebeu migrações nem dados.
15. **Recuperação local:** após a inicialização com o login de exemplo, a conta ainda não ativada foi corrigida para o único administrador ativo já definido no backup local validado. O convite e os bloqueios existentes foram preservados; o responsável continua escolhendo seu PIN e revisando a importação.
16. **Senhas em vez de convite na interface:** por decisão mais recente, o administrador define a senha inicial individualmente e o usuário pode alterá-la após entrar. O campo de convite foi retirado da tela; as rotas anteriores permanecem por compatibilidade. Trocas e redefinições revogam sessões e convites pendentes.
17. **Envio pela CLI da Vercel:** usar lista explícita de arquivos necessários e excluir configurações, bancos locais e arquivos privados. O teste utiliza a interpretação de padrões do Git e não comprova o conteúdo efetivamente enviado pela Vercel; validar antes de implantar.
18. **Nova direção para intranet:** o proprietário autorizou remoções e refatorações após a preservação da versão completa. A produção pública existente não deve ser alterada. O primeiro passo recupera o administrador na instalação atual; não significa que o modelo simplificado já esteja implementado.
19. **Bloqueio e sessão locais:** a instalação SQLite usa bloqueio por conta de cinco minutos e sessão de 12 horas. A implementação anterior da função Neon permanece preservada durante a transição e o site público não foi alterado.
20. **Seleção do efetivo antes do login:** a instalação local oferece lista pesquisável de nomes ativos sem sessão, conforme a nova especificação de intranet. Isso altera a decisão anterior de não permitir enumeração; o acesso à rede deverá ser restrito ao ambiente autorizado.
21. **Transição dos hashes:** códigos locais novos usam scrypt com sal individual e marcador de versão no valor armazenado. Os códigos legados permanecem válidos e usam a configuração anterior até serem renovados; o arquivo legado não deve ser apagado prematuramente.
22. **Configuração local:** a instalação nova dispensa pepper e não aceita a variável de ambiente anterior. Um banco com códigos antigos exige o arquivo legado original; a ausência desse arquivo interrompe a inicialização explicitamente.
23. **Migração dos perfis:** o banco local recebeu uma migração transacional, registrada por versão e precedida de backup consistente, convertendo operadores em administradores. A aplicação ainda precisa impedir a criação do perfil anterior.
24. **Dois perfis na interface e na API local:** somente militar e administrador são oferecidos para contas novas. Dados importados com perfil antigo são normalizados antes da gravação; a inicialização interrompe com instrução explícita se encontrar perfil antigo no banco. A migração de contas e as permissões completas continuam exigindo validação durante a simplificação.
25. **Correção de perfis reaparecidos:** a migração de perfis pode ser executada novamente caso registros antigos reapareçam. Cada execução continua precedida de backup e é transacional, sem duplicar o registro de versão.
26. **Reconhecimento sem contexto seguro:** na ausência de SubtleCrypto, o nome normalizado e o sal são enviados à API da mesma origem, com sessão administrativa e proteção CSRF, para calcular o mesmo hash. A rota não armazena nem registra o nome. HTTP não protege o tráfego de observadores da rede.
27. **Acesso de rede opt-in:** `ESCALA_INTRANET=1` escuta em todas as interfaces e aceita apenas os IPv4 privados encontrados na inicialização; Host e Origin devem corresponder. O padrão continua restrito ao computador até a instalação e os controles de rede estarem prontos. Firewall restrito e proteção de transporte são responsabilidades operacionais.
28. **Inicialização assistida:** os inicializadores habilitam explicitamente a intranet, instalam dependências se ausentes e preparam o primeiro administrador somente em banco vazio, em terminal privado. Novas instalações usam `data/escala.db`; o banco legado existente tem prioridade e não é movido nem substituído.
29. **Primeiro efetivo sem arquivo:** após entrar em um banco ainda sem efetivo, o administrador pode cadastrar seu próprio registro pela interface e começar do zero, ou continuar importando um JSON existente. A criação exige correspondência com a conta conectada e não substitui dados já salvos.
30. **Códigos gerados:** a API SQLite gera códigos individualmente ou em lote de até 250 militares ativos, excluindo o administrador solicitante. Os hashes são gravados em transação após conferir a revisão e a sessão; bloqueios e sessões anteriores dos destinatários são limpos. Os códigos são exibidos somente na resposta e na tela temporária.

## Consulta do militar — 03/12/2026

Para a intranet, a API limita o documento entregue ao militar aos serviços do mês e aos seus próprios serviços, sem registros administrativos nem dados de reconhecimento. A tela de escala do militar mostra o mês atual; o histórico pessoal permanece completo. O administrador continua recebendo o documento integral.

## Situação do efetivo e conta — 03/12/2026

No servidor SQLite integrado, efetivo e contas são atualizados na mesma transação e a sessão administrativa é verificada novamente durante a gravação. Reativar o mesmo registro com o mesmo nome recupera o acesso com o código anterior; mudança de nome não transfere o código para outra conta. Sessões antigas são revogadas no desligamento e na mudança de perfil.

## Totais do histórico — 03/12/2026

O histórico pessoal também exibe separadamente fins de semana e feriados, reaproveitando os cálculos já existentes. Assim como os demais totais atuais, eles consideram os serviços pessoais registrados, inclusive futuros.

## Backup completo — 03/12/2026

Além do JSON operacional, o administrador pode baixar uma cópia consistente do SQLite com as contas, sem sessões ativas. O arquivo não inclui a configuração externa exigida por códigos legados; ela deve ser preservada separadamente enquanto ainda existir necessidade. Os arquivos não são cifrados e devem ficar em armazenamento privado.

## Rotas antigas de acesso — 03/12/2026

O servidor interno não disponibiliza ativação por convite, emissão de convites, cadastro separado em lote nem desligamento separado. A interface de login usa apenas o código definido pelo administrador. Na rota de contas remanescente, o militar e seu perfil devem corresponder ao efetivo já salvo. O código da infraestrutura anterior ainda existe para a versão preservada e testes legados.

## Definição de senha individual — 03/12/2026

Ao definir uma senha para um registro ativo, o servidor SQLite cria ou reativa a conta correspondente em transação, verifica sessão e revisão e encerra sessões anteriores. A senha escolhida não é devolvida pela API.

## Passagem para a intranet — 03/12/2026

As instruções de entrada destacam o fluxo atual; orientações anteriores permanecem identificadas como histórico e não devem substituir a decisão mais recente.

## Infraestrutura antiga — 03/12/2026

Os adaptadores, a configuração de deploy, os comandos e as dependências específicos de Vercel e Neon foram retirados da branch atual, junto com os testes exclusivos desses componentes. Permanecem preservados em `arquivo-completo`; a publicação existente não foi alterada. O servidor SQLite e os controles de autenticação antigos ainda necessários à transição permanecem.

## Roteiro de operação — 03/12/2026

O roteiro e a prontidão apresentam a intranet antes do histórico de publicação. A instalação definitiva continua condicionada à conclusão e à verificação das pendências.

## Validação de trocas — 03/12/2026

Para alterações normais, a API verifica elegibilidade, intervalo, registro de troca e autoria usando a revisão salva; o SQLite rejeita uma gravação concorrente. A importação e a restauração explícitas preservam dados históricos sem reaplicar as regras atuais e, por isso, são uma exceção disponível ao administrador. A validação de novos lançamentos e o controle dessa exceção permanecem pendentes.

## Validação de lançamentos — 03/12/2026

Novos serviços normais são validados contra o efetivo e as escalas salvos. A restauração imediata de uma exclusão usa uma cópia temporária em memória, vinculada à sessão por dez segundos, para preservar serviços históricos que não satisfazem as regras atuais. Ao reiniciar o servidor essa possibilidade temporária desaparece; o botão da interface permanece disponível por sete segundos. A exceção de importação histórica continua pendente de proteção adicional.

## Atualização do cache — 03/12/2026

O cache do service worker foi versionado novamente para substituir os arquivos antigos da interface, que não identificavam importações históricas explicitamente. A atualização foi testada nos três navegadores.

## Conexão com a intranet — 03/12/2026

Uma falha de comunicação não informa mais que o login local foi desativado. A interface orienta verificar a conexão com o servidor; o esqueleto pode abrir em cache sem disponibilizar dados ou operações offline.

## Revisão de nomes repetidos — 03/12/2026

Todas as ocorrências de nome de guerra repetido em uma importação começam desmarcadas. A revisão preserva o vínculo explicitamente informado no JSON; nomes completos não são gravados no documento operacional.

## Arquivo local de efetivo — 03/12/2026

O administrador pode selecionar JSON local de até 5 MB contendo uma lista ou um objeto com lista `militares`. Somente identificação e vínculo passam à revisão; configurações de acesso, motorista, situação e serviços não são copiados automaticamente. O arquivo não é enviado a serviços externos.

Registros identificados como desligados no arquivo ficam desmarcados para revisão, evitando sua inclusão automática como ativos.

## Registro administrativo simples — 03/12/2026

O servidor acrescenta ao histórico existente a autoria, o horário e a descrição de alterações de serviço e importações/restaurações. O militar não recebe esse histórico. Não é uma trilha imutável: a restauração pode substituir registros anteriores e algumas ações de conta ainda não são registradas.

## Documentação de segurança e requisitos — 03/12/2026

Requisitos, segurança e privacidade passam a destacar primeiro a direção da intranet e identificam a proposta anterior como histórico. Os riscos e pendências permanecem explícitos.

## Ajuda e informações — 03/12/2026

As telas Ajuda e Sobre descrevem o login por nome de guerra e código, a separação das escalas e a necessidade de restringir o HTTP à rede autorizada.

## Autenticação apenas no servidor

As funções antigas e não utilizadas de códigos e bloqueio no navegador foram removidas da intranet. O site público histórico não foi modificado.

## Preparação de restauração isolada

A restauração começa por uma cópia verificada em nova pasta privada, sem sobrescrever o banco ou sua configuração em uso. A substituição permanece um passo manual com o servidor parado, preservando o conjunto anterior.

## Exclusão comum de serviços

Uma gravação comum pode excluir somente um serviço por vez e não pode combinar a exclusão com alteração do efetivo. A restauração histórica continua identificada separadamente.

## Identidade do administrador ao restaurar JSON

Uma importação de documento deve manter o administrador conectado ativo, com o mesmo identificador e perfil administrativo. Backups que não preservem essa identidade exigem recuperação separada do banco completo.

## Cópia anterior à importação de documento

O processo da intranet cria uma cópia consistente antes da substituição por importação. Uma falha na cópia impede a gravação, e uma revisão concorrente continua sendo rejeitada. O backup não é cifrado e pode conter sessões; a preparação de restauração as remove.

## Compatibilidade do campo de acesso

O nome de guerra permanece a opção principal. Para evitar bloqueio de quem usa o formato antigo, o campo também o reconhece quando corresponde exatamente a um candidato autorizado; ele não cria contas nem altera códigos.

## Registro administrativo de códigos

Geração e definição de códigos pelo administrador acrescentam registro ao documento na mesma transação que atualiza as contas. O histórico não contém o código e a revisão é incrementada, evitando que outra gravação apague o registro inadvertidamente.

## Orientações de continuidade

Os atalhos de login do README direcionam para o procedimento atual da intranet, e a tabela principal de prontidão reflete as últimas validações. Os riscos e a decisão histórica permanecem identificados.

## Atualização da sugestão

O formulário aplica a sugestão imediatamente, sem aguardar uma transição visual; outras transições continuam inalteradas.

## Verificação de isolamento de rede

Um teste automatizado bloqueia e contabiliza requisições fora da origem da intranet durante o login, navegação principal e revisão de PDF fictício. Isso não substitui a configuração do firewall ou os testes em dispositivos físicos.

## Acessibilidade por perfil

O teste percorre as telas principais com contas fictícias dos dois perfis e verifica violações sérias ou críticas com axe. A Ajuda do militar é acessada a partir da tela inicial, sem acrescentar opções administrativas à navegação.

## Alternativa Apps Script

A versão Google será separada da intranet SQLite. A publicação existente deve permanecer intacta. O hook versionado e o CI bloqueiam tipos e locais de arquivos privados conhecidos; essa verificação não identifica todos os segredos ou dados reais inseridos em arquivos comuns.

O núcleo Apps Script é gerado a partir das regras existentes, sem alterar a fonte usada pela intranet. O manifesto começa com acesso restrito ao domínio; não há implantação até a aplicação e os controles estarem completos.

As orientações de entrega distinguem a intranet da nuvem Google e não apresentam a implementação pendente como pronta. O CI também procura alguns formatos conhecidos de credenciais; dados reais em arquivos comuns ainda exigem revisão humana.

A configuração inicial da planilha exige identificação do proprietário, usa bloqueio e não recria uma configuração existente. Um erro durante a criação pode deixar uma planilha sem vínculo, a ser inspecionada pelo proprietário. O comportamento real no Google e as permissões institucionais ainda precisam ser comprovados.

Um clone novo foi utilizado para comprovar a reprodução das suítes existentes sem depender dos arquivos locais do projeto. Esta verificação parcial não substitui o aceite da entrega nem uma implantação Google funcional.

A autenticação Google começou com HMAC iterado, sal individual e segredo de script, bloqueio por conta e sessão em cache com limites de inatividade e duração total. O cache pode eliminar sessões antes do prazo. Os componentes são incompletos e foram exercitados apenas com serviços simulados; não há criação ou renovação de códigos nem integração à interface.

Falhas intermitentes de timeout no Chromium do GitHub Actions foram registradas sem relaxar os testes existentes ou presumir que o CI esteja estável.

Uma execução posterior de CI passou e outra falhou; os resultados mistos não comprovam estabilidade. Uma das falhas retornou também uma lista vazia na medição do teclado.

O critério de códigos fracos do Apps Script segue o da intranet, para evitar que uma versão aceite sequências recusadas pela outra.

A primeira consulta Apps Script valida a sessão no servidor e devolve serviços do mês e, ao militar, seus serviços históricos. Ela não devolve credenciais; ainda não há telas ou gravação operacional e a implementação só foi testada com dados e serviços simulados.

As operações iniciais de códigos são restritas ao proprietário identificado ou ao administrador autenticado. A mudança do hash invalida sessões existentes. Os códigos são retornados uma vez ao chamador, não gravados nem enviados ao log; ainda falta uma interface segura para exibi-los, inclusive na recuperação pelo editor.

O lançamento Apps Script valida as regras existentes sob bloqueio e usa uma solicitação `batchUpdate` do serviço avançado Sheets para acrescentar serviço, itens e registro juntos. A ativação e o comportamento real do serviço no Google ainda precisam ser comprovados.

Trocas e exclusões também usam alterações agrupadas sob bloqueio. Uma exclusão pode ser desfeita pela mesma sessão administrativa em até dez segundos, se o serviço e seus militares continuarem compatíveis com a restauração. O cache pode expirar antes; nenhuma operação foi comprovada no Google.

O cadastro inicial valida nome único e protege a identidade do administrador conectado. Desligar limpa a credencial; reativar exige gerar novo código. Um contador reservado antes da gravação impede reutilizar identificadores de serviços excluídos; falhas de gravação podem deixar lacunas na numeração.
