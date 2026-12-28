# Painel editorial MYSOFTCON · CI/CD

## Estado da entrega
Esta branch é uma proposta de integração. Não faça merge até verificar a configuração da Vercel, testar a CI e aprovar a preparação. A versão pública do site e do painel atual permanece intacta. O código do painel independente está em editorial/backend; as folhas de estilo, fontes e ilustrações vêm de caderno/. O projeto GitHub é público: nunca coloque segredos, banco, backups, fotos privadas adicionais ou credenciais no Git.

## Fluxo
- Abra branch e pull request. A CI valida os scripts, constrói a imagem e roda testes do painel e smoke HTTP em banco vazio. Nenhuma credencial de implantação em PR. Vercel fornece previews segundo configuração atual.
- Após aprovação e merge em main, CI testa e publica a própria imagem testada no GitHub Container Registry. A imagem por digest é imutável. A tag usa o SHA do commit. Homologação automática depende da variável EDITORIAL_AUTODEPLOY.
- Homologação e produção são projetos Compose independentes, com portas de loopback 18741 e 18742 e volumes respectivos mysoftcon-editorial-homologacao_artigos e mysoftcon-editorial-producao_artigos.
- Após testes funcionais e aprovação humana de um digest específico, o workflow de produção pode ser acionado manualmente na main. Exige environment producao, flag de ativação, trava no servidor, digest corrente da homologação e arquivo de aprovação. Rollback manual também usa esse environment.
- Vercel continua integrada ao GitHub, com previews em branches e publicação automática em main. Proteja main para impedir merge sem revisão e CI. Mudanças exclusivamente no backend não alteram as rotas atuais de produção. .vercelignore exclui editorial/ e .github/ da implantação Vercel. Se algum arquivo legado .vercelignore existir no repositório, combine regras.
- Não use runner self-hosted em uma VPS que hospeda CRM: o repositório é público. Cada job roda em runner hospedado do GitHub.

## Contrato de atualização
A versão inicial não modifica o esquema de maneira incompatível. Futuras migrações SQLite precisam ser compatíveis com versão anterior (expand/contract), testadas em cópia do banco e acompanhadas de plano de restauração. O rollback automático troca a imagem e preserva o banco. Nunca substitui dados sem decisão humana. Se uma migração for incompatível, não use este fluxo até definir e testar o procedimento específico. Em falha de backup, nada é atualizado. Em falha de saúde, a imagem anterior volta; se também falhar, pare e faça diagnóstico.

## Setup inicial pelo Muse, por SSH

### 0. Inventário
Confirme Docker Engine 28+ (isolamento loopback), Compose v2 com --wait, curl, flock, ss, sha256sum, arquitetura amd64 (a CI cria imagem para amd64), armazenamento e memória suficientes para dois contêineres (até 1,5 GiB juntos), acesso a ghcr.io e GitHub. Se qualquer requisito não for atendido, informe; não atualize componentes compartilhados automaticamente. Verifique que 18741 e 18742 estão livres. Caso exista instalação manual anterior, inventarie e preserve DB; não a pare, renomeie ou substitua automaticamente. Não modifique firewall, DNS, proxy, CRM, agenda ou Vercel nesta preparação.

### 1. Instalar os arquivos fixos do deploy
No checkout validado desta branch, execute como administrador com sudo:
```bash
sudo install -d -o root -g root -m 0755 /opt/mysoftcon-editorial
sudo install -d -o root -g root -m 0700 /opt/mysoftcon-editorial/{homologacao,producao}
sudo install -o root -g root -m 0644 editorial/ops/compose.yaml /opt/mysoftcon-editorial/compose.yaml
sudo install -o root -g root -m 0755 editorial/ops/release.sh /opt/mysoftcon-editorial/release.sh
sudo install -o root -g root -m 0755 editorial/ops/ssh-homologacao.sh /opt/mysoftcon-editorial/ssh-homologacao.sh
sudo install -o root -g root -m 0755 editorial/ops/ssh-producao.sh /opt/mysoftcon-editorial/ssh-producao.sh
```
Nunca permita editar estes arquivos pela conta de deploy. Mudanças no mecanismo de release exigem revisão independente e instalação pontual pelo Muse. Garanta que /opt e sua cadeia de diretórios não sejam graváveis pelas contas de deploy.

Crie /opt/mysoftcon-editorial/homologacao/.env (root, 600) com as variáveis abaixo. Defina SITE_URL para a origem HTTPS exata da homologação. Use uma caixa de SMTP autorizada de teste. Não reutilize segredos do CRM. Produção fica com arquivo separado, SMTP autorizado e SITE_URL oficial apenas após decisão de ativar. Não crie production-enabled agora.
```text
OWNER_EMAIL
SITE_URL
SMTP_HOST
SMTP_PORT
SMTP_USER
SMTP_PASSWORD
SMTP_FROM
```
O SMTP usa TLS implícito. Se a aplicação usa outro tipo de SMTP, configure um serviço compatível antes da validação. Não use valores fictícios para testar entrega real.
Packages do GHCR podem ser privados: o administrador autentica a conta root do Docker na VPS com credencial de leitura restrita ao package, usando login --password-stdin via cofre (nunca em argumento ou log). Permita ao repositório publicar o package e configure retenção para proteger imagens atuais e anteriores. Nenhuma chave de registry precisa ir ao GitHub além do GITHUB_TOKEN padrão.
 
