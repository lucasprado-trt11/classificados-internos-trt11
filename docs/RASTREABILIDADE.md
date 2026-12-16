# Rastreabilidade — PRD → protótipo

Legenda de situação: **Implementado** = comportamento do PRD presente e coberto por teste automatizado; **Simulado** = comportamento presente com componente substituído por simulação; **Parcial** = parte do requisito; **Pendente** = depende de decisão ou trabalho fora do protótipo.

Testes: `npm test` (49 casos em `test/`). Arquivos: `acesso`, `vagas`, `inscricao`, `fluxo`, `entrevistas`, `notificacoes`, `duvidas`, `continuidade`.

## Requisitos funcionais (PRD §9)

| ID | Requisito | Situação | Onde | Teste |
|---|---|---|---|---|
| RF01 | Autenticação — não autenticado não acessa | **Simulado** (login por perfil fictício; bloqueio real no servidor) | `src/auth.js`, `src/app.js` (`exigirLogin`) | `acesso`: RF01, login/logout, CSRF, expiração de sessão |
| RF02 | Mural com título, unidade, localidade, teletrabalho, FC, prazo e situação | Implementado | `routes/vagas.js` (`GET /`), `views/publico.js` | `vagas`: RF02/RF03 |
| RF03 | Busca e filtros combináveis (texto, unidade, localidade, teletrabalho, FC) | Implementado | idem | `vagas`: RF02/RF03 |
| RF04 | Cadastro bloqueia publicação sem obrigatórios (incl. condicionais de teletrabalho e FC) | Implementado | `camposFaltantes` em `routes/vagas.js` | `vagas`: RF04 (3 casos) |
| RF05 | Prévia antes de publicar | Implementado (prévia no cliente com o mesmo componente do anúncio) | `public/js/anuncio.js`, `views/unidade.js` | verificação visual |
| RF06 | Inscrições só no intervalo (limite final inclusivo) | Implementado | `status.js` (`situacaoVaga`), `routes/candidaturas.js` | `vagas`: RF06 / limite do prazo |
| RF07 | Inscrição gera identificador e confirmação persistida | Implementado | `routes/candidaturas.js` | `inscricao`: RF07 (2 casos) |
| RF08 | Impede inscrição duplicada | Implementado (restrição `UNIQUE` + verificação em transação) | `db.js`, `routes/candidaturas.js` | `inscricao`: RF08, duplo clique |
| RF09 | Painel do candidato: inscrições, situações, entrevistas e comunicações | Implementado | `GET /candidaturas/minhas`, `/candidaturas/:id` | `inscricao`, `entrevistas` |
| RF10 | Painel da unidade, filtro por etapa | Implementado (ordem de inscrição, sem ranking) | `GET /vagas/:id/candidaturas` | `inscricao`: RF10 |
| RF11 | Dúvidas com acesso restrito e esclarecimento público impessoal | Implementado | `routes/duvidas.js` | `duvidas` (2 casos) |
| RF12 | Entrevista: data, horário, duração, formato, local/link; alerta de sobreposição | Implementado (sobreposição só entre entrevistas registradas na aplicação) | `routes/entrevistas.js` | `entrevistas`: RF12 (3 casos) |
| RF13 | Candidato confirma ou pede reagendamento | Implementado | idem | `entrevistas`: RF12/RF13 |
| RF14 | E-mail: eventos geram mensagens e registro | **Simulado** (fila, tentativas, falhas e reenvio reais; envio simulado) | `src/notify.js` | `notificacoes` (5 casos) |
| RF15 | Desistência registrada e confirmada | Implementado | `routes/candidaturas.js` | `inscricao`: RF15 |
| RF16 | Resultado: selecionados e demais desfechos (com fundamento) | Implementado | `POST /candidaturas/:id/resultado` | `fluxo`: RF16/RF17 |
| RF17 | Preenchimento exige confirmação explícita; parcial não encerra | Implementado | `POST /vagas/:id/preenchimento` | `fluxo`: RF16/RF17 |
| RF18 | Encerramento sem preenchimento exige motivo | Implementado | `POST /vagas/:id/encerrar` | `fluxo`: RF18 |
| RF19 | Cancelamento exige motivo e comunica candidatos | Implementado | `POST /vagas/:id/cancelar` | `fluxo`: RF19 e moderação |
| RF20 | Auditoria: autor, ação, data, hora, entidade | Implementado (tabela imutável por triggers) | `src/audit.js`, `db.js` | `acesso`: RF20 |
| RF21 | Alteração preserva histórico e comunica mudanças materiais | Implementado (diff antes/depois na auditoria) | `PUT /vagas/:id` | `vagas`: regra 4 / RF21 |
| RF22 | Indicadores básicos sem exposição indevida | Implementado (agregados, escopo por perfil) | `routes/indicadores.js` | `fluxo`: RF22 |

