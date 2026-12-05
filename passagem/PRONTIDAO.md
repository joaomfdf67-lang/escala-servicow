# Prontidão do produto

## Intranet — direção atual

| Requisito | Situação | Evidência ou pendência |
|---|---|---|
| Servidor Node.js e SQLite | Parcial | Servidor integrado e inicializadores; primeira instalação interativa e Linux nativo não validados por completo |
| Login e códigos | Parcial | Nome de guerra e formato anterior, bloqueio e geração de códigos testados com dados fictícios; login real não verificado |
| Perfis e consulta pessoal | Parcial | Consulta restrita e perfis testados; revisão completa de permissões pendente |
| Guarda, motorista e trocas | Parcial | Lançamentos e trocas normais validados no servidor; importações históricas são exceção e validação integral permanece pendente |
| Efetivo e importação | Parcial | PDF e JSON local passam por revisão; teste sintético com SQLite preserva vínculo e desmarca duplicados. Efetivo real ainda não foi importado |
| Backup e restauração | Parcial | Download SQLite, backup anterior à importação e preparação isolada testados com dados fictícios; substituição da instalação real é manual e não foi exercitada |
| Rede e proteção | Parcial | Rede privada configurável; firewall e dispositivos físicos não validados. HTTP e SQLite não são cifrados |
| Testes e build | Parcial | Node 52/52, Vitest 15/15, Playwright 120/120 em três motores e build aprovado; axe nas telas principais dos dois perfis sem violações sérias/críticas; desempenho e aceitação integral pendentes |
| Interface offline | Parcial | Esqueleto e aviso de falha de conexão testados nos três motores; acesso a dados requer o servidor |
| Registro de alterações | Parcial | Escalas, importações e códigos administrativos registrados; histórico não é imutável e pode ser substituído em importações |

O produto não está aprovado para operação definitiva. As tabelas seguintes são histórico de uma proposta anterior, substituída pela intranet.

**Atualização de 02/12/2026:** o repositório está privado; a classificação de dados e a revisão da exposição anterior permanecem bloqueios.

Status baseado no código e nos testes locais desta revisão. “Pronto” descreve somente o requisito indicado, não o go-live.

| Requisito | Antes | Agora | Evidência |
|---|---|---|---|
| Escala de guarda independente | Parcial | Pronto no domínio | Testes de oito posições, elegibilidade e intervalo |
| Escala de motorista separada | Parcial | Pronto no domínio | Testes de escala e contagem independentes |
| Efetivo e importação PDF/JSON | Parcial | Parcial | Revisão PDF e JSON coberta com dados fictícios; PDF e efetivo reais não comprovados |
| Trocas e histórico | Parcial | Parcial | Regras no domínio; validação completa no servidor pendente |
| Perfis e RBAC | Parcial | Parcial | API verifica papéis; matriz militar/escalante/admin/anônimo incompleta |
| Login e convites | Parcial | Parcial | scrypt, convites de uso único e bloqueio têm testes locais; sem Neon real |
| Insígnias | Parcial | Parcial | Implementação existente; validação visual completa em telas/tamanhos não feita |
| Temas automáticos claro/escuro | Parcial | Parcial | Preferência de sistema existe; UI ainda aceita preferência manual adicional |
| PWA offline somente do esqueleto | Parcial | Parcial | SW não cacheia `/api/`; offline não foi validado em browsers nesta rodada |
| Impressão A4 | Parcial | Parcial | Regra de impressão existe; saída A4 não medida |
| Privacidade | Parcial | Bloqueado | Remoto público e dados rastreados não verificados |
| API ligada à interface | Parcial | Bloqueado | Cliente usa `/api`, mas o deploy observado responde 404 |
| Persistência Neon | Ausente | Parcial | Adaptador e testes locais; CLI sem autenticação, sem migração/deploy |
| Criptografia local e frase-senha | Ausente | Ausente | Não há modo configurável nem validação real no cliente atual |
| Segurança de sessão | Parcial | Parcial | Cookie `__Host-`, CSRF por Origin/header; inatividade/rotação ainda ausentes |
| Saúde da API | Ausente | Parcial | `/api/saude` e teste local; monitoramento externo não configurado |
| Build repetível | Ausente | Pronto local | `npm run build` valida assets PWA e sintaxe JS |
| Function na região `gru1` e headers | Ausente | Parcial | `vercel.json` declara região e cabeçalhos; o deploy público observado não os recebeu |
| Firefox e WebKit | Pronto | Pronto localmente | 48/48 testes Playwright passaram em Chromium, Firefox e WebKit; usando API mockada |
| Endpoint de saúde e status | Ausente | Parcial | `/api/saude` e `/status.html` criados; URL pública ainda responde 404 |
| Ajuda no próprio app | Ausente | Pronto localmente | Tela por perfil; E2E e axe passaram nos três motores |
| Lighthouse / carga | Ausente | Ausente | Não executados |
| Backup e restauração | Ausente | Ausente | Não há prova de backup restaurado |

## Decisão histórica da proposta anterior

**Não aprovado para go-live.** Gates obrigatórios pendentes incluem privacidade do repositório, Neon autenticado, Postgres real, migrações versionadas, segurança em repouso, testes de restauração, métricas Lighthouse e ponta a ponta no deploy.

## Incidente de login — 02/12/2026

O site publicado continua na versão estática e consulta um efetivo de 40 registros, dos quais 39 estão ativos. O login relatado não está nesse efetivo, embora exista no backup local. A API publicada responde 404 para `/api/session` e o banco padrão do projeto Neon não contém tabelas da aplicação. A solução exige concluir e testar o modo servidor antes de o responsável importar o efetivo e emitir convites individuais. Não publicar o backup nem desativar a verificação de autorização para contornar o problema.

O login local neste computador foi implementado com API SQLite e convites individuais. O administrador ainda precisa inicializar a instalação e importar o efetivo revisado; o site publicado continua inalterado. A criptografia do banco local e o acesso por intranet permanecem pendentes.

## Ativação Neon — 02/12/2026

Uma falha SQL de ativação foi corrigida e coberta por teste simulado. O PostgreSQL aceitou o `EXPLAIN` da consulta corrigida em branch de teste isolada, mas o fluxo completo com banco real e o deploy seguem sem validação. `DATABASE_URL` não consta nas variáveis de Production ou Preview da Vercel. O site público permanece inalterado e o go-live bloqueado.

## Alinhamento e envio — 03/12/2026

| Requisito | Antes | Agora | Evidência |
|---|---|---|---|
| Alinhamento do teclado de login | Parcial | Pronto localmente | Geometria e inspeção visual; três motores, duas cores e três larguras |
| Proteção de arquivos no envio Vercel | Parcial | Parcial | Lista explícita testada com Git; envio real não verificado |
| Login publicado | Bloqueado | Bloqueado | API pública ainda não foi implantada; banco e fluxo de preview pendentes |

O repositório foi novamente confirmado privado. Essa confirmação não substitui a revisão de dados e histórico anteriormente expostos.