### 2. Acesso SSH restrito
Crie duas contas locais distintas com senha bloqueada, sem grupos suplementares privilegiados (especialmente docker e sudo), shell /bin/bash e diretório home protegido. Use nomes próprios, por exemplo ms-editorial-hml e ms-editorial-prod. Verifique primeiro que não existem contas com esses nomes. Gere duas chaves Ed25519 novas em ambiente seguro, cada uma com propósito exclusivo. O GitHub recebe apenas a chave privada de seu ambiente. Configure a chave pública em authorized_keys com permissão 600:

Para a conta homologação, a linha começa com:
```text
restrict,command="/opt/mysoftcon-editorial/ssh-homologacao.sh" ssh-ed25519 CHAVE_PUBLICA_HOMOLOGACAO
```
Para produção use:
```text
restrict,command="/opt/mysoftcon-editorial/ssh-producao.sh" ssh-ed25519 CHAVE_PUBLICA_PRODUCAO
```
Não habilite shell remoto livre para estas chaves. Garanta que o login por senha esteja bloqueado para ambas. Se houver restrições em sshd, valide o comportamento em uma sessão separada, mantendo a sessão administrativa original aberta. Não altere a configuração global de SSH sem análise. Use visudo -f para criar um arquivo sudoers dedicado, por exemplo /etc/sudoers.d/mysoftcon-editorial, com exatamente as permissões abaixo (adapte os nomes se necessário):
```text
ms-editorial-hml ALL=(root) NOPASSWD: /opt/mysoftcon-editorial/release.sh homologacao deploy *, /opt/mysoftcon-editorial/release.sh homologacao rollback
ms-editorial-prod ALL=(root) NOPASSWD: /opt/mysoftcon-editorial/release.sh producao deploy *, /opt/mysoftcon-editorial/release.sh producao rollback
```
Valide com visudo -c e sudo -l -U para as duas contas. Não dê acesso sudo a approve, backup, scripts arbitrários ou Docker diretamente. A função de aprovação é executada por operador humano autorizado com sudo pleno depois dos testes. O deploy só aceita o namespace GHCR fixo e digest SHA-256. A chave de produção tem poder de trocar o código aprovado do painel; guarde-a como credencial de produção.

Obtenha a linha known_hosts pela chave pública do host lida na sessão SSH já confiável e confira a fingerprint por canal autenticado. Não aceite automaticamente host desconhecido, nem desative StrictHostKeyChecking. Use SSH na porta padrão 22; se diferente, ajuste workflows e known_hosts explicitamente. Verifique conectividade dos runners hospedados usando o SSH já autorizado; não abra novas portas para resolver sem diagnóstico.

### 3. GitHub e Vercel
No repositório alexdiasadv/mysoftcon-site:
- Settings > Environments: crie homologacao (somente main) e producao (somente main, Required reviewers, impedir bypass administrativo). Escolha revisores humanos. Se Alex for o único revisor e acionar o workflow pessoalmente, configure outro revisor antes de exigir prevent self-review. Teste que uma execução aguarda aprovação e não obtém segredos previamente.
- Em **cada environment** configure VPS_HOST, VPS_USER, VPS_SSH_KEY e VPS_KNOWN_HOSTS. Valores distintos por ambiente onde apropriado. Não configure a chave de produção como secret global de repositório. Não use chaves do Muse nem credenciais root.
- Em Settings > Secrets and variables > Actions > Variables, mantenha EDITORIAL_AUTODEPLOY e EDITORIAL_PRODUCTION_ENABLED ausentes ou false até os testes. EDITORIAL_AUTODEPLOY=true habilita homologação após merge. EDITORIAL_PRODUCTION_ENABLED=true habilita somente o job manual aprovado. Nunca a ative durante a preparação.
- Configure proteção de main com revisão, status Editorial CI / test (use o nome mostrado na primeira execução), atualização de branch, proibição de force push e bypass indevido. Proteja também alterações nos workflows e política de deploy. Não deixe CI usar pull_request_target ou executar código externo com secrets.
- Confirme na Vercel que a production branch é main. Confira preview protegido e que editorial/ não está servido pelo site. Preserve .vercelignore existente se houver. O deploy da Vercel continua automático só após merge aprovado. Não altere DNS nem rewrites de produção neste passo.
- A primeira ativação dos workflows exige merge revisado em main. Antes disso, somente CI de pull request. Verifique que o preview de Vercel funciona. As regras de homologação e produção não são configuráveis por este código, devem ser confirmadas no painel do GitHub pelo proprietário/Muse.
- Caso use proteção de branch com required check CI, não configure um required check que só executa em push com filtro de paths. CI de PR executa em todos os PRs. Confirme que o job test aparece.

