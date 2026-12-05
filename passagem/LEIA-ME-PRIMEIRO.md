# Leia-me primeiro

## Direção atual: intranet

A versão em trabalho usa um servidor Node.js com SQLite e não precisa de Vercel nem Neon para funcionar. A versão anterior foi preservada na branch `arquivo-completo`; a publicação pública existente não foi alterada. O projeto ainda tem pendências e não está declarado pronto para produção: consulte [BACKLOG](BACKLOG.md).

## Iniciar

1. No Windows, abra `INICIAR.bat`; no Linux, execute `./INICIAR.sh` no terminal. É necessário Node.js 22.13 ou superior. A primeira instalação de dependências pode exigir internet.
2. Em um banco novo, siga o terminal privado para preparar o primeiro administrador. Em uma instalação existente, mantenha o banco e a configuração anteriores.
3. Abra o endereço exibido pelo servidor no computador ou em um aparelho da rede autorizada. Permita a porta somente no firewall da rede privada.
4. No primeiro acesso, crie o registro do administrador ou importe um JSON revisado. Em Efetivo, o administrador cadastra militares e define ou gera códigos. O militar escolhe seu nome e informa seu código; não há convite.
5. Em Mais → Dados e backup, baixe o SQLite completo e guarde-o em local privado. O JSON operacional não inclui as contas. Códigos antigos podem exigir a configuração anterior, que deve ser preservada separadamente.

O SQLite e o backup não são cifrados pela aplicação. HTTP não protege códigos, sessões ou dados em trânsito, mesmo em intranet; restrinja o acesso e use proteção de transporte apropriada antes de operar com dados sensíveis.

## Continuidade

Leia [Ambiente e configuração](AMBIENTE-E-CONFIGURACAO.md), [Arquitetura](ARQUITETURA.md), [Testes](TESTES.md) e [Backlog](BACKLOG.md). Os documentos preservam decisões antigas como histórico: quando houver conflito, vale a decisão mais recente. Não coloque dados reais, backups ou segredos no Git.
