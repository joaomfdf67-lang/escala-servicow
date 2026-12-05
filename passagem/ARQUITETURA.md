# Arquitetura e estado atual

## Direção atual — intranet

O servidor integrado `server/local-start.js` serve a interface e a API na mesma origem e usa um arquivo SQLite compartilhado. O perfil militar consulta a escala mensal e seu histórico; o administrador mantém o efetivo e as escalas. A API controla sessões, perfis, revisão otimista e a sincronização transacional de contas e efetivo. A validação integral das regras de escala no servidor ainda está pendente.

Nas alterações normais, o servidor valida novos serviços e trocas contra o efetivo e a escala salvos, exige o registro de troca e verifica o administrador responsável. A exclusão permite restaurar o serviço idêntico pela mesma sessão durante dez segundos, sem reaplicar as regras atuais a um registro histórico. Importações e restaurações explícitas de documentos históricos são uma exceção autorizada ao administrador e não passam por essas regras; não são uma barreira contra um administrador que envie uma importação deliberadamente alterada.

Alterações de serviço e importações geram entradas no histórico administrativo do próprio documento; o histórico não é enviado ao militar. A restauração de um documento pode substituir entradas anteriores e o registro ainda não cobre todas as operações de conta.

Os inicializadores podem ativar o acesso por IPv4 privado, com firewall restrito. O servidor integrado usa HTTP, que não cifra o tráfego; o banco e os backups também não são cifrados. A cópia completa do SQLite não inclui a configuração externa necessária a códigos legados. Os adaptadores Vercel e Neon foram retirados da branch atual e permanecem na branch histórica `arquivo-completo`.

As seções seguintes preservam o diagnóstico anterior; em caso de conflito, prevalece esta atualização e as decisões mais recentes.

## Código presente

- Frontend estático em `index.html`, `styles.css` e `js/`.
- `js/api-client.js` comunica com `/api`; as leituras e gravações do documento são versionadas.
- `api/[...route].js` conecta a Function Vercel a Neon Postgres.
- `server/` contém API local, autenticação e armazenamento SQLite.
- `sw.js` mantém recursos da interface offline e não atende `/api/` pelo cache.
- `status.html` consulta somente `/api/saude`; a resposta não contém dados pessoais.

## Lacunas importantes

- A interface atual chama a API; não há seletor funcional `MODO_DADOS` nem evidência de que o fluxo de criptografia local por frase-senha esteja operacional.
- A persistência Neon guarda o documento completo em JSONB; nomes não estão cifrados por AES-GCM no banco.
- Migrações ainda são `CREATE TABLE IF NOT EXISTS` em código, sem histórico de versões.
- Regras de escala continuam principalmente no cliente; o servidor valida estrutura e papel, não toda a regra de negócio em transação.
- A implantação Vercel/Neon e uma instalação intranet são alvos diferentes. Vercel/Neon não equivale a rede privada.

## Caminho intranet simples

O backend SQLite pode ser executado em um servidor Node.js dentro da rede e colocado atrás de um proxy reverso intranet com HTTPS, autenticação de rede, backups e restrição de firewall. Hoje o servidor API local escuta somente `127.0.0.1`; a UI precisa ser servida na mesma origem por um proxy. A configuração deve ser validada pelo responsável de TI antes de expor a porta na LAN.

Não exponha diretamente o SQLite, a porta da API ou um servidor de desenvolvimento na internet.

## Login local no mesmo computador

`npm run local:setup` prepara um administrador e grava o convite em arquivo privado fora do Git. `npm run local:start` serve somente recursos autorizados e a API SQLite na mesma origem `127.0.0.1`. A lista de efetivo deve ser importada pelo administrador; o backup real não é publicado automaticamente. O servidor local não substitui HTTPS nem controles de intranet, e o SQLite ainda não é cifrado pela aplicação.
