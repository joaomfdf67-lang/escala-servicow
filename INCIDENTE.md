# Resposta a incidentes

1. Interromper a publicação e remover a artefato exposto.
2. Trocar a frase-senha e recriar o envelope criptografado.
3. Renovar todos os códigos e emitir novos cartões.
4. Revogar tokens, credenciais e acessos suspeitos.
5. Limpar o histórico local do repositório somente com repositório novo e um commit limpo.
6. Comunicar chefia, encarregado de dados e S2/TI.
7. Preservar logs locais sem códigos ou dados pessoais.

## Resposta para modo servidor e repositório

- Se houver exposição de efetivo, convites ou segredos, suspenda deploys e emissão de convites; preserve evidências sem copiar valores para issues.
- Revogue sessões e convites afetados e rode os segredos no provedor de forma controlada.
- O repositório foi encontrado público durante a revisão. Torne-o privado e verifique a visibilidade; essa ação não apaga clones, caches ou cópias já obtidas.
- Não reescreva histórico por conta própria. O responsável por segurança/privacidade deve avaliar comunicação e contenção antes de voltar a publicar.
- Restaure o banco somente de backup previamente testado e mantenha o modo local enquanto qualquer gate estiver falhando.
