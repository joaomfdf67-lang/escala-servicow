@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale o Node.js 22.13 ou superior e tente novamente.
  pause
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22 || (a===22 && b>=13) ? 0 : 1)"
if errorlevel 1 (
  echo Node.js 22.13 ou superior e necessario.
  pause
  exit /b 1
)
if not exist "node_modules\.package-lock.json" (
  echo Instalando dependencias. Esta etapa precisa de internet.
  call npm.cmd ci
  if errorlevel 1 (
    echo Falha ao instalar dependencias.
    pause
    exit /b 1
  )
)
if not defined ESCALA_DATABASE if not exist ".local-data\escala.sqlite" set "ESCALA_DATABASE=data\escala.db"
node server\local-initialize.js
if errorlevel 1 (
  echo Nao foi possivel preparar o banco.
  pause
  exit /b 1
)
set "ESCALA_INTRANET=1"
echo Permita o acesso somente na rede privada autorizada no firewall.
node server\local-start.js
if errorlevel 1 (
  echo O servidor terminou com erro.
  pause
  exit /b 1
)
endlocal
