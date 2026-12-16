# Classificados Internos do TRT11 — MVP (protótipo de referência)

Protótipo funcional do sistema descrito no [PRD](docs/PRD_Classificados_Internos_TRT11.md), feito para **acompanhar a demanda junto à TI do TRT11**: mostra o comportamento esperado de cada requisito (RF01–RF22), as regras de negócio e os estados, e deixa explícito o que ainda depende de decisão institucional.

> **Não é um sistema de produção.** Dados, pessoas e unidades são fictícios; a autenticação é simulada; o envio de e-mail é simulado. A plataforma, como no PRD, não autoriza movimentações, não designa funções nem concede teletrabalho.

## Como executar

O sistema precisa de **Node.js 22.13 ou superior** (usa o SQLite embutido do Node; não há dependência nativa nem banco a instalar). A única dependência de pacote é o Express.

### Opção 1 — um clique (recomendada)

| Sistema | Como |
|---|---|
| **Windows** | Dê dois cliques em `iniciar.bat` |
| **Linux / macOS** | `./iniciar.sh` |

O lançador confere a versão do Node (no Windows, se faltar, instala o Node LTS via `winget`; feche e reabra o arquivo depois), roda `npm install` se necessário, sobe o servidor e abre o navegador em **http://localhost:3411**.

### Opção 2 — manual

```bash
node -v              # deve ser v22.13 ou superior
npm install
npm start            # http://localhost:3411 — cria data/classificados.db com dados fictícios na 1ª execução
```

Outros comandos: `npm test` (49 testes) · `npm run seed` (recria o banco de demonstração) · `npm run verificar` (diagnóstico do ambiente).

### Opção 3 — Docker (sem instalar Node)

```bash
docker compose up --build    # http://localhost:3411 ; dados persistem no volume "dados"
```

> A configuração Docker foi escrita mas **não pôde ser testada** no ambiente de desenvolvimento do protótipo.

### Solução de problemas

| Sintoma | Causa provável / solução |
|---|---|
| `ERRO: Node.js x.y é muito antigo` | Instale o Node 22.13+ (`winget install OpenJS.NodeJS.LTS`, `brew install node@22` ou `nvm install 22`), reabra o terminal e confira com `node -v` |
| `dependências não instaladas` | Rode `npm install` (precisa de acesso ao registro npm; atrás de proxy, configure `npm config set proxy`/`https-proxy`) |
| `EADDRINUSE` / página de outro sistema aparece | A porta está ocupada: `PORT=4500 npm start` (PowerShell: `$env:PORT=4500; npm start`) |
| `ERR_CONNECTION_REFUSED` | O servidor não está rodando na sua máquina; inicie com um dos comandos acima e mantenha a janela aberta |
| Quer zerar os dados da demonstração | Pare o servidor e rode `npm run seed` |

Variáveis de ambiente (ver [`.env.example`](.env.example)): `PORT` (padrão 3411), `DB_PATH`, `BASE_URL`, `AUTH_MODE`, `SEED_DEMO`, `WORKER_INTERVAL_MS`.

## Roteiro de demonstração

Na tela de entrada, escolha um perfil fictício (sem senha):

| Perfil | O que mostrar |
|---|---|
| **Maria Souza** (servidora) | Mural e filtros; anúncio com avisos de teletrabalho/FC; inscrição com ciência e protocolo; *Minhas candidaturas*; confirmar entrevista / pedir reagendamento; desistir; enviar dúvida |
| **Ana Costa** (responsável SGPES) | *Minhas vagas*; criar vaga com prévia e validação de obrigatórios; publicar; candidatos por etapa; análise individual; propor entrevista (alerta de sobreposição); registrar resultado com fundamento; formalização → preenchimento parcial/total; encerrar/cancelar/reabrir com motivo; responder dúvidas e publicar esclarecimento impessoal |
| **Paula Reis** (avaliadora) | Vê e comenta candidatos das vagas vinculadas; não decide resultado nem administra |
| **Helena Barros** (gestora funcional) | Vínculos responsável–unidade, desligamento e reatribuição, tabelas (unidades/FC), auditoria, indicadores, moderação (cancelar) |
| **Rafael Tech** (admin. técnico) | Fila de e-mails (falhas, retentativas, reenvio), parâmetros técnicos, **simulação de falha de e-mail**, auditoria |

Vagas de exemplo cobrem todos os estados: aguardando início, inscrições abertas, em seleção (com entrevistas), em formalização, preenchida, cancelada e rascunho.

## O que está implementado × simulado

| Tema | Situação no protótipo |
|---|---|
| Regras de negócio, estados, permissões, auditoria, notificações, indicadores | **Implementado e testado** (ver [rastreabilidade](docs/RASTREABILIDADE.md)) |
| Autenticação institucional (RF01) | **Simulada** (`AUTH_MODE=demo`). O restante da aplicação depende apenas do usuário da sessão; o ponto de troca é `src/routes/auth.js` e `src/auth.js` |
| E-mail | **Simulado** (`src/notify.js`: fila assíncrona, tentativas, falhas e reenvio reais; o *driver* apenas aceita a mensagem) |
| Banco de dados | SQLite de arquivo único, adequado para demonstração; produção exige decisão da TI |
| Acessibilidade, desempenho, capacidade, segurança de infraestrutura | **Não homologados** — práticas básicas aplicadas, sem auditoria formal |

As decisões em aberto e as premissas assumidas estão em [`docs/PENDENCIAS_TI.md`](docs/PENDENCIAS_TI.md).

## Estrutura

```
src/            API (Express 5) e regras de negócio
  routes/       vagas, candidaturas, entrevistas, dúvidas, admin, indicadores, auth
  core.js       transições compartilhadas (desfecho geral, cancelamento de entrevistas)
  notify.js     fila de notificações (RF14)
  db.js         esquema SQLite, transações, auditoria imutável (triggers)
public/         SPA em JS puro (sem build), 12 telas do PRD §14, CSP restritiva
test/           testes automatizados (node:test) com servidor efêmero
docs/           PRD, rastreabilidade, pendências para a TI, arquitetura
```

Detalhes técnicos: [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Backup e restauração

```bash
node src/backup-cli.js backup backups/copia.db     # cópia consistente (VACUUM INTO) + verificação
node src/backup-cli.js verificar backups/copia.db  # integridade e contagens por tabela
```
