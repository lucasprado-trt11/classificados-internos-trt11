import { clock } from './clock.js';
import { audit } from './audit.js';
import { notificar } from './notify.js';
import { responsaveisDaVaga } from './perms.js';
import { erro, fmtDataHora } from './util.js';
import { CAND_ATIVAS, ENTREVISTA_ABERTAS, situacaoVaga, VAGA_SITUACOES } from './status.js';

const SQL_VAGA = `
  SELECT v.*, u.sigla AS unidade_sigla, u.nome AS unidade_nome, fc.codigo AS fc_codigo,
         r.nome AS responsavel_nome, s.nome AS substituto_nome
  FROM vagas v
  JOIN unidades u ON u.id = v.unidade_id
  LEFT JOIN fc_niveis fc ON fc.id = v.fc_nivel_id
  LEFT JOIN usuarios r ON r.id = v.responsavel_id
  LEFT JOIN usuarios s ON s.id = v.substituto_id`;

export function carregarVaga(db, id) {
  const v = db.prepare(`${SQL_VAGA} WHERE v.id = ?`).get(Number(id));
  if (!v) throw erro.naoEncontrado('Vaga não encontrada.');
  return v;
}

export function listarVagasBase(db) {
  return db.prepare(`${SQL_VAGA} WHERE v.status <> 'rascunho' ORDER BY v.id`).all();
}

export function listarVagasPorUnidades(db, unidades) {
  if (!unidades.length) return [];
  const marcas = unidades.map(() => '?').join(',');
  return db.prepare(`${SQL_VAGA} WHERE v.unidade_id IN (${marcas}) ORDER BY v.atualizada_em DESC`).all(...unidades);
}

export function vagasDoAvaliador(db, usuarioId) {
  return db.prepare(`${SQL_VAGA} WHERE v.id IN (SELECT vaga_id FROM vaga_avaliadores WHERE usuario_id = ?)`).all(usuarioId);
}

export function decorarVaga(v) {
  const situacao = situacaoVaga(v, clock.iso());
  return { ...v, situacao, situacao_rotulo: VAGA_SITUACOES[situacao] };
}

export function setStatusCandidatura(db, candId, novo, descricao, tipo = 'status') {
  const agora = clock.iso();
  db.prepare('UPDATE candidaturas SET status = ?, atualizada_em = ? WHERE id = ?').run(novo, agora, candId);
  db.prepare('INSERT INTO candidatura_eventos (candidatura_id, ts, tipo, descricao) VALUES (?,?,?,?)').run(candId, agora, tipo, descricao);
}

export function eventoCandidatura(db, candId, tipo, descricao) {
  db.prepare('INSERT INTO candidatura_eventos (candidatura_id, ts, tipo, descricao) VALUES (?,?,?,?)').run(candId, clock.iso(), tipo, descricao);
}

export function contarSelecionados(db, vagaId) {
  return db.prepare("SELECT COUNT(*) AS n FROM candidaturas WHERE vaga_id = ? AND status = 'selecionado'").get(vagaId).n;
}

export function participantesDaEntrevista(db, entrevistaId) {
  return db.prepare('SELECT usuario_id FROM entrevista_participantes WHERE entrevista_id = ?').all(entrevistaId).map((r) => r.usuario_id);
}

/** Cancela entrevistas em aberto das candidaturas indicadas e avisa os entrevistadores (§13: "participantes"). */
export function cancelarEntrevistasAbertas(db, user, vaga, candIds, motivo) {
  if (!candIds.length) return;
  const agora = clock.iso();
  const marcas = candIds.map(() => '?').join(',');
  const ab = ENTREVISTA_ABERTAS.map((s) => `'${s}'`).join(',');
  const entrevistas = db.prepare(`SELECT * FROM entrevistas WHERE candidatura_id IN (${marcas}) AND status IN (${ab})`).all(...candIds);
  for (const e of entrevistas) {
    db.prepare("UPDATE entrevistas SET status='cancelada', motivo=?, atualizada_em=? WHERE id=?").run(motivo, agora, e.id);
    audit(db, user, 'entrevista.cancelada_por_encerramento', 'entrevista', e.id, { motivo });
    for (const uid of participantesDaEntrevista(db, e.id)) {
      notificar(db, {
        evento: 'entrevista_cancelada', usuarioId: uid, vagaId: vaga.id, candidaturaId: e.candidatura_id,
        assunto: `Entrevista cancelada — ${vaga.titulo}`,
        texto: `A entrevista de ${fmtDataHora(e.inicio)} foi cancelada em razão do encerramento/cancelamento da oportunidade "${vaga.titulo}". Motivo: ${motivo}`,
        caminho: `/vagas/${vaga.id}/candidatos/${e.candidatura_id}`, chave: `entrevista_cancelada:${e.id}:${uid}`,
      });
    }
  }
}

/**
 * Regra 10 (§10.3): o encerramento produz desfecho para TODAS as candidaturas ativas, com comunicação individual.
 * - destino 'nao_selecionado' (preenchimento/encerramento): candidaturas em andamento; selecionados permanecem.
 * - destino 'encerrada_cancelamento' (cancelamento): inclui também os já selecionados.
 */
export function aplicarDesfechoGeral(db, user, vaga, { destino, motivo, tipo }) {
  const alvo = destino === 'encerrada_cancelamento' ? [...CAND_ATIVAS, 'selecionado'] : CAND_ATIVAS;
  const marcas = alvo.map(() => '?').join(',');
  const cands = db.prepare(`SELECT * FROM candidaturas WHERE vaga_id = ? AND status IN (${marcas})`).all(vaga.id, ...alvo);
  cancelarEntrevistasAbertas(db, user, vaga, cands.map((c) => c.id), motivo);
  const mensagens = {
    cancelamento: `A oportunidade "${vaga.titulo}" foi cancelada. Motivo: ${motivo}`,
    encerramento: `A oportunidade "${vaga.titulo}" foi encerrada sem preenchimento (ou com as demais vagas sem preenchimento). Motivo: ${motivo}. Sua candidatura consta como "Não selecionado".`,
    preenchimento: `A oportunidade "${vaga.titulo}" foi preenchida. Sua candidatura consta como "Não selecionado".`,
  };
  for (const c of cands) {
    setStatusCandidatura(db, c.id, destino, mensagens[tipo], tipo);
    notificar(db, {
      evento: tipo === 'cancelamento' ? 'vaga_cancelada' : 'resultado', usuarioId: c.usuario_id, vagaId: vaga.id, candidaturaId: c.id,
      assunto: tipo === 'cancelamento' ? `Oportunidade cancelada — ${c.protocolo}` : `Resultado — ${c.protocolo}`,
      texto: mensagens[tipo], caminho: `/candidaturas/${c.id}`, chave: `${tipo}:${c.id}:${destino}`,
    });
  }
  return cands.length;
}

export function avisarResponsaveis(db, vaga, { evento, assunto, texto, caminho, chavePrefixo, candidaturaId = null }) {
  for (const uid of responsaveisDaVaga(db, vaga)) {
    notificar(db, { evento, usuarioId: uid, vagaId: vaga.id, candidaturaId, assunto, texto, caminho, chave: `${chavePrefixo}:${uid}` });
  }
}
