import { Router } from 'express';
import { clock } from '../clock.js';
import { tx } from '../db.js';
import { erro, inteiro, texto } from '../util.js';

// RF22 / PRD §3.2 — totais agregados, sem dados pessoais. Responsáveis veem apenas suas unidades;
// gestão funcional/técnica vê o conjunto; servidor comum não acessa.
export default function indicadoresRouter(ctx) {
  const { db } = ctx;
  const r = Router();

  r.get('/indicadores', (req, res) => {
    const u = req.user;
    const global = u.gestor || u.admin;
    if (!global && !u.unidadesResp.size) throw erro.proibido('Indicadores restritos a responsáveis de unidade e à gestão.');
    const escopo = global ? null : [...u.unidadesResp];
    let filtroUnidade = escopo;
    if (req.query.unidade) {
      const uid = Number(req.query.unidade);
      if (escopo && !escopo.includes(uid)) throw erro.proibido('Sem acesso aos indicadores desta unidade.');
      filtroUnidade = [uid];
    }
    const de = req.query.de ? new Date(req.query.de).toISOString() : '0000';
    const ate = req.query.ate ? new Date(req.query.ate).toISOString() : '9999';
    const condUn = filtroUnidade ? `AND v.unidade_id IN (${filtroUnidade.map(() => '?').join(',')})` : '';
    const pu = filtroUnidade || [];
    const q = (sql, ...p) => db.prepare(sql).all(...p, ...pu);

    const publicadas = q(`SELECT un.sigla, COUNT(*) AS n FROM vagas v JOIN unidades un ON un.id = v.unidade_id
      WHERE v.publicada_em IS NOT NULL AND v.publicada_em BETWEEN ? AND ? ${condUn} GROUP BY un.sigla ORDER BY un.sigla`, de, ate);
    const preenchidas = q(`SELECT COUNT(*) AS n FROM vagas v WHERE v.status = 'preenchida' AND v.publicada_em BETWEEN ? AND ? ${condUn}`, de, ate)[0].n;
    const inscricoesPorVaga = q(`SELECT v.id, v.titulo, COUNT(c.id) AS n FROM vagas v LEFT JOIN candidaturas c ON c.vaga_id = v.id AND c.status <> 'desistencia'
      WHERE v.publicada_em IS NOT NULL AND v.publicada_em BETWEEN ? AND ? ${condUn} GROUP BY v.id ORDER BY v.id DESC`, de, ate);
    const primeiro = q(`SELECT v.publicada_em AS pub, MIN(c.criada_em) AS prim FROM vagas v JOIN candidaturas c ON c.vaga_id = v.id
      WHERE v.publicada_em BETWEEN ? AND ? ${condUn} GROUP BY v.id`, de, ate);
    const horas = (a, b) => (new Date(b) - new Date(a)) / 3_600_000;
    const media = (xs) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);
    const encerr = q(`SELECT v.publicada_em AS pub, v.encerrada_em AS enc FROM vagas v WHERE v.encerrada_em IS NOT NULL AND v.publicada_em BETWEEN ? AND ? ${condUn}`, de, ate);
    // "Candidaturas sem desfecho comunicado": com desfecho registrado, mas sem notificação de resultado/cancelamento aceita pelo serviço.
    const semDesfecho = q(`SELECT COUNT(*) AS n FROM candidaturas c JOIN vagas v ON v.id = c.vaga_id
      WHERE c.status IN ('selecionado','nao_selecionado','encerrada_cancelamento') AND v.publicada_em BETWEEN ? AND ? ${condUn}
        AND NOT EXISTS (SELECT 1 FROM notificacoes n WHERE n.candidatura_id = c.id AND n.usuario_id = c.usuario_id
                        AND n.evento IN ('resultado','vaga_cancelada') AND n.status = 'enviado')`, de, ate)[0].n;
    const emails = global ? Object.fromEntries(db.prepare('SELECT status, COUNT(*) AS n FROM notificacoes GROUP BY status').all().map((x) => [x.status, x.n])) : null;
    const sat = db.prepare('SELECT COUNT(*) AS n, AVG(nota) AS media FROM satisfacao').get();

    res.json({
      escopo: global ? 'todas as unidades' : 'unidades sob sua responsabilidade',
      vagas_publicadas: { total: publicadas.reduce((s, x) => s + x.n, 0), por_unidade: publicadas },
      vagas_preenchidas: preenchidas,
      inscricoes_por_vaga: inscricoesPorVaga,
      tempo_medio_ate_primeiro_inscrito_horas: media(primeiro.map((x) => horas(x.pub, x.prim))),
      tempo_medio_ate_encerramento_horas: media(encerr.map((x) => horas(x.pub, x.enc))),
      candidaturas_sem_desfecho_comunicado: semDesfecho,
      emails: emails && {
        ...emails,
        observacao: 'Mensagens "enviado" foram aceitas pelo serviço de e-mail; isso não comprova leitura pelo destinatário.',
      },
      satisfacao: { respostas: sat.n, media: sat.media === null ? null : Math.round(sat.media * 10) / 10 },
    });
  });

  // Avaliação simples após uso (§3.2). Anônima: não grava o usuário.
  r.post('/satisfacao', (req, res) => {
    const nota = inteiro(req.body.nota, { min: 1, max: 5, obrigatorio: true, campo: 'nota' });
    const comentario = texto(req.body.comentario, { max: 500, campo: 'comentario' });
    tx(db, () => db.prepare('INSERT INTO satisfacao (nota, comentario, criada_em) VALUES (?,?,?)').run(nota, comentario, clock.iso()));
    res.status(201).json({ ok: true });
  });

  return r;
}
