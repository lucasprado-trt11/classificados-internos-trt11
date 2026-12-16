import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { openDb } from './db.js';
import { config } from './config.js';
import { authMiddleware, exigirLogin, protecaoCsrf } from './auth.js';
import { HttpError } from './util.js';
import { iniciarWorker } from './notify.js';
import authRouter from './routes/auth.js';
import vagasRouter from './routes/vagas.js';
import candidaturasRouter from './routes/candidaturas.js';
import entrevistasRouter from './routes/entrevistas.js';
import duvidasRouter from './routes/duvidas.js';
import adminRouter from './routes/admin.js';
import indicadoresRouter from './routes/indicadores.js';

const raiz = dirname(fileURLToPath(import.meta.url));

export function createApp({ dbPath = ':memory:', worker = false } = {}) {
  const db = openDb(dbPath);
  const ctx = { db };
  const app = express();
  app.disable('x-powered-by');

  // Cabeçalhos de segurança (PRD §15 — comunicação protegida; em produção, terminar TLS no proxy reverso).
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.static(join(raiz, '..', 'public'), { setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));

  app.use('/api', express.json({ limit: '100kb' }), authMiddleware(db), protecaoCsrf);
  app.get('/api/saude', (_req, res) => res.json({ ok: true, modo_autenticacao: config.authMode }));
  app.use('/api', authRouter(ctx)); // login/logout públicos; /me, /ref e /usuarios exigem sessão
  app.use('/api', exigirLogin); // RF01 — nada abaixo é acessível sem autenticação
  app.use('/api/vagas', vagasRouter(ctx));
  app.use('/api', candidaturasRouter(ctx));
  app.use('/api', entrevistasRouter(ctx));
  app.use('/api', duvidasRouter(ctx));
  app.use('/api', indicadoresRouter(ctx));
  app.use('/api/admin', adminRouter(ctx));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'NAO_ENCONTRADO', 'Recurso inexistente.')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ erro: { codigo: err.codigo, mensagem: err.message, ...err.extra } });
    }
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ erro: { codigo: 'JSON_INVALIDO', mensagem: 'Corpo da requisição inválido.' } });
    if (err?.code === 'ERR_SQLITE_ERROR' && /UNIQUE constraint failed: candidaturas/.test(err.message)) {
      return res.status(409).json({ erro: { codigo: 'JA_INSCRITO', mensagem: 'Você já possui inscrição nesta oportunidade.' } });
    }
    console.error(err);
    res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno. Tente novamente.' } });
  });

  const pararWorker = worker ? iniciarWorker(db) : () => {};
  return { app, db, close: () => { pararWorker(); db.close(); } };
}
