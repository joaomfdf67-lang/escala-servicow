# Escala de Serviço

> **Direção atual:** servidor interno Node.js e SQLite, sem convite no login. Para iniciar e conhecer as limitações, consulte [Leia-me primeiro](passagem/LEIA-ME-PRIMEIRO.md). As instruções abaixo sobre Vercel, Neon e convites descrevem a versão anterior preservada e não são o procedimento atual da intranet.

Aplicação de escala com frontend estático e API de autenticação/dados protegidos. A API Vercel usa Postgres via Neon; o modo local usa SQLite.

## Deploy no Vercel

Conecte um banco Neon persistente ao projeto e configure as variáveis de ambiente em Production e Preview:

- `DATABASE_URL`: URL privada de conexão com o Neon.
- `ESCALA_ORIGIN`: origem exata do site, sem caminho ou barra final, por exemplo `https://escala-servico-eight.vercel.app`.
- `ESCALA_PIN_PEPPER`: segredo aleatório de 32 bytes codificado em Base64. Guarde em um gerenciador de segredos; nunca o coloque no repositório.

Com `DATABASE_URL` e `ESCALA_PIN_PEPPER` disponíveis somente no ambiente local, execute:

1. `npm run migrate:neon`
2. `npm run bootstrap:neon -- grafex.nome-do-admin`

O bootstrap imprime um convite único, válido por 24 horas. Entregue-o por canal privado. Após publicar, `GET /api/session` deve responder `401` com JSON quando não houver sessão; `404` significa que a Function ainda não está implantada/roteada.

O administrador ativa sua conta com o convite, define um PIN de 4 dígitos e importa o JSON inicial pela tela de inicialização. Esse arquivo deve incluir o administrador como militar ativo e ser enviado apenas ao servidor. Depois, use **Criar convite de acesso** na tela Efetivo para provisionar contas e entregar os convites individualmente.

Não publique efetivo, escalas, backups ou convites em arquivos estáticos, issues ou no Git. `docs/dados.json` não é fonte da aplicação autenticada e não deve conter dados reais. O frontend não mantém dados de escala ou sessão em `localStorage`; o service worker não armazena respostas da API.

## Desenvolvimento local

Requer Node.js 22.13 ou superior. `npm run start:api` inicia a API local usando SQLite, mas o frontend e `/api` precisam ser servidos na mesma origem; use um proxy local que encaminhe `/api` para `127.0.0.1:3000`. Defina `ESCALA_ORIGIN` para essa origem. Para a primeira conta local, use `npm run bootstrap:admin -- grafex.nome`; o banco padrão fica em `.local-data/escala.sqlite`.

Em produção fora do Vercel, use HTTPS, proxy reverso na mesma origem e armazenamento persistente/protegido para o SQLite e `ESCALA_PIN_PEPPER`.

O limite de tentativas usa `x-forwarded-for` quando a API está atrás de um proxy confiável. No backend local, defina `ESCALA_TRUST_PROXY=1` somente se o proxy sobrescrever esse cabeçalho com o IP verificado do cliente; caso contrário, deixe a opção desativada. A Function Vercel usa o cabeçalho fornecido pela plataforma.

## Segurança e testes

As sessões usam cookie `HttpOnly`, `SameSite=Strict`, expiração de 8 horas e validação de origem nas requisições POST. PINs são derivados com scrypt e pepper; tentativas são limitadas no servidor. A API valida papel e associação ativa ao efetivo antes de servir ou salvar os dados.

Execute `npm test`, `npm run test:vitest` e `npm run test:e2e`. O conjunto E2E cobre fluxos de interface com uma API de teste isolada; testes do servidor exercitam autenticação, autorização e revisões.

## Operação em rede interna

O backend SQLite é uma alternativa para instalação em servidor interno, atrás de proxy reverso HTTPS e firewall institucional. A configuração atual escuta somente em loopback e exige que a interface e `/api` sejam servidos na mesma origem. Vercel/Neon é hospedagem externa e não deve ser tratada como intranet. O status técnico está em `/status.html`. Consulte `passagem/ARQUITETURA.md` e `passagem/GO-LIVE.md`; não use dados reais até os gates estarem aprovados.

## Login neste computador

Abra `INICIAR.bat` no Windows ou execute `./INICIAR.sh` no Linux. Depois, abra o endereço informado, escolha o nome de guerra na lista e informe o código individual. Em uma instalação nova, o primeiro administrador é preparado no terminal privado; após entrar, ele cria seu registro ou importa um backup revisado. Consulte o [procedimento atual](passagem/AMBIENTE-E-CONFIGURACAO.md#procedimento-atual-para-a-intranet).

HTTP e SQLite não são cifrados pela aplicação. Restrinja a rede e proteja os arquivos e backups.

## Senhas individuais

O administrador define ou gera códigos na tela Efetivo; cada usuário pode alterar o próprio código depois de entrar. Os códigos gerados são mostrados uma vez e devem ser entregues em particular. Para recuperar o administrador, consulte [Ambiente e configuração](passagem/AMBIENTE-E-CONFIGURACAO.md#recuperação-do-administrador-na-instalação-atual).

## Entrega à informática

Consulte [as alternativas e seu estado atual](entrega/LEIA-ME-INFORMATICA.md). A versão Google Apps Script ainda não está pronta para uso.
