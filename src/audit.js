import { clock } from './clock.js';

// RF20 — registra autor, ação, data, hora e entidade. A tabela é protegida por triggers contra UPDATE/DELETE.
export function audit(db, usuario, acao, entidade, entidadeId, detalhes = null) {
  db.prepare(
    'INSERT INTO auditoria (ts, usuario_id, usuario_nome, acao, entidade, entidade_id, detalhes) VALUES (?,?,?,?,?,?,?)',
  ).run(
    clock.iso(),
    usuario?.id ?? null,
    usuario?.nome ?? 'sistema',
    acao,
    entidade,
    entidadeId ?? null,
    detalhes ? JSON.stringify(detalhes) : null,
  );
}
