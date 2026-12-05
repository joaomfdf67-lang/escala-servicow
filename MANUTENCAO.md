# Manutenção

## Atualizar o efetivo a cada BI

1. Abra a intranet em um aparelho autorizado, entre como **Administrador** e acesse **Efetivo**.
2. Selecione **Atualizar efetivo por PDF** e escolha o arquivo local do BI. A leitura é feita neste navegador; o arquivo não é enviado pelo sistema.
3. O sistema reconhece tabelas com colunas identificadas de posto e nome de guerra e, em outros formatos, tenta identificar o nome em negrito. Se o PDF for uma imagem ou não tiver texto selecionável, use OCR local e importe o resultado novamente; a intranet também aceita uma lista JSON local.
4. Confira todas as abas e compare a quantidade e os dados com o documento original: layouts não reconhecidos podem precisar de correção manual ou não produzir registros. Se não houver coluna de vínculo nem indicação no posto, o sistema usa EP; confira esse valor. Revise postos, vínculos e nomes de guerra; selecione **Esta lista é o efetivo completo** somente quando o documento incluir realmente todo o efetivo. Ausentes não são desligados por padrão.
5. Selecione **Aplicar selecionados** após revisar. O sistema cria um snapshot local antes de gravar e oferece **Desfazer** no aviso de confirmação.
6. Exporte um backup JSON em **Mais → Dados e backup** e guarde-o em local protegido. Novos militares não recebem códigos automaticamente; o Administrador deve gerar os códigos faltantes e entregá-los por canal seguro.
7. Antes de publicar no GitHub Pages, confirme que o `dados.json`, os backups, arquivos CSV, PDFs, nomes completos, hashes e códigos não contêm dados reais que não devam ser públicos. A hospedagem estática não protege arquivos publicados.

O nome completo extraído é usado apenas em memória para calcular a chave de reconhecimento com sal. O sistema não grava o nome completo nem conserva o PDF/texto depois de fechar ou aplicar a revisão.
