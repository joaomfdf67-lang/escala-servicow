#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js não encontrado. Instale o Node.js 22.13 ou superior." >&2
  exit 1
fi
if ! node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22 || (a===22 && b>=13) ? 0 : 1)"; then
  echo "Node.js 22.13 ou superior é necessário." >&2
  exit 1
fi
if [ ! -f node_modules/.package-lock.json ]; then
  echo "Instalando dependências. Esta etapa precisa de internet."
  npm ci
fi
if [ -z "${ESCALA_DATABASE:-}" ] && [ ! -f .local-data/escala.sqlite ]; then
  ESCALA_DATABASE=data/escala.db
  export ESCALA_DATABASE
fi
node server/local-initialize.js
export ESCALA_INTRANET=1
echo "Restrinja a porta no firewall à rede privada autorizada."
exec node server/local-start.js