### 4. Homologar
Após as etapas acima, merge a branch e ligue EDITORIAL_AUTODEPLOY. Execute Editorial CI e homologação na main pelo botão Run workflow, ou faça um novo commit revisado no backend. Veja o resumo do job registry para o digest. O serviço verifica saúde, admin, blog, API privada e integridade SQLite. Para verificar a partir da VPS:
```bash
curl -fsS http://127.0.0.1:18741/editorial/health
sudo cat /opt/mysoftcon-editorial/homologacao/current
sudo /opt/mysoftcon-editorial/release.sh homologacao backup
```
Homologue com túnel SSH e HTTPS confiável (cookie Secure), configurando origem de teste igual a SITE_URL. Não exponha a porta local. Faça primeiro acesso, recuperação SMTP, login, logout, permissões, criação e edição, rascunho privado, imagem, agendamento, estatísticas e chave do Muse com dados fictícios. Confirme persistência após reinício apenas do serviço de homologação e restauração em banco descartável. Valide também atualização de um digest para outro e simule falha de healthcheck em ambiente descartável. O arquivo approved só deve ser escrito após Alex validar os testes. O operador administrativo lê o digest e aprova:
```bash
digest=$(sudo cat /opt/mysoftcon-editorial/homologacao/current)
sudo /opt/mysoftcon-editorial/release.sh homologacao "approve $digest"
```
Nunca aprove automaticamente a partir do workflow. Uma nova implantação em homologação invalida a aprovação anterior.

### 5. Produção (etapa posterior; não executar nesta entrega)
1. Compare o painel atual e a base independente. A carga inicial tem os três artigos originais, não é um export completo dos rascunhos ou imagens privadas. Migre as diferenças e teste em cópia. Preserve as URLs. Separe credenciais, volumes e configurações. Não reutilize o banco de homologação como produção.
2. Prepare .env de produção (root, 600), verifique backups fora da VPS e a conectividade do reverse proxy. O backend fica privado em 18742. Planeje uma origem HTTPS apropriada para Vercel e limite exposição. A Vercel deve encaminhar /admin, /editorial/:path*, /blog, /blog-:slug e /capas/:file preservando métodos, cookies e Origin. Canonicalize www para mysoftcon.com antes de autenticar. Não ative proxy nem altere rotas públicas sem teste.
3. Com autorização de Alex, crie production-enabled vazio com sudo install -m 600 /dev/null /opt/mysoftcon-editorial/producao/production-enabled e configure EDITORIAL_PRODUCTION_ENABLED=true. Desligue ambos os controles quando não necessários. O workflow Editorial produção ou rollback deve ficar aguardando aprovação do environment. Informe o digest aprovado na homologação, jamais uma tag. Só o mesmo digest é aceito.
4. Smoke tests completos no endereço HTTPS de prévia e no domínio oficial após um PR separado de cutover das rotas. A produção pode rodar internamente antes de apontar a Vercel. Não altere MX, SPF, DKIM, CRM, agenda. Teste recuperação SMTP e publicação autenticada. Posponha o desligamento da plataforma anterior até a migração e a validação.
5. Para voltar imediatamente, restaure o deploy Vercel anterior pelo dashboard. Para voltar o backend, execute o workflow com operation=rollback (revisor obrigatório) ou use sudo release.sh producao rollback. Se for primeira implantação, mantenha a infraestrutura anterior e pare somente o contêiner novo. Banco não é apagado nem restaurado em rollback de código.

### 6. Backup e restauração
Cada atualização salva backup SQLite consistente por API de backup, incluindo imagens e artigos, antes de trocar a imagem. Arquivos ficam no diretório do ambiente em backups/ com soma SHA-256. Não exponha esse diretório. Programe backup diário via timer do sistema, cópia criptografada offsite, retenção de 7 diários e 4 semanais após validação do Muse. Não automaticamente apague cópias ou imagens anteriores. Teste restauração periodicamente em volume descartável. Para restaurar produção, obtenha autorização, pare apenas esse projeto, faça cópia de segurança e use python ops.py restore com a cópia verificada via stdin; revoga sessões e tokens. Nunca restaure por cima da produção só para testar.
 
### 7. Relatório esperado do Muse
Informe digest implantado, resultado da CI e de healthcheck, porta e volume isolados, status revisão/aprovação, status SMTP, teste de login, dados migrados, backup e teste de restauração, preview Vercel, confirmação de nenhuma mudança de produção e pendências. Não inclua segredos. Após configuração inicial, código pode ser atualizado por PR por Alex, Muse ou ChatGPT. A produção permanece uma decisão humana.
