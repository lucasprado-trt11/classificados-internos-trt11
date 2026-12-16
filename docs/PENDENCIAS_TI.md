# Pendências e decisões para a TI e a gestão do produto

Este documento separa (A) o que o protótipo **assumiu** para poder funcionar, (B) o que **depende de decisão institucional** (já apontado no PRD) e (C) o que a **TI precisa definir/substituir** para uma versão de produção. Nada aqui foi validado com o TRT11; são pontos levantados a partir do PRD e da construção do protótipo.

## A. Premissas assumidas no protótipo (validar ou ajustar)

| # | Premissa | Onde | Alternativa a considerar |
|---|---|---|---|
| A1 | A autoridade para administrar uma vaga decorre de ser **responsável pela unidade**; "responsável principal" e "substituto" são designações da vaga (quem é nomeado e notificado) | `src/perms.js` | Autoridade vinculada apenas à designação da vaga |
| A2 | **Responsáveis e avaliadores da vaga não podem se inscrever nela** (conflito de interesse). *Regra não prevista no PRD* | `routes/candidaturas.js` | Permitir, com declaração/impedimento |
| A3 | Quem **desiste não pode se reinscrever** na mesma vaga (unicidade por vaga + servidor) | `db.js` | Permitir reinscrição enquanto o prazo estiver aberto |
| A4 | **Resultado só após o fim das inscrições**; "não selecionado" por encerramento/preenchimento reutiliza o status *Não selecionado* com explicação no histórico | `routes/candidaturas.js`, `core.js` | Status próprio para "vaga encerrada sem preenchimento" |
| A5 | Resultado individual é **comunicado no momento do registro** (não em lote ao final) | `routes/candidaturas.js` | Comunicação em lote após a conclusão da seleção |
| A6 | Resultado registrado é **definitivo** na interface (sem reversão); ajuste exige reabertura/decisão fora da aplicação | idem | Fluxo de retificação com motivo |
| A7 | Após haver inscrições, **critérios/etapas/requisitos eliminatórios ficam bloqueados** (PRD §10.3 regra 4 admite "bloquear ou retificar") | `routes/vagas.js` | Procedimento expresso de retificação com aviso e novo prazo |
| A8 | Publicação **direta** por responsáveis autorizados, sem aprovação prévia (PRD §8.1 propõe esse modelo) | `routes/vagas.js` | Etapa de aprovação por área competente |
| A9 | Gestão funcional pode **cancelar** vagas (moderação) sem acessar candidaturas | `routes/vagas.js` | Moderação por ocultação/suspensão em vez de cancelamento |
| A10 | Níveis de FC (`FC-01`…`FC-06`) são **ilustrativos**; sem valores remuneratórios (PRD §7.1) | `src/seed.js` | Tabela validada institucionalmente |
| A11 | Entrevista é **"prevista" ou não** por vaga (campo adicional ao PRD); só vagas com entrevista permitem agendamento | `routes/entrevistas.js` | Etapas configuráveis |
| A12 | Fuso fixo **America/Manaus (UTC−04:00)**, sempre explícito em telas e mensagens | `src/util.js`, `public/js/ui.js` | Fuso por usuário/unidade (outras comarcas da região) |
| A13 | Aviso de nova inscrição ao responsável é **imediato** (o PRD prevê "aviso ou resumo configurável"; resumo não implementado) | `core.js` | Resumo diário configurável |
| A14 | Avaliação por "aderência" (atende / parcialmente / não atende) é um registro humano **sem pontuação nem ranking** | `routes/candidaturas.js` | Texto livre apenas |
| A15 | Indicador *candidaturas sem desfecho comunicado* = candidaturas com desfecho registrado sem mensagem de resultado/cancelamento **aceita pelo serviço de e-mail** | `routes/indicadores.js` | Definição institucional diferente |

## B. Decisões institucionais já previstas no PRD (§1, §5.1, §16.1, §17)

