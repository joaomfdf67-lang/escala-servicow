# Ambiente e configuração

## Procedimento atual para a intranet

Use `INICIAR.bat` no Windows ou `./INICIAR.sh` no Linux. Exigem Node.js 22.13 ou superior; a primeira instalação de dependências pode precisar de internet. Um banco novo é preparado no terminal privado, sem convite. O servidor mostra os endereços disponíveis e deve permanecer aberto. Permita a porta apenas na rede autorizada.

O padrão dos inicializadores é `data/escala.db`; se existir o banco legado em `.local-data/escala.sqlite`, ele tem prioridade. `ESCALA_DATABASE` permite indicar outro caminho, `PORT` muda a porta, `ESCALA_INTRANET=1` habilita a rede privada e `COOKIE_SECURE=1` exige HTTPS no navegador, que o servidor integrado não fornece. Não apague a configuração antiga enquanto houver códigos legados.

Para recuperar um administrador, execute `npm run admin:resetar` em terminal privado. Para backup, use Mais → Dados e backup → Baixar backup completo do banco. A cópia não é cifrada e não inclui a configuração externa dos códigos antigos; preserve-a separadamente. Consulte a seção de backup ao final deste arquivo.

As seções antigas abaixo registram a configuração anterior; instruções de convites, Vercel, Neon e proxy não são o procedimento atual da intranet. Consulte as atualizações posteriores e a decisão mais recente.

## Variáveis lidas pelo código atual

| Variável | Uso |
|---|---|
| `DATABASE_URL` | Conexão do adaptador Neon e scripts de migração/bootstrap |
| `ESCALA_PIN_PEPPER` | Pepper do derivador de PIN; mínimo 32 bytes em Base64 |
| `ESCALA_ORIGIN` | Origem confiável para validação de origem |
| `ESCALA_DATABASE` | Caminho SQLite opcional |
| `ESCALA_TRUST_PROXY` | Confia em `x-forwarded-for` somente quando definido para `1` |
| `PORT` | Porta da API local |

Nenhum valor de segredo é documentado aqui. Arquivos `.env*`, `.vercel` e `.neon` devem permanecer fora do Git.

## Variáveis exigidas pela arquitetura solicitada, mas ainda não ligadas

`MODO_DADOS`, `DATA_KEY`, `SESSION_SECRET`, `BOOTSTRAP_TOKEN` e `TOTP_KEY` não são lidas pelo código atual. `PIN_PEPPER` é referido na especificação, enquanto a implementação usa `ESCALA_PIN_PEPPER`; alinhar nomes antes da operação.

O ambiente de produção já teve a origem e o pepper configurados em trabalho anterior, mas a conexão Neon não foi validada. A tentativa de `neon init` terminou sem autenticação; não executar `neon deploy`, migração ou bootstrap até login CLI confirmado.

Preview e produção precisam de conexões e segredos independentes. Nunca copie valores entre ambientes por issue, chat ou arquivo versionado.

## Login neste computador

No PowerShell, na pasta do projeto, execute uma única vez, substituindo o exemplo pelo login do administrador autorizado:

```powershell
npm.cmd run local:setup -- grafex.exemplo
npm.cmd run local:start
```

Abra `http://127.0.0.1:3000` no mesmo computador. Para o primeiro acesso, o administrador consulta em privado `.local-data\convite-admin.txt`, informa seu login e escolhe seu PIN. Em seguida, importa um JSON do efetivo previamente revisado que contenha seu próprio login e emite convites individuais pela tela de Efetivo. Não execute a configuração inicial novamente nem compartilhe o arquivo de convite. Depois de usado, remova-o de forma segura conforme a política local.

O SQLite e o pepper ficam em `.local-data`, fora do Git. Proteja a pasta com permissões do Windows e faça backup privado do banco e do pepper juntos; perdê-lo invalida a verificação de PINs. O banco SQLite ainda não tem criptografia de aplicação: não trate essa instalação como proteção suficiente para dados sensíveis. O serviço escuta apenas `127.0.0.1`, não atende outros aparelhos nem é uma intranet.

Para compatibilidade com navegadores em HTTP local, o servidor de loopback usa um cookie de sessão local `HttpOnly` e `SameSite=Strict`, sem `Secure`. Essa exceção não é permitida com proxy ou origem externa; em produção permanece o cookie `__Host-` com `Secure`. HTTPS e configuração de rede continuam obrigatórios para qualquer acesso fora deste computador.

