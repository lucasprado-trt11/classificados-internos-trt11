import { Router } from 'express';
import { tx } from '../db.js';
import { clock } from '../clock.js';
import { config } from '../config.js';
import { audit } from '../audit.js';
import { notificar } from '../notify.js';
import { erro, texto, inteiro, dataIso, fmtDataHora } from '../util.js';
import {
  carregarVaga, decorarVaga, setStatusCandidatura, avisarResponsaveis, participantesDaEntrevista,
} from '../core.js';
import { gerencia, podeVerCandidaturas } from '../perms.js';
import { CAND_ATIVAS, ENTREVISTA_ABERTAS, ENTREVISTA_STATUS } from '../status.js';

const ATIVAS_PARA_CONFLITO = ['proposta', 'confirmada'];

function carregarEntrevista(db, id) {
  const e = db.prepare('SELECT * FROM entrevistas WHERE id = ?').get(Number(id));
  if (!e) throw erro.naoEncontrado('Entrevista não encontrada.');
  const c = db.prepare('SELECT * FROM candidaturas WHERE id = ?').get(e.candidatura_id);
  const vaga = carregarVaga(db, c.vaga_id);
  return { e, c, vaga };
}

function conflitos(db, { inicio, fim, candidaturaId, entrevistadores, ignorarEntrevistaId }) {
  const marcas = entrevistadores.map(() => '?').join(',');
  const rows = db.prepare(
    `SELECT DISTINCT e.id, e.inicio, e.fim, e.candidatura_id, ep.usuario_id AS entrevistador_id
     FROM entrevistas e LEFT JOIN entrevista_participantes ep ON ep.entrevista_id = e.id
     WHERE e.status IN (${ATIVAS_PARA_CONFLITO.map((s) => `'${s}'`).join(',')}) AND e.inicio < ? AND e.fim > ?
       AND (e.candidatura_id = ? ${entrevistadores.length ? `OR ep.usuario_id IN (${marcas})` : ''})
       ${ignorarEntrevistaId ? 'AND e.id <> ?' : ''}`,
  ).all(fim, inicio, candidaturaId, ...entrevistadores, ...(ignorarEntrevistaId ? [ignorarEntrevistaId] : []));
  // Não expõe dados de outras candidaturas: apenas horário e o motivo do conflito.
  return rows.map((x) => ({
    entrevista_id: x.id, inicio: x.inicio, fim: x.fim,
    motivo: x.candidatura_id === candidaturaId ? 'candidato' : 'entrevistador',
    entrevistador: x.entrevistador_id && entrevistadores.includes(x.entrevistador_id)
      ? db.prepare('SELECT nome FROM usuarios WHERE id = ?').get(x.entrevistador_id)?.nome : null,
  }));
}

