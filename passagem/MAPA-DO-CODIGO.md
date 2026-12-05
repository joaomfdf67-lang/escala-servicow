# Mapa do código

| Caminho | Responsabilidade |
|---|---|
| `index.html`, `styles.css` | Interface e estilos |
| `js/main.js`, `js/ui.js`, `js/strings.js` | Navegação, renderização e textos |
| `js/status.js`, `status.html` | Página pública de disponibilidade |
| `js/domain.js` | Regras de escala, validação e migração de dados |
| `js/personnel.js`, `js/personnel-pdf.js` | Gestão e revisão de importação |
| `js/api-client.js`, `js/repository.js` | Comunicação protegida e acesso ao documento |
| `server/api.js`, `server/accounts.js` | Rotas, autenticação, sessões e contas |
| `server/sqlite-data-store.js` | Persistência SQLite local |
| `sw.js` | Cache do esqueleto PWA; exclui a API |
| `tests/` | Testes de domínio, servidor, importação e Playwright |
| `passagem/` | Requisitos, operação, segurança e prontidão |

O adaptador Neon e a Function Vercel pertencem à versão preservada na branch `arquivo-completo`, não à branch atual.
