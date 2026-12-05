# Instruções permanentes

- Trabalhe de forma aditiva: não remova, mova ou renomeie arquivos, funções, telas, dependências ou formatos de dados.
- Corrija bugs com a menor alteração possível e acrescente testes de regressão; não enfraqueça nem apague testes existentes.
- Não grave nomes reais, efetivos, escalas reais, PINs, convites, tokens ou segredos no repositório, issues, logs ou exemplos.
- A cada tarefa, atualize `CHANGELOG.md`, `passagem/DECISOES.md`, `passagem/BACKLOG.md` e a documentação diretamente relacionada.
- Faça commits pequenos, em português, e use push normal somente para o repositório autorizado e após verificar sua privacidade.
- Não use force push, não reescreva histórico e não mescle na `main` antes dos gates de aceite.
- Preserve e teste as alternativas locais e de servidor; não ative produção sem validação ponta a ponta.
- Use fixtures exclusivamente fictícias e confirme que não contêm dados pessoais antes de publicá-las.

## Direção mais recente — simplificação para intranet

- O proprietário autorizou remover e refatorar recursos para simplificar o sistema; esta decisão prevalece sobre a regra aditiva anterior.
- Preserve a versão anterior na tag `antes-de-simplificar` e na branch `arquivo-completo`; nunca reescreva o histórico.
- Antes de alterar o banco, preserve um backup verificável fora do repositório. Trabalhe em passos pequenos, teste e abra o sistema após cada passo.
- Nunca exponha nomes reais, códigos ou segredos no chat, logs ou relatório. Os códigos gerados são mostrados somente na interface privada solicitada.
- Não altere o site já publicado na Vercel. Faça push normal ao repositório privado autorizado.

## Direção mais recente — alternativa Google Apps Script

- Mantenha a intranet SQLite e o site existente; desenvolva a alternativa Apps Script separadamente. A instrução mais recente prevalece.
- Confirme o único remoto autorizado antes de enviar. Faça commits pequenos em português e push normal para a main, sem force push nem reescrita de histórico. Não substitua alterações remotas ou exponha o site existente.
- Após cada passo, verifique e registre testes e pendências; falhas ainda não corrigidas devem ser identificadas como WIP no commit e no backlog.
- Nunca versione dados reais, PINs, convites, tokens, credenciais, configurações privadas, PDFs de BI, bancos ou backups. Use o hook e a verificação de CI; nunca os contorne com `--no-verify`. Se houver dados no histórico, registre o alerta sem valores e não reescreva o histórico.
- Atualize `CHANGELOG.md`, `passagem/DECISOES.md`, `passagem/BACKLOG.md` e a documentação relacionada. Marque versões verificadas com tags e envie-as normalmente.
