# Requisitos do produto

## Direção atual: intranet

- Um servidor Node.js com SQLite, acessível somente pela rede autorizada; a publicação pública existente não deve ser alterada.
- Militar consulta serviços e histórico; administrador mantém efetivo, escala, trocas e códigos.
- Login por nome de guerra e código de quatro dígitos, com dois perfis: militar e administrador. O administrador pode gerar códigos individuais ou em lote; são exibidos uma vez.
- Guarda e motoristas têm escalas separadas. A revisão aceita PDF ou JSON local; nomes repetidos começam desmarcados.
- Backups, instalação, impressão e recuperação precisam ser verificáveis. Nenhum dado real ou segredo deve entrar no Git ou nos logs.

O estado e as pendências estão em `PRONTIDAO.md` e `BACKLOG.md`. As seções seguintes preservam requisitos da proposta anterior e não substituem esta decisão.

## Histórico da proposta anterior

O produto deve oferecer escalas de guarda e motorista independentes; efetivo com importação por PDF e revisão; trocas e histórico; perfis militar, escalante e administrador; login individual; insígnias; temas claro/escuro automáticos; PWA offline somente do esqueleto; impressão A4; privacidade e acessibilidade.

O modo de dados deve ser configurável e manter uma alternativa local operacional. O backend deve validar autorização e regras de negócio, manter dados persistentes com migrações controladas e oferecer recuperação testada.

A referência de situação real e evidências está em `PRONTIDAO.md`. Os critérios de liberação são cumulativos: uma funcionalidade parcial ou não comprovada não passa a ser considerada pronta por estar documentada.

## Regras de dados

- Nomes únicos no efetivo; importações com duplicados desmarcados por padrão.
- Não criar PINs ou contas em lote.
- Convites individuais, de uso único, validade limitada e apresentados somente uma vez.
- Fixtures e testes usam identidades fictícias.
- Nenhum segredo, convite, PIN ou dado real pode ser incluído no Git ou em logs.
