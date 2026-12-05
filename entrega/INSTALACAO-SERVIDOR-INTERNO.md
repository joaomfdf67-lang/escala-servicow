# Instalação no servidor interno

1. Obtenha uma cópia autorizada do repositório privado e confira que contém `server`, `INICIAR.bat` e `INICIAR.sh`. A branch de intranet ainda não foi integrada à main; use a branch de trabalho indicada pelo responsável.
2. Instale Node.js 22.13 ou superior. A primeira instalação das dependências precisa de acesso à internet ou de uma estratégia de distribuição aprovada pela informática.
3. Execute `INICIAR.bat` no Windows ou `sh INICIAR.sh` no Linux, em terminal privado. Em banco vazio, siga a inicialização do primeiro administrador; não sobrescreva banco existente.
4. Configure o firewall para permitir a porta somente à rede autorizada. Os scripts habilitam a rede interna e apresentam os endereços disponíveis. HTTP não protege códigos e sessões contra observação na rede.
5. Teste login, escala, troca, importação, impressão e restauração usando dados fictícios antes de qualquer utilização real.

Para recuperação do administrador, pare o servidor e execute `npm run admin:resetar` em terminal privado. O comando faz backup e apresenta o código somente naquele terminal; mantenha-o fora de logs e gravações.

Para atualizar, preserve banco e configuração antiga separadamente, faça backup e siga a versão aprovada pela informática. O banco habitual é `data/escala.db`; uma instalação legada em `.local-data/escala.sqlite` tem prioridade. Para restauração, consulte [backup e restauração](BACKUP-E-RESTAURACAO.md). Validação no Linux nativo, firewall e dispositivos físicos ainda está pendente.