export default function entrevistasRouter(ctx) {
  const { db } = ctx;
  const r = Router();

  // RF12 — propõe data, horário, duração, formato e local/link. Alerta (não bloqueia) sobreposição.
  r.post('/candidaturas/:id/entrevistas', (req, res) => {
    const c = db.prepare('SELECT * FROM candidaturas WHERE id = ?').get(Number(req.params.id));
    if (!c) throw erro.naoEncontrado('Candidatura não encontrada.');
    const vaga = decorarVaga(carregarVaga(db, c.vaga_id));
    if (!gerencia(req.user, vaga)) throw erro.proibido('Somente o responsável pela unidade agenda entrevistas.');
    if (!vaga.entrevista_prevista) throw erro.conflito('ENTREVISTA_NAO_PREVISTA', 'A entrevista não está prevista nas etapas desta vaga.');
    if (!CAND_ATIVAS.includes(c.status) || ['preenchida', 'encerrada', 'cancelada'].includes(vaga.situacao)) {
      throw erro.conflito('ESTADO_INVALIDO', 'Não é possível agendar entrevista para esta candidatura na situação atual.');
    }
    const inicio = dataIso(req.body.inicio, 'inicio');
    if (!inicio) throw erro.invalido('Informe data e horário.', { inicio: 'Obrigatório.' });
    if (inicio <= clock.iso()) throw erro.invalido('A entrevista deve ser agendada para o futuro.', { inicio: 'Data/horário já passou.' });
    const duracao = inteiro(req.body.duracao_min, { min: 10, max: 480, obrigatorio: true, campo: 'duração (min)' });
    const fim = new Date(new Date(inicio).getTime() + duracao * 60_000).toISOString();
    const modalidade = texto(req.body.modalidade, { obrigatorio: true, max: 20, campo: 'modalidade' });
    if (!['presencial', 'remota'].includes(modalidade)) throw erro.invalido('Modalidade inválida.', { modalidade: 'Use presencial ou remota.' });
    const local = texto(req.body.local_ou_link, { obrigatorio: true, max: 300, campo: 'local_ou_link' });
    const orient = texto(req.body.orientacoes, { max: 1500, campo: 'orientacoes' });
    const entrevistadores = [...new Set((req.body.entrevistadores?.length ? req.body.entrevistadores : [req.user.id]).map(Number))];
    for (const uid of entrevistadores) {
      const ok = db.prepare(
        `SELECT 1 FROM usuarios u WHERE u.id = ? AND u.ativo = 1 AND (
           EXISTS (SELECT 1 FROM unidade_responsaveis ur WHERE ur.usuario_id = u.id AND ur.unidade_id = ?)
           OR EXISTS (SELECT 1 FROM vaga_avaliadores va WHERE va.usuario_id = u.id AND va.vaga_id = ?))`,
      ).get(uid, vaga.unidade_id, vaga.id);
      if (!ok) throw erro.invalido('Entrevistador deve ser responsável ou avaliador da vaga.', { entrevistadores: 'Usuário não vinculado à vaga.' });
    }
    const id = tx(db, () => {
      const anterior = db.prepare(`SELECT id FROM entrevistas WHERE candidatura_id = ? AND status IN (${ENTREVISTA_ABERTAS.map((s) => `'${s}'`).join(',')})`).get(c.id);
      const cf = conflitos(db, { inicio, fim, candidaturaId: c.id, entrevistadores, ignorarEntrevistaId: anterior?.id });
      if (cf.length && req.body.confirmar_sobreposicao !== true) {
        throw erro.conflito('SOBREPOSICAO', 'Há sobreposição com entrevistas já registradas na aplicação. Confirme para agendar mesmo assim.', { conflitos: cf });
      }
      const agora = clock.iso();
      if (anterior) {
        db.prepare("UPDATE entrevistas SET status='substituida', atualizada_em=? WHERE id=?").run(agora, anterior.id);
        audit(db, req.user, 'entrevista.reagendada', 'entrevista', anterior.id, { substituida_por: 'nova' });
      }
      const rs = db.prepare(
        `INSERT INTO entrevistas (candidatura_id, inicio, fim, duracao_min, fuso, modalidade, local_ou_link, orientacoes, criada_por, criada_em, atualizada_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      ).run(c.id, inicio, fim, duracao, config.fusoPadrao, modalidade, local, orient, req.user.id, agora, agora);
      const eid = Number(rs.lastInsertRowid);
      const ins = db.prepare('INSERT INTO entrevista_participantes (entrevista_id, usuario_id) VALUES (?,?)');
      for (const uid of entrevistadores) ins.run(eid, uid);
      setStatusCandidatura(db, c.id, 'entrevista_proposta',
        `${anterior ? 'Novo horário de entrevista proposto' : 'Entrevista proposta'}: ${fmtDataHora(inicio)}.`, 'entrevista');
      audit(db, req.user, 'entrevista.proposta', 'entrevista', eid, { inicio, duracao, modalidade, sobreposicao_confirmada: cf.length > 0 });
      notificar(db, {
        evento: 'entrevista_proposta', usuarioId: c.usuario_id, vagaId: vaga.id, candidaturaId: c.id,
        assunto: `${anterior ? 'Novo horário de entrevista' : 'Entrevista proposta'} — ${c.protocolo}`,
        texto: `Entrevista (${modalidade}) proposta para ${fmtDataHora(inicio)}, duração de ${duracao} min. Acesse o sistema para confirmar ou solicitar reagendamento.`,
        caminho: `/candidaturas/${c.id}`, chave: `entrevista_proposta:${eid}:${c.usuario_id}`,
      });
      for (const uid of entrevistadores.filter((x) => x !== req.user.id)) {
        notificar(db, {
          evento: 'entrevista_agendada', usuarioId: uid, vagaId: vaga.id, candidaturaId: c.id,
          assunto: `Entrevista agendada — ${vaga.titulo}`, texto: `Você foi indicado(a) como entrevistador(a) em ${fmtDataHora(inicio)}.`,
          caminho: `/vagas/${vaga.id}/candidatos/${c.id}`, chave: `entrevista_agendada:${eid}:${uid}`,
        });
      }
      return eid;
    });
    res.status(201).json({ id });
  });

  // Agenda (tela 10): entrevistas das vagas que o usuário administra/avalia ou nas quais é entrevistador.
  r.get('/entrevistas', (req, res) => {
    const { todas } = req.query;
    const rows = db.prepare(
      `SELECT e.*, c.nome AS candidato, c.protocolo, c.vaga_id, c.id AS cand_id, v.titulo AS vaga_titulo, v.unidade_id
       FROM entrevistas e JOIN candidaturas c ON c.id = e.candidatura_id JOIN vagas v ON v.id = c.vaga_id
       ${todas === '1' ? '' : `WHERE e.status IN (${ENTREVISTA_ABERTAS.map((s) => `'${s}'`).join(',')})`}
       ORDER BY e.inicio`,
    ).all();
    const visiveis = rows.filter((e) => req.user.unidadesResp.has(e.unidade_id)
      || db.prepare('SELECT 1 FROM vaga_avaliadores WHERE vaga_id = ? AND usuario_id = ?').get(e.vaga_id, req.user.id)
      || participantesDaEntrevista(db, e.id).includes(req.user.id));
    res.json({
      entrevistas: visiveis.map((e) => ({
        ...e, status_rotulo: ENTREVISTA_STATUS[e.status],
        entrevistadores: participantesDaEntrevista(db, e.id).map((id) => db.prepare('SELECT nome FROM usuarios WHERE id = ?').get(id)?.nome),
        pode_gerenciar: req.user.unidadesResp.has(e.unidade_id),
      })),
    });
  });

  // RF13 — candidato confirma ou solicita reagendamento.
  r.post('/entrevistas/:id/confirmar', (req, res) => {
    const { e, c, vaga } = carregarEntrevista(db, req.params.id);
    if (c.usuario_id !== req.user.id) throw erro.proibido();
    if (e.status !== 'proposta') throw erro.conflito('ESTADO_INVALIDO', 'Esta proposta de entrevista não está pendente de confirmação.');
    tx(db, () => {
      db.prepare("UPDATE entrevistas SET status='confirmada', atualizada_em=? WHERE id=?").run(clock.iso(), e.id);
      setStatusCandidatura(db, c.id, 'entrevista_confirmada', `Entrevista confirmada para ${fmtDataHora(e.inicio)}.`, 'entrevista');
      audit(db, req.user, 'entrevista.confirmada', 'entrevista', e.id);
      avisarResponsaveis(db, vaga, {
        evento: 'entrevista_confirmada', assunto: `Entrevista confirmada — ${vaga.titulo}`,
        texto: `O candidato ${c.protocolo} confirmou a entrevista de ${fmtDataHora(e.inicio)}. Situação atual: confirmada.`,
        caminho: `/vagas/${vaga.id}/candidatos/${c.id}`, chavePrefixo: `entrevista_confirmada:${e.id}`, candidaturaId: c.id,
      });
    });
    res.json({ ok: true });
  });

  r.post('/entrevistas/:id/reagendar', (req, res) => {
    const { e, c, vaga } = carregarEntrevista(db, req.params.id);
    if (c.usuario_id !== req.user.id) throw erro.proibido();
    if (!['proposta', 'confirmada'].includes(e.status)) throw erro.conflito('ESTADO_INVALIDO', 'Não é possível solicitar reagendamento nesta situação.');
    const motivo = texto(req.body.motivo, { obrigatorio: true, max: 500, campo: 'motivo' });
    tx(db, () => {
      db.prepare("UPDATE entrevistas SET status='reagendamento_solicitado', motivo=?, atualizada_em=? WHERE id=?").run(motivo, clock.iso(), e.id);
      setStatusCandidatura(db, c.id, 'entrevista_proposta', `Reagendamento solicitado pelo candidato para a entrevista de ${fmtDataHora(e.inicio)}.`, 'entrevista');
      audit(db, req.user, 'entrevista.reagendamento_solicitado', 'entrevista', e.id, { motivo });
      avisarResponsaveis(db, vaga, {
        evento: 'entrevista_reagendamento', assunto: `Reagendamento solicitado — ${vaga.titulo}`,
        texto: `O candidato ${c.protocolo} solicitou reagendamento da entrevista de ${fmtDataHora(e.inicio)}. Situação atual: reagendamento solicitado.`,
        caminho: `/vagas/${vaga.id}/candidatos/${c.id}`, chavePrefixo: `entrevista_reag:${e.id}`, candidaturaId: c.id,
      });
    });
    res.json({ ok: true });
  });

  r.post('/entrevistas/:id/cancelar', (req, res) => {
    const { e, c, vaga } = carregarEntrevista(db, req.params.id);
    if (!gerencia(req.user, vaga)) throw erro.proibido();
    if (!ENTREVISTA_ABERTAS.includes(e.status)) throw erro.conflito('ESTADO_INVALIDO', 'A entrevista não está em aberto.');
    const motivo = texto(req.body.motivo, { obrigatorio: true, max: 500, campo: 'motivo' });
    tx(db, () => {
      db.prepare("UPDATE entrevistas SET status='cancelada', motivo=?, atualizada_em=? WHERE id=?").run(motivo, clock.iso(), e.id);
      if (CAND_ATIVAS.includes(c.status)) setStatusCandidatura(db, c.id, 'em_analise', `Entrevista de ${fmtDataHora(e.inicio)} cancelada.`, 'entrevista');
      audit(db, req.user, 'entrevista.cancelada', 'entrevista', e.id, { motivo });
      const destinatarios = new Set([c.usuario_id, ...participantesDaEntrevista(db, e.id)]);
      destinatarios.delete(req.user.id);
      for (const uid of destinatarios) {
        notificar(db, {
          evento: 'entrevista_cancelada', usuarioId: uid, vagaId: vaga.id, candidaturaId: c.id,
          assunto: `Entrevista cancelada — ${vaga.titulo}`, texto: `A entrevista de ${fmtDataHora(e.inicio)} foi cancelada. Motivo: ${motivo}`,
          caminho: uid === c.usuario_id ? `/candidaturas/${c.id}` : `/vagas/${vaga.id}/candidatos/${c.id}`, chave: `entrevista_cancelada:${e.id}:${uid}`,
        });
      }
    });
    res.json({ ok: true });
  });

  r.post('/entrevistas/:id/realizada', (req, res) => {
    const { e, c, vaga } = carregarEntrevista(db, req.params.id);
    if (!gerencia(req.user, vaga) && !participantesDaEntrevista(db, e.id).includes(req.user.id)) throw erro.proibido();
    if (e.status !== 'confirmada') throw erro.conflito('ESTADO_INVALIDO', 'Somente entrevistas confirmadas podem ser marcadas como realizadas.');
    if (e.inicio > clock.iso()) throw erro.conflito('AINDA_NAO_OCORREU', 'A entrevista ainda não ocorreu.');
    tx(db, () => {
      db.prepare("UPDATE entrevistas SET status='realizada', atualizada_em=? WHERE id=?").run(clock.iso(), e.id);
      setStatusCandidatura(db, c.id, 'entrevista_realizada', 'Entrevista realizada.', 'entrevista');
      audit(db, req.user, 'entrevista.realizada', 'entrevista', e.id);
    });
    res.json({ ok: true });
  });

  return r;
}
