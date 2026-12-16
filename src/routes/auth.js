import { Router } from 'express';
import { config } from '../config.js';
import { audit } from '../audit.js';
import { cookieSessao, criarSessao, exigirLogin } from '../auth.js';
import { erro } from '../util.js';
import { CANDIDATURA_STATUS, ENTREVISTA_STATUS, VAGA_SITUACOES } from '../status.js';

const PAPEIS = (u, perfil) => ({
  id: perfil.id, nome: perfil.nome, matricula: perfil.matricula, email: perfil.email, cargo: perfil.cargo, unidade_id: perfil.unidade_id,
  unidades_responsavel: [...perfil.unidadesResp], avaliador: perfil.avaliador, gestor: perfil.gestor, admin: perfil.admin,
});

export default function authRouter(ctx) {
  const { db } = ctx;
  const r = Router();

  // Provedor "demo": lista personas fictícias. Em produção, este arquivo é substituído pela integração
  // com a autenticação institucional (RF01) — o restante da aplicação depende apenas de `req.user`.
  r.get('/auth/personas', (_req, res) => {
    if (config.authMode !== 'demo') throw erro.naoEncontrado();
    const rows = db.prepare(
      `SELECT u.id, u.nome, u.cargo, un.sigla AS unidade, u.is_gestor, u.is_admin, u.ativo,
              (SELECT GROUP_CONCAT(x.sigla, ', ') FROM unidade_responsaveis ur JOIN unidades x ON x.id = ur.unidade_id WHERE ur.usuario_id = u.id) AS responsavel_de,
              (SELECT COUNT(*) FROM vaga_avaliadores va WHERE va.usuario_id = u.id) AS avalia
       FROM usuarios u LEFT JOIN unidades un ON un.id = u.unidade_id WHERE u.ativo = 1 ORDER BY u.id`,
    ).all();
    res.json({
      personas: rows.map((p) => {
        const papeis = ['Servidor'];
        if (p.responsavel_de) papeis.push(`Responsável (${p.responsavel_de})`);
        if (p.avalia) papeis.push('Avaliador');
        if (p.is_gestor) papeis.push('Gestor funcional');
        if (p.is_admin) papeis.push('Administrador técnico');
        return { id: p.id, nome: p.nome, cargo: p.cargo, unidade: p.unidade, papeis };
      }),
    });
  });

  r.post('/auth/login', (req, res) => {
    if (config.authMode !== 'demo') throw erro.naoEncontrado();
    const u = db.prepare('SELECT * FROM usuarios WHERE id = ? AND ativo = 1').get(Number(req.body.usuario_id));
    if (!u) throw erro.invalido('Usuário inválido ou inativo.');
    const token = criarSessao(db, u.id);
    audit(db, { id: u.id, nome: u.nome }, 'sessao.login', 'usuario', u.id);
    res.setHeader('Set-Cookie', cookieSessao(token));
    res.json({ ok: true });
  });

  r.post('/auth/logout', (req, res) => {
    if (req.sessionToken) db.prepare('DELETE FROM sessoes WHERE token = ?').run(req.sessionToken);
    res.setHeader('Set-Cookie', cookieSessao('', { limpar: true }));
    res.json({ ok: true });
  });

  r.get('/me', exigirLogin, (req, res) => res.json({ usuario: PAPEIS(null, req.user) }));

  r.get('/ref', exigirLogin, (_req, res) => {
    res.json({
      unidades: db.prepare('SELECT id, sigla, nome FROM unidades WHERE ativa = 1 ORDER BY sigla').all(),
      fc_niveis: db.prepare('SELECT id, codigo, descricao FROM fc_niveis WHERE ativo = 1 ORDER BY codigo').all(),
      responsaveis_por_unidade: db.prepare(
        `SELECT ur.unidade_id, u.id, u.nome FROM unidade_responsaveis ur JOIN usuarios u ON u.id = ur.usuario_id
         WHERE u.ativo = 1 ORDER BY u.nome`,
      ).all().reduce((acc, x) => { (acc[x.unidade_id] ||= []).push({ id: x.id, nome: x.nome }); return acc; }, {}),
      rotulos: { vaga: VAGA_SITUACOES, candidatura: CANDIDATURA_STATUS, entrevista: ENTREVISTA_STATUS },
      fuso: config.fusoPadrao,
    });
  });

  // Para seleção de substituto/avaliadores/entrevistadores: somente quem administra alguma unidade.
  r.get('/usuarios', exigirLogin, (req, res) => {
    if (!req.user.unidadesResp.size && !req.user.gestor && !req.user.admin) throw erro.proibido();
    const q = String(req.query.q || '').trim().toLowerCase();
    const rows = db.prepare('SELECT u.id, u.nome, u.cargo, un.sigla AS unidade FROM usuarios u LEFT JOIN unidades un ON un.id = u.unidade_id WHERE u.ativo = 1 ORDER BY u.nome').all();
    res.json({ usuarios: rows.filter((x) => !q || `${x.nome} ${x.unidade}`.toLowerCase().includes(q)).slice(0, 50) });
  });

  return r;
}
