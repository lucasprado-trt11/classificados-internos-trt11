# Arquitetura do protótipo

## Visão geral

```
Navegador (SPA, JS puro)  ──HTTP/JSON──▶  API Express 5  ──▶  SQLite (node:sqlite)
   public/                                   src/                 data/classificados.db
                                               │
                                               └─ worker de e-mail (fila em `notificacoes`)
```

- **Sem build**: o frontend é servido como arquivos estáticos (módulos ES). CSP `default-src 'self'` — sem *scripts* nem estilos inline.
- **Transações síncronas**: cada operação de escrita executa dentro de `BEGIN IMMEDIATE … COMMIT` sem `await` no meio; com isso as operações concorrentes (duplo clique, agendamento simultâneo) são serializadas e as verificações de unicidade/sobreposição não sofrem corrida.
- **Autorização no servidor** em toda rota (`src/perms.js`); a interface apenas esconde ações indisponíveis.
- **Relógio injetável** (`src/clock.js`) para testar prazos de forma determinística.

## Estados da vaga

O status gravado é um de: `rascunho`, `publicada`, `em_formalizacao`, `preenchida`, `encerrada`, `cancelada`. A **situação exibida** combina o status com o prazo:

```mermaid
stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> Publicada: publicar (valida obrigatórios)
    state Publicada {
        [*] --> AguardandoInicio: agora < início
        AguardandoInicio --> InscricoesAbertas: início ≤ agora ≤ fim
        InscricoesAbertas --> EmSelecao: agora > fim (o prazo encerra inscrições, não a seleção)
    }
    Publicada --> EmFormalizacao: ≥ 1 selecionado
    EmFormalizacao --> Preenchida: preenchimento total confirmado
    EmFormalizacao --> EmFormalizacao: preenchimento parcial
    Publicada --> Encerrada: encerrar (motivo)
    EmFormalizacao --> Encerrada: encerrar (motivo)
    Publicada --> Cancelada: cancelar (motivo)
    EmFormalizacao --> Cancelada: cancelar (motivo)
    Encerrada --> Publicada: reabrir (motivo)
```

## Estados da candidatura

`inscricao_recebida → em_analise → entrevista_proposta → entrevista_confirmada → entrevista_realizada → selecionado | nao_selecionado`, com saídas `desistencia` (pelo candidato) e `encerrada_cancelamento` (cancelamento da vaga). Reagendamento é evento da entrevista (a anterior fica `substituida`).

## Modelo de dados (resumo)

```mermaid
erDiagram
    UNIDADES ||--o{ VAGAS : anuncia
    UNIDADES ||--o{ UNIDADE_RESPONSAVEIS : tem
    USUARIOS ||--o{ UNIDADE_RESPONSAVEIS : exerce
    USUARIOS ||--o{ CANDIDATURAS : faz
    VAGAS ||--o{ CANDIDATURAS : recebe
    VAGAS ||--o{ VAGA_AVALIADORES : tem
    VAGAS ||--o{ DUVIDAS : recebe
    CANDIDATURAS ||--o{ AVALIACOES : possui
    CANDIDATURAS ||--o{ ENTREVISTAS : possui
    CANDIDATURAS ||--o{ CANDIDATURA_EVENTOS : historico
    ENTREVISTAS ||--o{ ENTREVISTA_PARTICIPANTES : entrevistadores
    USUARIOS ||--o{ NOTIFICACOES : recebe
```

Restrições relevantes: `UNIQUE(vaga_id, usuario_id)` em `candidaturas` (RF08); `notificacoes.chave UNIQUE` (proteção contra duplicação); triggers que abortam `UPDATE`/`DELETE` em `auditoria` (RF20).

## Notificações (RF14)

1. O evento de negócio grava a notificação **na mesma transação** (`pendente`), com chave de idempotência.
2. O *worker* seleciona `pendente`/`falha` com `proximo_envio ≤ agora`, chama o *driver* e marca `enviado` (aceito pelo serviço) ou `falha`/`esgotado` (tentativas limitadas, intervalo crescente). Destinatários inativos são `descartado`.
3. A mesma tabela alimenta o histórico de **Comunicações** do candidato; falha de e-mail não apaga a informação da aplicação.
4. A administração técnica vê a fila, os erros e pode reenviar.

## API (resumo)

| Área | Rotas principais |
|---|---|
| Sessão | `POST /api/auth/login` (demo), `POST /api/auth/logout`, `GET /api/me`, `GET /api/ref` |
| Vagas | `GET /api/vagas`, `GET /api/vagas/minhas`, `GET/PUT/DELETE /api/vagas/:id`, `POST /api/vagas`, `POST /api/vagas/:id/{publicar,formalizacao,preenchimento,encerrar,cancelar,reabrir}` |
| Candidaturas | `POST /api/vagas/:id/candidaturas`, `GET /api/candidaturas/{minhas,:id}`, `GET /api/vagas/:id/candidaturas`, `POST /api/candidaturas/:id/{desistir,avaliacoes,analise,resultado}` |
| Entrevistas | `POST /api/candidaturas/:id/entrevistas`, `GET /api/entrevistas`, `POST /api/entrevistas/:id/{confirmar,reagendar,cancelar,realizada}` |
| Dúvidas | `POST/GET /api/vagas/:id/duvidas`, `POST /api/duvidas/:id/responder` |
| Gestão | `GET /api/indicadores`, `POST /api/satisfacao`, `/api/admin/*` (painel, responsáveis, usuários, tabelas, configurações, notificações, auditoria) |

Erros seguem `{ "erro": { "codigo", "mensagem", "campos?" } }`; requisições que alteram estado exigem o cabeçalho `X-Requested-With: classificados`.
