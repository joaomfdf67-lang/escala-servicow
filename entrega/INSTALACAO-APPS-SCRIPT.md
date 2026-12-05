# Instalação Google Apps Script

**Bloqueada:** a aplicação, apresentação de códigos, telas e implantação não estão prontas. A planilha e os componentes iniciais de autenticação e gestão de códigos só foram testados com serviços simulados. Não crie implantação para uso real nem importe efetivo.

Para preparar uma futura implantação, instale Node.js 22.13 ou superior e o clasp oficial (`npm install -g @google/clasp`); habilite a API do Apps Script na conta institucional e execute `clasp login` em terminal privado, concluindo a autorização no navegador. Mantenha os arquivos de configuração e autenticação fora do Git. A sequência de criação do projeto, criação do administrador e publicação ainda precisa ser implementada e validada no Google.

`npm run build:gas` gera a cópia do núcleo de regras; `npm run test:gas` testa a equivalência local. Não são uma prova de implantação. O manifesto inicial restringe o acesso ao domínio. Uma opção de acesso mais amplo exige análise de segurança e autorização institucional.

O lançamento em desenvolvimento usa o serviço avançado Sheets declarado no manifesto; a configuração e as permissões da API no projeto Google ainda precisam ser validadas.

Para atualização, transferência de propriedade e manutenção do endereço, o procedimento exato será documentado depois que uma implantação de teste estiver operacional. A transferência depende também das regras da organização e do Google; não presuma que compartilhar uma planilha transfere o script ou a implantação.
