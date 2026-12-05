# Segurança: estado observado

## Intranet: estado atual

- O servidor usa sessões HttpOnly e SameSite=Strict, valida Origin e cabeçalho CSRF e restringe alterações ao administrador. Códigos novos usam scrypt com sal; códigos antigos ainda podem exigir a configuração anterior.
- HTTP não cifra tráfego. O SQLite e os backups também não são cifrados. Restrinja a rede e o firewall; não exponha o servidor diretamente à internet.
- Lançamentos e trocas normais são validados no servidor. Importação ou restauração histórica por administrador pode substituir dados sem aplicar as regras atuais; essa exceção permanece uma limitação.
- O histórico de serviço não é imutável e nem todas as ações de conta estão registradas. A restauração assistida e a revisão completa de permissões permanecem pendentes.
- A privacidade do repositório foi confirmada anteriormente; isso não elimina a necessidade de revisar a exposição passada e de manter dados reais fora do Git.

O texto e a tabela seguintes são um diagnóstico histórico da proposta anterior, não uma avaliação atual nem uma autorização para uso em produção.

## Histórico da proposta anterior

**Atualização de 02/12/2026:** o repositório foi tornado privado; a classificação dos dados e a análise da exposição anterior continuam pendentes.: estado observado

O parecer automatizado não identificou vulnerabilidades exploráveis nas mudanças revisadas. Isso não comprova configuração de nuvem, privacidade do repositório, ausência de dados pessoais no histórico, nem prontidão de produção.

Na verificação de produção, a raiz respondeu `200`, mas `/api/session`, `/api/data` e `/api/saude` responderam `404`. O remoto foi confirmado público; os registros no arquivo público rastreado não foram classificados como fictícios. Não faça push nem use dados reais até esses bloqueios serem resolvidos.

| # | Controle | Estado real |
|---|---|---|
| 1 | Inventário e classificação de dados | Parcial; há documento público rastreado com registros não verificados |
| 2 | Autenticação | Parcial; PIN e convites existem, primeiro acesso por frase-senha não |
| 3 | MFA/TOTP | Ausente |
| 4 | Sessões | Parcial; token aleatório e hash no banco, expiração absoluta; sem inatividade/rotação |
| 5 | Autorização/RBAC | Parcial; papéis atuais são `admin`, `operador`, `militar`; regras completas não cobertas |
| 6 | Validação de entrada | Parcial; JSON e esquema do documento validados, regras de negócio incompletas no servidor |
| 7 | Injeção SQL | Parcial; consultas Neon parametrizadas/tagged; teste de injeção não demonstrado |
| 8 | XSS/CSP | Parcial; CSP estática e cabeçalhos propostos; console e violações no deploy não verificados |
| 9 | CSRF | Implementado no código local por Origin e cabeçalho obrigatório; falta validar no deploy |
| 10 | IDOR | Parcial; associação de usuário ao efetivo verificada, sem matriz completa por objeto |
| 11 | Criptografia de dados armazenados | Ausente para o documento Neon; nomes não cifrados AES-GCM |
| 12 | Gestão de chaves | Parcial; pepper separado, sem chave de dados, sessão ou TOTP ligada |
| 13 | Limitação de tentativas | Parcial; bloqueio persistente por conta/IP; precisa validar proxy/firewall e concorrência |
| 14 | Minimização e privacidade | Parcial; API não usa cache local, mas o estado do repositório público exige revisão |
| 15 | Logs e auditoria | Parcial; erros não devem conter valores pessoais; trilha append-only ausente |
| 16 | Migrações versionadas | Ausente |
| 17 | Privilégio mínimo do banco | Não verificado; não há papel Neon de privilégio mínimo documentado |
| 18 | Dependências e cadeia de fornecimento | Parcial; CI roda `npm audit`, sem relatório de release deste commit |
| 19 | Disponibilidade/monitoramento | Parcial; `/api/saude` é liveness/readiness simples; monitor externo não configurado |
| 20 | Backup e restauração | Ausente; sem exportação cifrada nem restauração automatizada provada |

### Ações imediatas

- Não faça push enquanto o remoto estiver público.
- Revise dados rastreados e histórico sem copiar nomes para issues ou relatórios.
- Não carregue efetivo real até privacidade, banco, migrações e controles de acesso serem comprovados.
- Use a lista priorizada de `BACKLOG.md`; nenhum item crítico/alto está liberado para produção.
