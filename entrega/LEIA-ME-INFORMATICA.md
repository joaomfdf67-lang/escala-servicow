# Entrega para a informática

Este sistema de escala destina-se à consulta pelos militares e à administração de serviços e efetivo. A decisão de hospedagem cabe à informática, após avaliação da S2 e dos responsáveis pelos dados.

| Alternativa | Onde funciona | Requisitos e limitações | Estado |
|---|---|---|---|
| A: Apps Script e Planilha | Nuvem do Google | Conta institucional, acesso autorizado, internet, políticas e cotas do Google; depende da conta proprietária | **Em desenvolvimento. Não implantar nem importar dados reais.** |
| B: Node.js e SQLite | Computador ou servidor da rede interna | Node.js, máquina ligada, firewall, backups e administração da rede; HTTP e banco não são cifrados pela aplicação | Implementado, mas ainda exige os testes operacionais de `passagem/BACKLOG.md` |

Se a exigência for manter tudo dentro da intranet, a alternativa B é a apropriada; a alternativa A envia dados à infraestrutura Google e não é intranet isolada.

Consulte [instalação interna](INSTALACAO-SERVIDOR-INTERNO.md), [instalação Google](INSTALACAO-APPS-SCRIPT.md), [segurança](SEGURANCA.md) e [backup](BACKUP-E-RESTAURACAO.md). O repositório é privado; o responsável deve obter autorização de acesso. Não use arquivos da máquina do desenvolvedor como dependência.
