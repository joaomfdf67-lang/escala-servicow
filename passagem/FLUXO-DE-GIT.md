# Fluxo de Git

1. Confirmar que o único remoto autorizado aponta para `jjFerreira028/escala-servico` e que o repositório está privado.
2. Preservar alterações pendentes com um commit pequeno em português; nunca incluir dados reais ou segredos.
3. Criar a tag local `pre-final` e branch local `backup-pre-final` somente se ainda não existirem.
4. Trabalhar em `feature/producao`; enviar somente com push normal depois da verificação de privacidade.
5. Atualizar documentação, CHANGELOG, decisões e backlog em cada tarefa.
6. Abrir PR para revisão. Não mesclar na `main` antes de todos os gates.
7. Se CLI GitHub não estiver autenticada, não imprimir tokens: autenticar pelo fluxo oficial e repetir o push.

Não executar force push, reset destrutivo, exclusão de branch ou reescrita de histórico.
