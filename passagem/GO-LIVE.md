# Roteiro de go-live

## Instalação da intranet — direção atual

Não altere a publicação pública. Use uma máquina autorizada, restrinja a porta no firewall à rede interna e mantenha o computador ligado enquanto o serviço for necessário. HTTP não protege os dados contra observação na rede.

1. Instale Node.js 22.13 ou superior e execute `INICIAR.bat` no Windows ou `INICIAR.sh` no Linux. A primeira instalação das dependências precisa de internet; depois, o serviço não depende de Vercel ou Neon.
2. Em banco vazio, siga a inicialização do primeiro administrador em terminal privado. Se já houver instalação, preserve o banco e sua configuração antiga; não inicialize outro banco por cima.
3. Antes de importar dados reais, teste com dados fictícios o login, o efetivo, o lançamento, a troca, a impressão e a restauração de backup. Para preparar uma cópia, use `npm run backup:preparar` e consulte o procedimento em `AMBIENTE-E-CONFIGURACAO.md`; a instalação da cópia é manual e exige parar o servidor.
4. O responsável importa o efetivo pela revisão, confere duplicidades e gera códigos pela interface. Os códigos aparecem uma vez e devem ser entregues por canal privado.
5. Guarde backups fora do repositório, com acesso restrito. Eles não são cifrados e, para códigos antigos, também é necessário preservar a configuração anterior separadamente.

Esta versão ainda não está aprovada para operação definitiva: consulte `BACKLOG.md`. Testes em dispositivos físicos, firewall e Linux nativo também permanecem pendentes.

Na tela de Efetivo, o JSON local pode ser uma lista ou um objeto com lista `militares`, com posto e nome de guerra; o vínculo pode ser informado como `EP` ou `EV`. O arquivo não aplica perfil, motorista, situação nem serviços automaticamente: confira esses campos após a revisão. Para restaurar o documento operacional inteiro, use o fluxo separado de backup.

Registros que o arquivo marca como desligados ficam desmarcados na revisão; confira a situação antes de incluí-los.

Ao restaurar um documento JSON completo, o administrador conectado deve constar ativo com o mesmo identificador e perfil administrativo. O documento substitui os dados operacionais e o histórico: baixe antes um backup completo do SQLite. Para recuperar outro estado das contas, use o procedimento de restauração do banco com o servidor parado.

O servidor da intranet também cria automaticamente uma cópia anterior em `Escala-backups` na pasta do usuário do servidor. Se a cópia falhar, a substituição é recusada. Essas cópias não são cifradas e podem conter sessões; restrinja o acesso, verifique o espaço disponível e use o procedimento de preparação para remover sessões antes de restaurar.

## Histórico da proposta anterior

As instruções abaixo são históricas e não se aplicam à instalação intranet atual.

**Atualização de 02/12/2026:** a visibilidade privada foi confirmada; a revisão dos arquivos e histórico continua obrigatória.

Ordem obrigatória. Não pule etapas nem use dados reais em preview.

1. Tornar o repositório privado e verificar a visibilidade. Revisar arquivos rastreados e o histórico com o responsável; não reescrever histórico sem decisão formal de incidente.
2. Autenticar o Neon CLI. O `neon init` anterior não verificou a conta; executar `neon login` e terminar o fluxo no navegador, se solicitado.
3. Criar branches/bancos isolados de preview e produção. Usar ambientes Vercel diferentes e conexões/segredos distintos.
4. Completar migrações versionadas, papel de banco mínimo, criptografia e backups antes de provisionar dados.
5. Cadastrar os segredos exigidos somente no ambiente apropriado, sem colocá-los em terminal compartilhado, arquivo rastreado ou issue.
6. Aplicar migrações primeiro em preview e executar `npm run build`, `npm test`, `npm run test:vitest` e Playwright nos três motores.
7. Validar `curl -I` e `/api/saude`, CSP, `no-store`, sessão, CSRF, bloqueios, RBAC, importação sintética, impressão, offline e restauração. O deploy observado ainda responde 404 nas rotas `/api`.
8. Executar Lighthouse, axe em todas as telas e teste de carga com dados fictícios no preview.
9. Resolver todos os itens P0/P1 de `BACKLOG.md`, revisar a privacidade dos dados e obter aprovação dos responsáveis.
10. Mesclar somente após gates aprovados; aplicar migrações de produção em passo controlado.
11. Criar o administrador inicial uma única vez. Entregar convite fora do Git e ativar PIN individual.
12. O proprietário importa o efetivo real pela tela de revisão; verificar duplicados e confirmar antes de aplicar. Não criar PINs/contas em lote.
13. Emitir convites individuais e compartilhar cada um pelo canal institucional aprovado.
14. Confirmar o deploy e repetir o smoke test em produção. Se qualquer gate falhar, permanecer no modo local.

## Reversão

Reverter o deploy para a versão anterior pela operação normal da plataforma, manter o banco sem migrações destrutivas e restaurar um backup somente após teste. Voltar `MODO_DADOS` para `local` em uma linha só será possível depois que esse seletor estiver implementado; ele não existe atualmente.

## Monitor de disponibilidade

Configure um monitor HTTP gratuito para consultar `GET /api/saude` periodicamente e enviar alerta ao responsável em falhas consecutivas. Não forneça cookies, credenciais ou parâmetros pessoais ao monitor. No estado atual a URL pública retorna 404, então primeiro publique e valide a Function em preview.

## Atualização: senhas individuais

A decisão mais recente substituiu convites na interface por senhas definidas individualmente pelo administrador. O usuário deve alterar sua senha após entrar. A API de convites permanece para compatibilidade, mas não aparece na tela de login. Para bootstrap local, consulte `AMBIENTE-E-CONFIGURACAO.md`; o fluxo Neon ainda precisa ser validado em preview.