## Regras de negócio (PRD §10.3)

| # | Regra | Situação | Teste |
|---|---|---|---|
| 1 | Candidato não acessa dados/avaliações dos demais | Implementado | `acesso`: candidatura alheia; candidato não vê avaliações |
| 2 | Alterações materiais avisam inscritos | Implementado | `vagas`: regra 4 / RF21 |
| 3 | Não reduzir prazo para antes de agora | Implementado | `vagas`: regra 3 |
| 4 | Mudança de critérios após inscrições bloqueada | Implementado (opção "bloquear"; retificação formal fica para decisão institucional) | `vagas`: regra 4 |
| 5 | Reabertura registra motivo e notifica envolvidos | Implementado | `fluxo`: regra 5 |
| 6 | Anúncio publicado não é excluído pela interface comum | Implementado | `vagas`: regra 6 |
| 7 | Sem classificação automática por palavras-chave | Implementado (nenhum cálculo de pontuação/ranking) | `inscricao`: RF10 |
| 8 | Selecionados ≤ oportunidades | Implementado | `fluxo`: LIMITE_SELECIONADOS |
| 9 | Observações vinculadas a atividades e critérios | Parcial (orientação na tela e aderência aos critérios; vínculo é textual) | `acesso`: avaliador |
| 10 | Encerramento dá desfecho a todas as candidaturas ativas | Implementado | `fluxo`: RF16/RF17, RF18, RF19 |

## Testes obrigatórios (PRD §15.1)

| Teste | Situação | Onde |
|---|---|---|
| Acesso à candidatura alheia | Implementado | `acesso` |
| Administração de vaga de outra unidade | Implementado | `acesso` |
| Duplo clique na inscrição | Implementado (6 requisições simultâneas → 1 inscrição) | `inscricao` |
| Inscrição no limite do prazo | Implementado | `vagas` |
| Falha de e-mail após confirmação | Implementado | `notificacoes` |
| Agendamento concorrente | Implementado | `entrevistas` |
| Alteração de vaga com inscritos | Implementado | `vagas` |
| Cancelamento com entrevistas futuras | Implementado | `fluxo` |
| Preenchimento parcial | Implementado | `fluxo` |
| Troca ou desligamento do responsável | Implementado | `continuidade` |
| Restauração de backup | Implementado em escala de protótipo (SQLite); procedimento real depende do ambiente da TI | `continuidade` |

## Critérios de conclusão do MVP (PRD §17)

| # | Critério | Situação |
|---|---|---|
| 1–11 | Fluxos de publicação, inscrição, acompanhamento, dúvidas, entrevistas, resultado, desfecho a todos, permissões, auditoria e tratamento de falhas de e-mail | **Atendidos no protótipo**, conforme tabelas acima |
| 12 | Aviso de privacidade e retenção aprovados | **Pendente** — texto provisório na tela de inscrição; aprovação, base legal e prazos são institucionais (PRD §16.1) |
| 13 | Testes funcionais, de segurança e de acessibilidade concluídos | **Parcial** — funcionais e de autorização automatizados; **sem** teste de segurança por terceiros nem homologação de acessibilidade |

## Telas (PRD §14)

Todas as 12 existem: mural, detalhe da vaga, inscrição, minhas candidaturas, detalhe da candidatura, minhas vagas, criar/editar anúncio, candidatos da vaga, análise individual, entrevistas, dúvidas e administração (mais indicadores e entrada). Os anúncios seguem o esboço do §14.1.
