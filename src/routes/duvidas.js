import { Router } from 'express';
import { tx } from '../db.js';
import { clock } from '../clock.js';
import { audit } from '../audit.js';
import { notificar } from '../notify.js';
import { erro, texto } from '../util.js';
import { carregarVaga, decorarVaga, avisarResponsaveis } from '../core.js';
import { gerencia } from '../perms.js';

// RF11 / §8.4 — pergunta privada; resposta ao solicitante; esclarecimento geral impessoal opcional.
export default function duvidasRouter(ctx) {
  const { db } = ctx;
  const r = Router();

  r.post('/vagas/:id/duvidas', (req, res) => {
    const vaga = decorarVaga(carregarVaga(db, req.params.id));
    if (vaga.status === 'rascunho') throw erro.naoEncontrado('Vaga não encontrada.');
    if (['cancelada'].includes(vaga.situacao)) throw erro.conflito('ESTADO_INVALIDO', 'A oportunidade foi cancelada.');
    const pergunta = texto(req.body.pergunta, { obrigatorio: true, max: 1500, campo: 'pergunta' });
    const id = tx(db, () => {
      const rs = db.prepare('INSERT INTO duvidas (vaga_id, usuario_id, pergunta, criada_em) VALUES (?,?,?,?)').run(vaga.id, req.user.id, pergunta, clock.iso());
      const did = Number(rs.lastInsertRowid);
      audit(db, req.user, 'duvida.criada', 'duvida', did, { vaga_id: vaga.id });
      avisarResponsaveis(db, vaga, {
        evento: 'nova_duvida', assunto: `Nova dúvida — ${vaga.titulo}`, texto: `Há uma nova dúvida sobre a oportunidade "${vaga.titulo}".`,
        caminho: `/vagas/${vaga.id}/duvidas`, chavePrefixo: `nova_duvida:${did}`,
      });
      return did;
    });
    res.status(201).json({ id });
  });

  // Gestor da vaga vê todas; demais usuários veem apenas as próprias (acesso restrito).
  r.get('/vagas/:id/duvidas', (req, res) => {
    const vaga = carregarVaga(db, req.params.id);
    const pode = gerencia(req.user, vaga);
    const rows = db.prepare(
      `SELECT d.*, u.nome AS autor FROM duvidas d JOIN usuarios u ON u.id = d.usuario_id
       WHERE d.vaga_id = ? ${pode ? '' : 'AND d.usuario_id = ?'} ORDER BY d.id DESC`,
    ).all(...(pode ? [vaga.id] : [vaga.id, req.user.id]));
    res.json({
      pode_responder: pode,
      duvidas: rows.map((d) => ({
        id: d.id, pergunta: d.pergunta, criada_em: d.criada_em, resposta: d.resposta, respondida_em: d.respondida_em,
        esclarecimento_publico: d.esclarecimento_publico, ...(pode ? { autor: d.autor } : {}),
      })),
    });
  });

  r.post('/duvidas/:id/responder', (req, res) => {
    const d = db.prepare('SELECT * FROM duvidas WHERE id = ?').get(Number(req.params.id));
    if (!d) throw erro.naoEncontrado('Dúvida não encontrada.');
    const vaga = carregarVaga(db, d.vaga_id);
    if (!gerencia(req.user, vaga)) throw erro.proibido('Somente o responsável pela unidade responde dúvidas.');
    const resposta = texto(req.body.resposta, { obrigatorio: true, max: 2000, campo: 'resposta' });
    const publico = texto(req.body.esclarecimento_publico, { max: 2000, campo: 'esclarecimento_publico' });
    tx(db, () => {
      const agora = clock.iso();
      db.prepare('UPDATE duvidas SET resposta=?, respondida_por=?, respondida_em=?, esclarecimento_publico=? WHERE id=?')
        .run(resposta, req.user.id, agora, publico, d.id);
      audit(db, req.user, d.resposta ? 'duvida.resposta_alterada' : 'duvida.respondida', 'duvida', d.id, { publicado: !!publico });
      notificar(db, {
        evento: 'resposta_duvida', usuarioId: d.usuario_id, vagaId: vaga.id, assunto: `Resposta à sua dúvida — ${vaga.titulo}`,
        texto: `Sua dúvida sobre a oportunidade "${vaga.titulo}" foi respondida.`, caminho: `/vagas/${vaga.id}/duvidas`,
        chave: `resposta_duvida:${d.id}:${agora}`,
      });
    });
    res.json({ ok: true });
  });

  return r;
}
