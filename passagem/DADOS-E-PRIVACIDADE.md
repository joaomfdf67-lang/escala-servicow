# Dados e privacidade

## Intranet: orientação atual

Dados reais permanecem no SQLite da instalação e em backups protegidos, nunca no Git, em testes ou em serviços externos sem autorização. O navegador recebe os dados necessários à tela; a API não deve ser armazenada no cache do service worker. HTTP, SQLite e backups não são cifrados: restrinja o acesso físico, à rede e aos arquivos. A importação local é revisada antes de aplicar.

A privacidade do repositório foi confirmada anteriormente, mas a exposição passada ainda precisa de revisão. As observações abaixo são históricas e não substituem esta orientação.

## Histórico

**Atualização de 02/12/2026:** a visibilidade privada foi confirmada. A exposição anterior e a classificação dos arquivos e do histórico ainda exigem revisão; o backup local foi mantido fora do projeto e não deve ser adicionado ao Git.

- Não inclua identidades reais, nomes de guerra, escalas, PINs, convites, tokens ou segredos em fixtures, logs, screenshots, issues ou histórico novo.
- A fixture desta pasta usa somente identificadores fictícios e não contém PINs.
- O arquivo público de dados atualmente rastreado contém 40 registros; seu caráter fictício não foi verificado e seus valores não foram exibidos nesta tarefa.
- Existe também um arquivo cifrado rastreado. Cifrar um arquivo não autoriza publicá-lo; seu conteúdo e finalidade precisam ser verificados pelo responsável.
- O repositório GitHub autorizado foi verificado como público. Nenhum push ou issue deve ser feito até a visibilidade privada ser confirmada.
- Tornar o repositório privado reduz acesso futuro, mas não apaga cópias, clones, caches ou histórico previamente exposto. Não reescreva histórico; avalie o incidente com o responsável de dados.
- Em servidor, a API responde com `Cache-Control: no-store`; o service worker não intercepta `/api/`. O banco Neon ainda guarda o documento completo sem criptografia de aplicação.
- Não use serviços externos de IA com PDFs/efetivo real sem aprovação formal e revisão de privacidade.
