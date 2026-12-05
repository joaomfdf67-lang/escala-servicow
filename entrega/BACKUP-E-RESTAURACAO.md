# Backup e restauração

## Servidor interno

O administrador pode baixar um backup SQLite pela interface. Guarde-o fora do repositório, com acesso restrito e cópias em local autorizado; o arquivo não é cifrado. A configuração antiga também precisa ser preservada separadamente caso existam códigos legados.

Para preparar uma cópia, execute `npm run backup:preparar` em terminal privado e informe o backup e, se necessária, a configuração antiga. A ferramenta verifica a cópia e remove sessões, sem trocar o banco em uso. A substituição da instalação é manual, com servidor parado, backup prévio e verificação posterior; consulte `passagem/AMBIENTE-E-CONFIGURACAO.md`. A troca do banco real não foi exercitada.

## Google

Não há backup, restauração ou gatilho diário implementados para Apps Script. Antes de usar essa alternativa, é necessário implementar e testar as cópias, retenção de 30 versões, download e restauração.
