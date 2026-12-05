# Dependências locais

## PDF.js

- Projeto: Mozilla PDF.js (`pdfjs-dist`)
- Versão fixada: `4.10.38`
- Licença: Apache License 2.0, cópia em `vendor/pdfjs/LICENSE`
- Arquivos servidos localmente: `vendor/pdfjs/pdf.mjs` e `vendor/pdfjs/pdf.worker.mjs`
- Carregamento: sob demanda, somente quando um operador escolhe um PDF na tela Efetivo
- Origem do pacote: `https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-4.10.38.tgz`

A aplicação não carrega PDF.js por CDN. Para atualizar a biblioteca, fixe primeiro a nova versão em `package.json`, substitua os dois arquivos de build e a licença pelos arquivos da mesma versão e valide a leitura com `tests/efetivo-sintetico.pdf`.

Outras ferramentas de desenvolvimento fixadas em `package.json`: Vitest, Playwright e `@axe-core/playwright` para verificações automatizadas de acessibilidade. Elas não são carregadas pelo site publicado.
