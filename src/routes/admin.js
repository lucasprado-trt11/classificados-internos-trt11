import { Router } from 'express';
import { tx, getConfig } from '../db.js';
import { clock } from '../clock.js';
import { CONFIG_PADRAO } from '../config.js';
import { audit } from '../audit.js';
import { notificar } from '../notify.js';
import { erro, texto, inteiro, bool01 } from '../util.js';
import { exigirGestorOuAdmin } from '../perms.js';
import { carregarVaga } from '../core.js';

// Administração (tela 12). Gestor funcional: permissões, parâmetros funcionais, moderação.
// Administrador técnico: fila de e-mails, parâmetros técnicos. Ambos consultam a auditoria.
export default function adminRouter(ctx) {
  const { db } = ctx;
  const r = Router();
  const soGestor = (u) => { if (!u.gestor) throw erro.proibido('Ação restrita à gestão funcional.'); };
  const soAdmin = (u) => { if (!u.admin) throw erro.proibido('Ação restrita à administração técnica.'); };

  r.use((req, _res, next) => { try { exigirGestorOuAdmin(req.user); next(); } catch (e) { next(e); } });

  r.get('/painel', (req, res) => {
    const u = req.user;
    res.json({
      perfis: { gestor: u.gestor, admin: u.admin },
      unidades: db.prepare('SELECT * FROM unidades ORDER BY sigla').all(),
      fc_niveis: db.prepare('SELECT * FROM fc_niveis ORDER BY codigo').all(),
      responsaveis: db.prepare(
        `SELECT ur.usuario_id, ur.unidade_id, u.nome, u.email, u.ativo, un.sigla FROM unidade_responsaveis ur
         JOIN usuarios u ON u.id = ur.usuario_id JOIN unidades un ON un.id = ur.unidade_id ORDER BY un.sigla, u.nome`,
      ).all(),
      usuarios: db.prepare('SELECT id, nome, email, matricula, ativo, unidade_id FROM usuarios ORDER BY nome').all(),
      configuracoes: Object.fromEntries(Object.keys(CONFIG_PADRAO).map((k) => [k, getConfig(db, k)])),
      vagas_sem_responsavel_ativo: db.prepare(
        `SELECT v.id, v.titulo, v.status, un.sigla FROM vagas v JOIN unidades un ON un.id = v.unidade_id
         JOIN usuarios r ON r.id = v.responsavel_id
         WHERE v.status IN ('rascunho','publicada','em_formalizacao') AND r.ativo = 0`,
      ).all(),
    });
  });

  // Vínculo responsável–unidade (§5.1).
  r.post('/responsaveis', (req, res) => {
    soGestor(req.user);
    const uid = inteiro(req.body.usuario_id, { obrigatorio: true, campo: 'usuario_id' });
    const unidade = inteiro(req.body.unidade_id, { obrigatorio: true, campo: 'unidade_id' });
    if (!db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND ativo = 1').get(uid)) throw erro.invalido('Usuário inexistente ou inativo.');
    if (!db.prepare('SELECT 1 FROM unidades WHERE id = ?').get(unidade)) throw erro.invalido('Unidade inexistente.');
    tx(db, () => {
      db.prepare('INSERT OR IGNORE INTO unidade_responsaveis (usuario_id, unidade_id) VALUES (?,?)').run(uid, unidade);
      audit(db, req.user, 'permissao.responsavel_concedida', 'unidade', unidade, { usuario_id: uid });
    });
    res.status(201).json({ ok: true });
  });

  r.delete('/responsaveis/:usuarioId/:unidadeId', (req, res) => {
    soGestor(req.user);
    tx(db, () => {
      db.prepare('DELETE FROM unidade_responsaveis WHERE usuario_id = ? AND unidade_id = ?').run(Number(req.params.usuarioId), Number(req.params.unidadeId));
      audit(db, req.user, 'permissao.responsavel_revogada', 'unidade', Number(req.params.unidadeId), { usuario_id: Number(req.params.usuarioId) });
    });
    res.json({ ok: true });
  });

  // Desligamento/reativação: encerra sessões; vagas ficam visíveis em "sem responsável ativo" para reatribuição.
  r.post('/usuarios/:id/ativo', (req, res) => {
    soGestor(req.user);
    const id = Number(req.params.id);
    const ativo = bool01(req.body.ativo, 'ativo');
    if (ativo === null) throw erro.invalido('Informe ativo = true/false.');
    if (id === req.user.id) throw erro.invalido('Você não pode alterar a própria situação.');
    tx(db, () => {
      db.prepare('UPDATE usuarios SET ativo = ? WHERE id = ?').run(ativo, id);
      if (!ativo) db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(id);
      audit(db, req.user, ativo ? 'usuario.reativado' : 'usuario.desativado', 'usuario', id);
    });
    res.json({ ok: true });
  });

  r.post('/vagas/:id/responsavel', (req, res) => {
    soGestor(req.user);
    const vaga = carregarVaga(db, req.params.id);
    const novo = inteiro(req.body.usuario_id, { obrigatorio: true, campo: 'usuario_id' });
    const ok = db.prepare(
      'SELECT 1 FROM unidade_responsaveis ur JOIN usuarios u ON u.id = ur.usuario_id WHERE ur.usuario_id = ? AND ur.unidade_id = ? AND u.ativo = 1',
    ).get(novo, vaga.unidade_id);
    if (!ok) throw erro.invalido('O novo responsável deve ser responsável ativo da unidade da vaga.');
    tx(db, () => {
      db.prepare('UPDATE vagas SET responsavel_id = ?, atualizada_em = ? WHERE id = ?').run(novo, clock.iso(), vaga.id);
      audit(db, req.user, 'vaga.responsavel_reatribuido', 'vaga', vaga.id, { antes: vaga.responsavel_id, depois: novo });
      notificar(db, {
        evento: 'vaga_atribuida', usuarioId: novo, vagaId: vaga.id, assunto: `Vaga atribuída a você — ${vaga.titulo}`,
        texto: `Você foi designado(a) responsável principal pela oportunidade "${vaga.titulo}".`, caminho: `/vagas/${vaga.id}`,
        chave: `vaga_atribuida:${vaga.id}:${clock.iso()}`,
      });
    });
    res.json({ ok: true });
  });

  // Tabelas validadas institucionalmente (unidades e níveis de FC) — sem valores remuneratórios no MVP.
  r.post('/unidades', (req, res) => {
    soGestor(req.user);
    const sigla = texto(req.body.sigla, { obrigatorio: true, max: 20, campo: 'sigla' });
    const nome = texto(req.body.nome, { obrigatorio: true, max: 200, campo: 'nome' });
    const id = tx(db, () => {
      const id2 = Number(db.prepare('INSERT INTO unidades (sigla, nome) VALUES (?,?)').run(sigla, nome).lastInsertRowid);
      audit(db, req.user, 'unidade.criada', 'unidade', id2, { sigla, nome });
      return id2;
    });
    res.status(201).json({ id });
  });

  r.post('/fc-niveis', (req, res) => {
    soGestor(req.user);
    const codigo = texto(req.body.codigo, { obrigatorio: true, max: 20, campo: 'codigo' });
    const descricao = texto(req.body.descricao, { max: 200, campo: 'descricao' });
    const id = tx(db, () => {
      const id2 = Number(db.prepare('INSERT INTO fc_niveis (codigo, descricao) VALUES (?,?)').run(codigo, descricao).lastInsertRowid);
      audit(db, req.user, 'fc_nivel.criado', 'fc_nivel', id2, { codigo });
      return id2;
    });
    res.status(201).json({ id });
  });

  r.put('/configuracoes', (req, res) => {
    const alteradas = [];
    const tecnicas = ['email_simular_falha', 'email_max_tentativas', 'email_intervalo_retentativa_s', 'sessao_ociosa_min'];
    tx(db, () => {
      for (const [k, v] of Object.entries(req.body)) {
        if (!(k in CONFIG_PADRAO)) throw erro.invalido(`Parâmetro desconhecido: ${k}`);
        if (tecnicas.includes(k)) soAdmin(req.user); else soGestor(req.user);
        const val = String(v);
        if (k === 'email_simular_falha' && !['0', '1'].includes(val)) throw erro.invalido('Valor inválido para email_simular_falha.');
        if (['email_max_tentativas', 'email_intervalo_retentativa_s', 'sessao_ociosa_min'].includes(k) && !(Number(val) >= 1)) throw erro.invalido(`Valor inválido para ${k}.`);
        const antes = getConfig(db, k);
        db.prepare('INSERT INTO configuracoes (chave, valor) VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(k, val);
        alteradas.push(k);
        audit(db, req.user, 'configuracao.alterada', 'configuracao', null, { chave: k, antes, depois: val });
      }
    });
    res.json({ alteradas });
  });

  // RF14 — falhas de e-mail identificáveis e tratáveis (critério de conclusão 11).
  r.get('/notificacoes', (req, res) => {
    soAdmin(req.user);
    const { status } = req.query;
    const rows = db.prepare(
      `SELECT n.id, n.evento, n.email, n.assunto, n.status, n.tentativas, n.ultimo_erro, n.proximo_envio, n.criada_em, n.enviada_em
       FROM notificacoes n ${status ? 'WHERE n.status = ?' : ''} ORDER BY n.id DESC LIMIT 200`,
    ).all(...(status ? [status] : []));
    const resumo = Object.fromEntries(db.prepare('SELECT status, COUNT(*) AS n FROM notificacoes GROUP BY status').all().map((x) => [x.status, x.n]));
    res.json({ resumo, notificacoes: rows });
  });

  r.post('/notificacoes/:id/reenviar', (req, res) => {
    soAdmin(req.user);
    const n = db.prepare('SELECT * FROM notificacoes WHERE id = ?').get(Number(req.params.id));
    if (!n) throw erro.naoEncontrado();
    if (!['falha', 'esgotado'].includes(n.status)) throw erro.conflito('ESTADO_INVALIDO', 'Somente notificações com falha podem ser reenviadas.');
    tx(db, () => {
      db.prepare("UPDATE notificacoes SET status='pendente', tentativas=0, proximo_envio=? WHERE id=?").run(clock.iso(), n.id);
      audit(db, req.user, 'notificacao.reenvio', 'notificacao', n.id);
    });
    res.json({ ok: true });
  });

  r.get('/auditoria', (req, res) => {
    const { entidade, acao, limite } = req.query;
    const cond = []; const params = [];
    if (entidade) { cond.push('entidade = ?'); params.push(entidade); }
    if (acao) { cond.push('acao LIKE ?'); params.push(`${acao}%`); }
    const lim = Math.min(Number(limite) || 100, 500);
    const rows = db.prepare(`SELECT * FROM auditoria ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ?`).all(...params, lim);
    res.json({ eventos: rows.map((e) => ({ ...e, detalhes: e.detalhes ? JSON.parse(e.detalhes) : null })) });
  });

  return r;
}
