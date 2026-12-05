# Segurança da aplicação

## Controles implementados no código

| Controle | Implementação |
|---|---|
| Autenticação | Contas `grafex.<nome-de-guerra>`, ativação por convite de uso único e PIN individual |
| Armazenamento de PIN | scrypt, salt aleatório e pepper secreto do servidor |
| Sessões | Token aleatório armazenado como hash; cookie `HttpOnly`, `SameSite=Strict`, `Secure` em HTTPS e expiração de 8 horas |
| Autorização | Papéis verificados na API; militares não podem gravar dados; contas sem militar ativo correspondente não acessam o documento |
| Tentativas de login | Limite persistente por conta e endereço IP |
| Requisições de escrita | JSON limitado por tamanho e cabeçalho `Origin` comparado à origem configurada |
| Persistência | Postgres/Neon na Function Vercel; SQLite no backend local |
| Concorrência | Revisão otimista para impedir que uma edição sobrescreva silenciosamente outra |
| Dados no navegador | Sem fallback de escala em `localStorage`; o service worker não armazena `/api/` nem `dados.json` |
| Legado | Campos de hashes de PIN antigos são removidos das respostas e gravações da API |
| Nomes de guerra | Unicidade validada sem diferenciar caixa, acentuação ou pontuação |

## Requisitos para produção

O código local inclui a interface integrada, a Function Vercel e o adaptador Neon, mas isso não significa que o deploy público já esteja configurado. Antes de usar dados reais, conecte o banco, configure `DATABASE_URL`, `ESCALA_ORIGIN` e `ESCALA_PIN_PEPPER` em Vercel, aplique a migração, crie o administrador e publique a versão atual. Confirme que uma sessão anônima recebe `401` JSON em `/api/session` e que `/api/data` exige autenticação.

O arquivo `docs/dados.json` continua sendo um recurso estático público do repositório, não uma fonte protegida. Mantenha-o fictício/vazio e não importe nomes, escalas ou outros dados reais nele. A lista real fornecida pelo usuário ainda não foi carregada no banco.

## Riscos e cuidados restantes

- Um PIN de 4 dígitos tem baixa entropia; o bloqueio por tentativas reduz ataques online, mas não equivale a uma senha forte ou MFA. Não reutilize o PIN em outros serviços.
- O IP para o limite de tentativas vem de `x-forwarded-for` somente na Function Vercel ou quando `ESCALA_TRUST_PROXY=1`; nesse último caso, o proxy deve sobrescrever o cabeçalho com o IP verificado do cliente.
- O convite autoriza a definição inicial ou redefinição do PIN e deve ser compartilhado somente com a pessoa correta. Ele expira em 24 horas e é armazenado no banco apenas como hash.
- O administrador deve proteger backups exportados e a URL/credenciais do banco. Não envie lista real, convites, pepper ou `DATABASE_URL` a serviços externos.
- Migração, bootstrap, configuração dos segredos e deploy no Vercel exigem ação do proprietário do projeto; não foram executados pelo assistente.