### Windows sem Node no PATH

Se `npm` ou `node` não forem reconhecidos, use o executável instalado diretamente:

```powershell
cd C:\Users\User\Desktop\Escala
& 'C:\Program Files\nodejs\node.exe' .\server\local-start.js
```

Uma instalação já inicializada não deve executar `local-setup.js` novamente. Na recuperação local de 03/12/2026, o login inicial corrigido foi guardado em `.local-data\login-admin.txt`; o convite existente permanece em `.local-data\convite-admin.txt`. Consulte ambos somente em privado. O arquivo do login não é criado automaticamente em outras instalações.

### Senha inicial e senhas individuais

O campo de convite foi retirado da tela. Após `local:setup`, configure a senha do administrador ainda não ativado sem digitá-la em um comando ou salvá-la no Git:

```powershell
cd C:\Users\User\Desktop\Escala
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\server\local-set-initial-pin.ps1
```

Digite a senha no prompt protegido. O programa usa o convite local previamente gerado para a ativação única e não o exibe. Depois inicie ou reinicie o servidor local. Em Efetivo, o administrador pode definir uma senha para cada militar ativo; entregue-a por canal privado. O usuário pode alterá-la no cabeçalho, informando a senha atual; a mudança encerra as sessões anteriores.

## Recuperação do administrador na instalação atual

Em um terminal privado no computador do servidor, execute `npm run admin:resetar` e selecione o militar ativo. O comando cria um backup fora do repositório antes de modificar o banco, redefine o código, limpa os bloqueios e encerra sessões antigas da conta. O código aparece somente nessa execução; entregue-o por canal privado.

O comando exige entrada e saída interativas e recusa redirecionamento. A instalação atual ainda usa seu arquivo local de configuração de autenticação; isso será revisto na migração para o modelo de intranet.

Durante a transição, preserve o arquivo de configuração de autenticação junto com os backups: ele ainda é necessário para validar códigos legados. Os códigos redefinidos usam um formato novo que versões anteriores não reconhecem; para reverter, restaure uma cópia consistente do banco e da configuração correspondentes.

Uma instalação local nova não precisa de pepper. Se existirem códigos legados, o arquivo antigo deve permanecer disponível; não configure pepper por variável de ambiente no servidor local.

Para instalações anteriores, `npm run local:migrar-perfis` cria backup fora do repositório e aplica a migração de operadores para administradores uma única vez. Execute com o servidor parado. Restaurações devem usar o banco e a configuração do mesmo backup.

Se registros com o perfil antigo reaparecerem, execute novamente o mesmo comando com o servidor parado: ele cria outro backup e corrige os registros encontrados, sem duplicar a versão da migração.

Quando o navegador não oferece SubtleCrypto, o reconhecimento de nomes na importação usa a API do próprio servidor, restrita ao administrador. O nome transita na requisição e não é gravado pela rota. HTTP não cifra dados, códigos nem sessões: o isolamento da rede não substitui HTTPS.

O acesso de rede é opcional durante a transição. No computador do servidor, defina `ESCALA_INTRANET=1` e inicie `npm run local:start`: o processo escuta em `0.0.0.0` e mostra os endereços IPv4 privados reconhecidos no início. Reinicie após mudança de endereço. Restrinja a porta no firewall à rede autorizada; não exponha o serviço à internet.

`COOKIE_SECURE=1` acrescenta `Secure` ao cookie; o padrão é `0`. O servidor integrado oferece somente HTTP, portanto navegadores remotos não enviarão esse cookie com a opção ativada. A configuração de HTTPS ainda não está implementada.

### Inicializadores assistidos

No Windows, abra `INICIAR.bat`; no Linux, execute `./INICIAR.sh` em um terminal. Eles verificam Node.js 22.13 ou superior e instalam dependências se necessário (essa primeira instalação requer internet). Em um banco novo, informe o nome de guerra do primeiro administrador no terminal privado e guarde o código mostrado uma única vez. Não registre nem compartilhe a saída. O administrador pode alterar seu código após entrar.

O servidor imprime os endereços de rede disponíveis e permanece ativo enquanto a janela estiver aberta. Se o Windows solicitar acesso no firewall, permita somente redes privadas autorizadas; não permita acesso público. A porta padrão é 3000 e pode ser alterada com `PORT`.

