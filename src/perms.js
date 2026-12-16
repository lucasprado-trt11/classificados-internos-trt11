import { erro } from './util.js';

// Autorização SEMPRE no servidor (PRD §15). A autoridade para administrar uma vaga decorre de o usuário
// ser responsável pela unidade da vaga (§5.1: vínculo cadastrado/validado). Responsável principal e substituto
// são designações da vaga (quem é nomeado e notificado); a permissão continua dependendo do vínculo com a unidade.

export const gerencia = (user, vaga) => user.unidadesResp.has(vaga.unidade_id);

export function avaliaVaga(db, user, vagaId) {
  return !!db.prepare('SELECT 1 FROM vaga_avaliadores WHERE vaga_id = ? AND usuario_id = ?').get(vagaId, user.id);
}

export function podeVerCandidaturas(db, user, vaga) {
  return gerencia(user, vaga) || avaliaVaga(db, user, vaga.id);
}

export function exigirGerencia(user, vaga) {
  if (!gerencia(user, vaga)) throw erro.proibido('Você não tem autorização para administrar esta vaga.');
}

export function exigirGestorOuAdmin(user) {
  if (!user.gestor && !user.admin) throw erro.proibido('Acesso restrito à gestão funcional/técnica.');
}

// Moderação (cancelamento) pela gestão funcional — sem acesso às candidaturas por padrão (§5).
export const podeModerar = (user) => user.gestor;

// Usuários que devem ser avisados sobre uma vaga: responsável principal e substituto (ativos).
// Se ambos estiverem inativos (troca/desligamento), recai sobre os demais responsáveis ativos da unidade.
export function responsaveisDaVaga(db, vaga) {
  const ativoDe = (id) => db.prepare('SELECT ativo FROM usuarios WHERE id = ?').get(id)?.ativo;
  const ids = [vaga.responsavel_id, vaga.substituto_id].filter((id) => id && ativoDe(id));
  if (ids.length) return ids;
  return db.prepare(
    `SELECT ur.usuario_id AS id FROM unidade_responsaveis ur JOIN usuarios u ON u.id = ur.usuario_id
     WHERE ur.unidade_id = ? AND u.ativo = 1`,
  ).all(vaga.unidade_id).map((r) => r.id);
}
