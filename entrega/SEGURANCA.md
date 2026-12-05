# Segurança

A intranet verifica sessão e perfil no servidor e limita as consultas do militar. O banco e os backups não são cifrados; HTTP também não cifra códigos nem sessões. Use rede autorizada, firewall restrito, controle de acesso à máquina e proteção de transporte aprovada pela informática. Rede interna não garante segurança por si só.

A verificação Git bloqueia alguns arquivos privados e padrões conhecidos de credenciais. Não identifica todos os dados reais ou segredos; a revisão humana do conteúdo e do histórico continua necessária. Para instalar o hook após clonar, execute `git config core.hooksPath .githooks`.

O Apps Script tem apenas componentes iniciais de autenticação e gestão de códigos testados com serviços simulados, sem aplicação completa; não deve receber dados reais. Seu uso futuro depende da política institucional de contas, compartilhamento e armazenamento no Google.