Novas instalações assistidas usam `data/escala.db`, ignorado pelo Git; se existir um banco anterior em `.local-data`, ele continua sendo usado. Não copie nem apague bancos manualmente durante a execução. A tela de primeiro acesso ainda requer importar um JSON revisado que inclua o administrador; a criação direta do efetivo vazio pela interface está pendente.

Atualização: após o primeiro login, é possível iniciar sem arquivo preenchendo o registro do administrador na própria tela. Para recuperar dados existentes, continua disponível a importação de JSON revisado.

Em Efetivo, o administrador pode gerar um código para um militar ou gerar códigos para todos os demais militares ativos, em lotes de até 250. A operação substitui os códigos anteriores e encerra as sessões dos destinatários; confirme antes de prosseguir. Os códigos só aparecem na tela de resultado: imprima os cartões ou entregue-os em particular antes de fechá-la. Se a resposta se perder, será necessário gerar novos códigos. Não salvar os cartões no Git nem em local compartilhado.

Para bootstrap Neon em banco vazio, após as migrações e somente em ambiente autorizado, `bootstrap:neon-pin` recebe o login como argumento e a senha por entrada padrão; forneça-a por um prompt protegido, não pela linha de comando. O fluxo Neon ainda exige validação ponta a ponta em preview.

### Cópia completa do banco na intranet

Em Mais → Dados e backup, o administrador pode baixar o SQLite completo; o JSON anterior contém somente os dados operacionais e não substitui essa cópia. O SQLite baixado inclui contas e hashes, não inclui sessões e não é cifrado. Proteja o arquivo e o transporte, pois HTTP na intranet não fornece sigilo.

Para recuperar, uma pessoa responsável deve parar o servidor, primeiro preservar o banco atual com seus arquivos auxiliares e guardar ambos fora do repositório, e então colocar a cópia no caminho configurado antes de iniciar novamente. Nunca substitua arquivos de um banco aberto. Preserve separadamente a configuração de autenticação antiga correspondente enquanto houver códigos legados; o download não inclui essa configuração. Todos terão de entrar novamente. A recuperação automatizada da instalação real ainda não foi implementada; a cópia foi restaurada e testada apenas em banco fictício.

### Preparação assistida de uma restauração

1. Em terminal privado, na pasta da aplicação, execute `npm run backup:preparar`. Informe o caminho do backup SQLite e, se contiver códigos legados, o caminho do arquivo de configuração correspondente ao mesmo backup. O download pela interface não contém esse arquivo.
2. O comando cria uma nova pasta em `Escala-backups` dentro da pasta de usuário. Verifica a integridade e as tabelas básicas, remove sessões da cópia e não altera o arquivo de origem nem o banco ativo. Se a configuração antiga for necessária e estiver ausente, recusa a preparação. Não é possível confirmar que a configuração corresponde ao backup sem testar os códigos.
3. Antes de instalar a cópia, pare o servidor e qualquer outro processo que abra o banco. Guarde fora do repositório o banco atual, eventuais arquivos `-wal`, `-shm` e `-journal` e a configuração anterior, sem apagar ou sobrescrever esses arquivos preservados.
4. Copie o `escala.sqlite` preparado para o caminho do banco configurado, usando o nome esperado pela instalação. Não misture arquivos auxiliares do banco anterior com a cópia. Para códigos legados, coloque também a configuração correspondente em `.local-data/pepper`, preservando antes a configuração atual.
5. Inicie o servidor e teste o acesso e os dados em ambiente privado. Todos deverão entrar novamente. Se surgirem perfis antigos, com o servidor parado execute `npm run local:migrar-perfis`, que faz outro backup antes da migração. Em caso de falha, pare o servidor e recupere o conjunto anterior preservado.

A preparação e o login após restauração foram testados com dados fictícios; a substituição da instalação real continua sendo uma operação manual do responsável. Nenhuma dessas cópias é cifrada.

Antes de cada substituição de documento por importação ou restauração pela interface, o servidor local salva uma cópia consistente em `Escala-backups` na pasta de usuário do processo. O arquivo anterior de configuração de códigos é copiado junto quando presente. Se o backup falhar, a operação é recusada; se outra sessão alterar a revisão durante a cópia, é necessário atualizar e tentar novamente.

Esses backups automáticos podem conter sessões e não são cifrados. Restrinja as permissões da pasta no sistema operacional, acompanhe o espaço em disco e a política de retenção institucional. Ao preparar a restauração pelo comando acima, as sessões são removidas. Continue fazendo backups externos independentes.