1. **Unidade demandante, gestão do produto e responsabilidade técnica** ("a definir" no PRD).
2. **Fonte validada do vínculo responsável–unidade** e do cadastro de servidores (nome, matrícula, cargo, unidade, e-mail).
3. **Ciência da chefia** sobre inscrições: no MVP a unidade de origem **não** é notificada; qualquer ciência deve ser definida e informada previamente ao candidato.
4. **Política de LGPD**: finalidade por categoria de dado, base legal, perfis autorizados, **prazos de retenção** (o parâmetro existe, mas nenhuma rotina de expurgo foi implementada), direitos dos titulares, exportação/compartilhamento, tratamento de logs e backups, responsáveis por incidentes. O texto do **aviso de privacidade** na inscrição é provisório.
5. **Necessidade de procedimento administrativo** associado à efetivação (o PRD mantém seleção, formalização e preenchimento separados; a integração com processo administrativo está fora do MVP).
6. **Critérios de homologação de acessibilidade** e metas de desempenho (PRD cita meta inicial de 3 s, "sujeita à validação de capacidade e ambiente").
7. **Teletrabalho e FC**: redação padronizada dos avisos (o protótipo usa texto próprio) e política de publicação de "possibilidade futura de função".
8. **Anexos** (currículo etc.): fora do MVP; exigiriam requisitos de segurança e retenção próprios.

## C. Itens técnicos a definir/substituir pela TI

| Tema | Estado no protótipo | O que a TI precisa decidir |
|---|---|---|
| **Autenticação (RF01)** | Login por perfil fictício (`AUTH_MODE=demo`) | Provedor institucional (SSO/OIDC/SAML/LDAP), mapeamento de atributos, política de sessão (hoje: expiração por inatividade configurável, padrão 30 min) |
| **Perfis e vínculos** | Tabelas locais populadas manualmente (administração) | Fonte de verdade e sincronização (RH/diretório) |
| **E-mail** | *Driver* simulado; fila, tentativas, falhas e reenvio funcionam | Serviço de envio (SMTP/relay institucional), remetente, domínios permitidos, política de bounces |
| **Banco de dados** | SQLite em arquivo único | SGBD institucional (ex.: PostgreSQL), esquema/migrações versionadas, paginação das listagens (hoje sem paginação) |
| **Hospedagem e rede** | Servidor Node simples, sem TLS | TLS no proxy reverso, rede interna/VPN, balanceamento, cabeçalhos de segurança adicionais (já há CSP, `nosniff`, cookie `HttpOnly`/`SameSite=Strict`) |
| **Segurança** | Autorização no servidor em toda rota; proteção CSRF por cabeçalho + `SameSite`; auditoria imutável | Revisão de segurança independente, *rate limiting*, gestão de segredos, política de logs |
| **Observabilidade** | Logs em console; fila e falhas visíveis na administração | Métricas, alertas e painéis (erros, fila, falhas de e-mail) |
| **Continuidade** | Rotina de backup/verificação (`src/backup-cli.js`) | Política de backup, retenção, RPO/RTO e teste de restauração no ambiente real |
| **Capacidade/desempenho** | **Não medidos** | Volume esperado de usuários/vagas e teste de carga (meta de 3 s é do PRD) |
| **Acessibilidade** | Práticas básicas (rótulos, foco visível, contraste, navegação por teclado, `aria-live`, tabelas com cabeçalhos); **sem auditoria formal** | Homologação (ex.: eMAG/WCAG) por equipe competente |
| **Calendário** | Fora do escopo (agenda só interna à aplicação) | Integração opcional futura |

## D. Limitações conhecidas do protótipo

- Alerta de sobreposição de entrevistas considera apenas entrevistas registradas na aplicação.
- Listagens do mural e das tabelas administrativas não são paginadas.
- Não há rotina de expurgo/anonimização de dados (retenção indefinida).
- Reenvio de mensagens e processamento da fila rodam em um único processo.
- Não há testes automatizados de interface (a verificação visual foi manual, em navegador real, desktop e celular).
