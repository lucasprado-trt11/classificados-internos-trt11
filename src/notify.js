import { clock } from './clock.js';
import { config } from './config.js';
import { getConfig } from './db.js';

// RF14 / PRD §13 — notificações por e-mail com fila assíncrona, registro de tentativas,
// retentativas limitadas, proteção contra duplicação (chave única) e histórico na aplicação.
//
// Cada linha de `notificacoes` é, ao mesmo tempo, a fila de envio e o histórico exibido ao usuário:
// se o e-mail falhar, a comunicação continua visível na aplicação.

export function link(caminho) {
  return `${config.baseUrl}/#${caminho}`;
}

function montarCorpo(nome, texto, lnk) {
  return [
    `Prezado(a) ${nome},`,
    '',
    texto,
    '',
    lnk ? `Mais detalhes, após autenticação: ${lnk}` : '',
    '',
    'Mensagem automática — Classificados Internos do TRT11 (protótipo).',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

/**
 * Enfileira uma notificação individual (sem expor outros destinatários).
 * `chave` garante idempotência: a mesma chave nunca gera duas mensagens.
 */
export function notificar(db, { evento, usuarioId, assunto, texto, caminho, vagaId = null, candidaturaId = null, chave }) {
  const u = db.prepare('SELECT id, nome, email FROM usuarios WHERE id = ?').get(usuarioId);
  if (!u) return false;
  const lnk = caminho ? link(caminho) : null;
  const agora = clock.iso();
  const r = db.prepare(
    `INSERT OR IGNORE INTO notificacoes
     (chave, evento, usuario_id, email, vaga_id, candidatura_id, assunto, corpo, link, status, proximo_envio, criada_em)
     VALUES (?,?,?,?,?,?,?,?,?, 'pendente', ?, ?)`,
  ).run(chave, evento, u.id, u.email, vagaId, candidaturaId, assunto, montarCorpo(u.nome, texto, lnk), lnk, agora, agora);
  return r.changes > 0;
}

// Driver simulado: aceita a mensagem (equivale a "aceita pelo serviço de e-mail", não a "lida").
// Substituir por SMTP/serviço institucional na implementação definitiva.
export const driverSimulado = {
  nome: 'simulado',
  async enviar(db /* , mensagem */) {
    if (getConfig(db, 'email_simular_falha') === '1') throw new Error('Falha simulada do serviço de e-mail');
  },
};

export async function processarFila(db, driver = driverSimulado, limite = 25) {
  const agora = clock.iso();
  const max = Number(getConfig(db, 'email_max_tentativas')) || 3;
  const intervalo = Number(getConfig(db, 'email_intervalo_retentativa_s')) || 60;
  const pend = db.prepare(
    `SELECT n.*, u.ativo AS usuario_ativo FROM notificacoes n JOIN usuarios u ON u.id = n.usuario_id
     WHERE n.status IN ('pendente','falha') AND n.proximo_envio <= ? ORDER BY n.id LIMIT ?`,
  ).all(agora, limite);
  let enviados = 0;
  let falhas = 0;
  for (const n of pend) {
    if (!n.usuario_ativo) {
      db.prepare("UPDATE notificacoes SET status='descartado', ultimo_erro='Destinatário inativo' WHERE id=?").run(n.id);
      continue;
    }
    try {
      await driver.enviar(db, { para: n.email, assunto: n.assunto, corpo: n.corpo });
      db.prepare("UPDATE notificacoes SET status='enviado', tentativas=tentativas+1, enviada_em=?, ultimo_erro=NULL WHERE id=?")
        .run(clock.iso(), n.id);
      enviados++;
    } catch (e) {
      const tentativas = n.tentativas + 1;
      const esgotou = tentativas >= max;
      const proximo = new Date(clock.now().getTime() + intervalo * 1000 * tentativas).toISOString();
      db.prepare('UPDATE notificacoes SET status=?, tentativas=?, ultimo_erro=?, proximo_envio=? WHERE id=?')
        .run(esgotou ? 'esgotado' : 'falha', tentativas, String(e.message).slice(0, 300), proximo, n.id);
      falhas++;
    }
  }
  return { enviados, falhas };
}

export function iniciarWorker(db, intervaloMs = config.workerIntervalMs) {
  let rodando = false;
  const t = setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try { await processarFila(db); } catch (e) { console.error('[worker e-mail]', e); } finally { rodando = false; }
  }, intervaloMs);
  t.unref();
  return () => clearInterval(t);
}
