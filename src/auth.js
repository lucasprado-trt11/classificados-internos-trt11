import { randomBytes } from 'node:crypto';
import { clock } from './clock.js';
import { getConfig } from './db.js';
import { erro } from './util.js';

const COOKIE = 'cl_sid';

function lerCookie(req, nome) {
  const h = req.headers.cookie;
  if (!h) return null;
  for (const parte of h.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function perfilDoUsuario(db, u) {
  const unidadesResp = db.prepare('SELECT unidade_id FROM unidade_responsaveis WHERE usuario_id = ?').all(u.id).map((r) => r.unidade_id);
  const avaliador = db.prepare('SELECT COUNT(*) AS n FROM vaga_avaliadores WHERE usuario_id = ?').get(u.id).n > 0;
  return {
    id: u.id, nome: u.nome, matricula: u.matricula, email: u.email, cargo: u.cargo, unidade_id: u.unidade_id,
    unidadesResp: new Set(unidadesResp),
    gestor: !!u.is_gestor, admin: !!u.is_admin, avaliador,
  };
}

export function criarSessao(db, usuarioId) {
  const token = randomBytes(32).toString('base64url');
  const agora = clock.iso();
  db.prepare('INSERT INTO sessoes (token, usuario_id, criada_em, ultimo_acesso) VALUES (?,?,?,?)').run(token, usuarioId, agora, agora);
  return token;
}

export function cookieSessao(token, { limpar = false } = {}) {
  const base = `${COOKIE}=${limpar ? '' : encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict`;
  return limpar ? `${base}; Max-Age=0` : base;
}

// RF01 / PRD §15 "Sessão": expiração por inatividade configurável.
export function authMiddleware(db) {
  return (req, _res, next) => {
    const token = lerCookie(req, COOKIE);
    if (token) {
      const s = db.prepare('SELECT * FROM sessoes WHERE token = ?').get(token);
      if (s) {
        const ociosoMs = (Number(getConfig(db, 'sessao_ociosa_min')) || 30) * 60_000;
        const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(s.usuario_id);
        if (clock.now().getTime() - new Date(s.ultimo_acesso).getTime() > ociosoMs || !u?.ativo) {
          db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
        } else {
          db.prepare('UPDATE sessoes SET ultimo_acesso = ? WHERE token = ?').run(clock.iso(), token);
          req.user = perfilDoUsuario(db, u);
          req.sessionToken = token;
        }
      }
    }
    next();
  };
}

export function exigirLogin(req, _res, next) {
  if (!req.user) return next(erro.naoAutenticado());
  next();
}

// Proteção CSRF simples: cookie SameSite=Strict + cabeçalho customizado em métodos que alteram estado.
export function protecaoCsrf(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.headers['x-requested-with'] !== 'classificados') return next(erro.proibido('Requisição rejeitada (cabeçalho de segurança ausente).'));
  next();
}
