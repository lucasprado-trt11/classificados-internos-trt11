import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { CONFIG_PADRAO } from './config.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS unidades (
  id INTEGER PRIMARY KEY, sigla TEXT NOT NULL UNIQUE, nome TEXT NOT NULL, ativa INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS fc_niveis (
  id INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE, descricao TEXT, ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, matricula TEXT NOT NULL UNIQUE, email TEXT NOT NULL UNIQUE,
  cargo TEXT, unidade_id INTEGER REFERENCES unidades(id),
  is_gestor INTEGER NOT NULL DEFAULT 0, is_admin INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS unidade_responsaveis (
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id), unidade_id INTEGER NOT NULL REFERENCES unidades(id),
  PRIMARY KEY (usuario_id, unidade_id)
);
CREATE TABLE IF NOT EXISTS sessoes (
  token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), criada_em TEXT NOT NULL, ultimo_acesso TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vagas (
  id INTEGER PRIMARY KEY,
  unidade_id INTEGER NOT NULL REFERENCES unidades(id),
  status TEXT NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho','publicada','em_formalizacao','preenchida','encerrada','cancelada')),
  titulo TEXT, localidade TEXT, quantidade INTEGER CHECK (quantidade IS NULL OR quantidade > 0), atividades TEXT,
  aceita_teletrabalho INTEGER, modalidade_teletrabalho TEXT CHECK (modalidade_teletrabalho IS NULL OR modalidade_teletrabalho IN ('integral','parcial')),
  condicoes_presencialidade TEXT,
  possui_fc INTEGER, fc_nivel_id INTEGER REFERENCES fc_niveis(id), fc_denominacao TEXT, fc_condicoes TEXT,
  conhecimentos TEXT, habilidades TEXT, experiencia TEXT, requisitos_eliminatorios TEXT,
  criterios_analise TEXT, etapas_previstas TEXT, entrevista_prevista INTEGER NOT NULL DEFAULT 0,
  inicio_inscricoes TEXT, fim_inscricoes TEXT, previsao_conclusao TEXT,
  responsavel_id INTEGER NOT NULL REFERENCES usuarios(id), substituto_id INTEGER REFERENCES usuarios(id),
  informacoes_complementares TEXT, referencia_administrativa TEXT,
  qtd_preenchida INTEGER NOT NULL DEFAULT 0, motivo_desfecho TEXT, versao INTEGER NOT NULL DEFAULT 1,
  criada_em TEXT NOT NULL, atualizada_em TEXT NOT NULL, publicada_em TEXT, encerrada_em TEXT
);
CREATE TABLE IF NOT EXISTS vaga_avaliadores (
  vaga_id INTEGER NOT NULL REFERENCES vagas(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  PRIMARY KEY (vaga_id, usuario_id)
);
CREATE TABLE IF NOT EXISTS candidaturas (
  id INTEGER PRIMARY KEY, protocolo TEXT UNIQUE,
  vaga_id INTEGER NOT NULL REFERENCES vagas(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  nome TEXT NOT NULL, matricula TEXT NOT NULL, email TEXT NOT NULL, unidade_atual TEXT, cargo TEXT,
  resumo_profissional TEXT NOT NULL, conhecimentos_experiencias TEXT NOT NULL, interesse TEXT NOT NULL,
  ciente_condicoes INTEGER NOT NULL, ciente_privacidade INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'inscricao_recebida'
    CHECK (status IN ('inscricao_recebida','em_analise','entrevista_proposta','entrevista_confirmada','entrevista_realizada',
                      'selecionado','nao_selecionado','desistencia','encerrada_cancelamento')),
  fundamento_resultado TEXT,
  criada_em TEXT NOT NULL, atualizada_em TEXT NOT NULL,
  UNIQUE (vaga_id, usuario_id)
);
CREATE TABLE IF NOT EXISTS candidatura_eventos (
  id INTEGER PRIMARY KEY, candidatura_id INTEGER NOT NULL REFERENCES candidaturas(id),
  ts TEXT NOT NULL, tipo TEXT NOT NULL, descricao TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS avaliacoes (
  id INTEGER PRIMARY KEY, candidatura_id INTEGER NOT NULL REFERENCES candidaturas(id),
  autor_id INTEGER NOT NULL REFERENCES usuarios(id),
  aderencia TEXT NOT NULL CHECK (aderencia IN ('atende','atende_parcialmente','nao_atende')),
  observacao TEXT NOT NULL, criada_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entrevistas (
  id INTEGER PRIMARY KEY, candidatura_id INTEGER NOT NULL REFERENCES candidaturas(id),
  inicio TEXT NOT NULL, fim TEXT NOT NULL, duracao_min INTEGER NOT NULL, fuso TEXT NOT NULL,
  modalidade TEXT NOT NULL CHECK (modalidade IN ('presencial','remota')), local_ou_link TEXT NOT NULL, orientacoes TEXT,
  status TEXT NOT NULL DEFAULT 'proposta'
    CHECK (status IN ('proposta','confirmada','reagendamento_solicitado','realizada','cancelada','substituida')),
  motivo TEXT, criada_por INTEGER NOT NULL REFERENCES usuarios(id), criada_em TEXT NOT NULL, atualizada_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entrevista_participantes (
  entrevista_id INTEGER NOT NULL REFERENCES entrevistas(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  PRIMARY KEY (entrevista_id, usuario_id)
);
CREATE TABLE IF NOT EXISTS duvidas (
  id INTEGER PRIMARY KEY, vaga_id INTEGER NOT NULL REFERENCES vagas(id), usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  pergunta TEXT NOT NULL, criada_em TEXT NOT NULL,
  resposta TEXT, respondida_por INTEGER REFERENCES usuarios(id), respondida_em TEXT,
  esclarecimento_publico TEXT
);
CREATE TABLE IF NOT EXISTS notificacoes (
  id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, evento TEXT NOT NULL,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id), email TEXT NOT NULL,
  vaga_id INTEGER, candidatura_id INTEGER,
  assunto TEXT NOT NULL, corpo TEXT NOT NULL, link TEXT,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviado','falha','esgotado','descartado')),
  tentativas INTEGER NOT NULL DEFAULT 0, proximo_envio TEXT NOT NULL, ultimo_erro TEXT,
  criada_em TEXT NOT NULL, enviada_em TEXT
);
CREATE INDEX IF NOT EXISTS idx_notif_status ON notificacoes(status, proximo_envio);
CREATE INDEX IF NOT EXISTS idx_notif_usuario ON notificacoes(usuario_id);
CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY, ts TEXT NOT NULL, usuario_id INTEGER, usuario_nome TEXT,
  acao TEXT NOT NULL, entidade TEXT NOT NULL, entidade_id INTEGER, detalhes TEXT
);
CREATE TRIGGER IF NOT EXISTS auditoria_imutavel_upd BEFORE UPDATE ON auditoria
BEGIN SELECT RAISE(ABORT, 'auditoria é imutável'); END;
CREATE TRIGGER IF NOT EXISTS auditoria_imutavel_del BEFORE DELETE ON auditoria
BEGIN SELECT RAISE(ABORT, 'auditoria é imutável'); END;
CREATE TABLE IF NOT EXISTS configuracoes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS satisfacao (
  id INTEGER PRIMARY KEY, nota INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5), comentario TEXT, criada_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cand_vaga ON candidaturas(vaga_id);
CREATE INDEX IF NOT EXISTS idx_cand_usuario ON candidaturas(usuario_id);
CREATE INDEX IF NOT EXISTS idx_entrev_cand ON entrevistas(candidatura_id);
`;

export function openDb(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  const ins = db.prepare('INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES (?, ?)');
  for (const [k, v] of Object.entries(CONFIG_PADRAO)) ins.run(k, v);
  return db;
}

// Transação com bloqueio de escrita imediato. Handlers são síncronos dentro da transação,
// portanto operações concorrentes são serializadas (importante para RF08 e agendamento).
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* já finalizada */ }
    throw e;
  }
}

export function getConfig(db, chave) {
  return db.prepare('SELECT valor FROM configuracoes WHERE chave = ?').get(chave)?.valor ?? CONFIG_PADRAO[chave] ?? '';
}
