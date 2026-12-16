import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, criarVagaPublicada, inscrever, U } from './helpers.js';
import { clock } from '../src/clock.js';
import { notificar, processarFila } from '../src/notify.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

test('proteção contra duplicação: mesma chave não gera segunda mensagem', () => {
  const a = notificar(t.db, { evento: 'x', usuarioId: U.maria, assunto: 'a', texto: 't', chave: 'dup:1' });
  const b = notificar(t.db, { evento: 'x', usuarioId: U.maria, assunto: 'a', texto: 't', chave: 'dup:1' });
  assert.equal(a, true); assert.equal(b, false);
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE chave='dup:1'").get().n, 1);
});

test('e-mail contém conteúdo mínimo e link (detalhes após autenticação); mensagens são individuais', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  await inscrever(maria, id);
  const n = t.db.prepare("SELECT * FROM notificacoes WHERE evento='inscricao' AND vaga_id=?").get(id);
  assert.equal(n.email, 'maria@exemplo.trt11.invalid');
  assert.match(n.corpo, /Protocolo: CL-/);
  assert.match(n.link, /#\/candidaturas\/\d+$/);
  assert.ok(!n.corpo.includes('ana@exemplo'), 'não expõe outros destinatários');
});

test('§15.1 / RF14: falha de e-mail após a confirmação — inscrição segue válida, falha identificável, retentativas limitadas e reenvio manual', async () => {
  const rafael = await t.como('rafael');
  assert.equal((await rafael.put('/api/admin/configuracoes', { email_simular_falha: '1', email_max_tentativas: '2', email_intervalo_retentativa_s: '1' })).s, 200);
  const ana = await t.como('ana'); const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const c = await inscrever(joao, id);
  assert.equal(t.db.prepare('SELECT status FROM candidaturas WHERE id=?').get(c.id).status, 'inscricao_recebida');

  const base = clock.now().getTime();
  clock.set(new Date(base + 60_000).toISOString());
  const r1 = await processarFila(t.db);
  assert.ok(r1.falhas >= 1);
  let n = t.db.prepare("SELECT * FROM notificacoes WHERE evento='inscricao' AND candidatura_id=?").get(c.id);
  assert.equal(n.status, 'falha'); assert.equal(n.tentativas, 1); assert.match(n.ultimo_erro, /Falha simulada/);
  clock.set(new Date(base + 3_600_000).toISOString());
  await processarFila(t.db);
  n = t.db.prepare("SELECT * FROM notificacoes WHERE id=?").get(n.id);
  assert.equal(n.status, 'esgotado', 'retentativas limitadas');
  clock.set(new Date(base + 7_200_000).toISOString());
  assert.equal((await processarFila(t.db)).falhas, 0, 'esgotadas não são reprocessadas automaticamente');

  // O histórico da aplicação permanece disponível ao candidato mesmo com falha no e-mail
  const joao2 = await t.como('joao');
  const det = (await joao2.get(`/api/candidaturas/${c.id}`)).j;
  assert.ok(det.comunicacoes.some((x) => x.evento === 'inscricao' && x.status === 'esgotado'));

  // Administração técnica enxerga e trata a falha
  const rafael2 = await t.como('rafael');
  const lista = (await rafael2.get('/api/admin/notificacoes?status=esgotado')).j;
  assert.ok(lista.resumo.esgotado >= 1);
  assert.equal((await rafael2.put('/api/admin/configuracoes', { email_simular_falha: '0' })).s, 200);
  assert.equal((await rafael2.post(`/api/admin/notificacoes/${n.id}/reenviar`)).s, 200);
  const enviado = t.db.prepare("SELECT id FROM notificacoes WHERE status='enviado' LIMIT 1").get();
  if (enviado) assert.equal((await rafael2.post(`/api/admin/notificacoes/${enviado.id}/reenviar`)).s, 409, 'só falhas são reenviáveis');
  await processarFila(t.db);
  assert.equal(t.db.prepare('SELECT status FROM notificacoes WHERE id=?').get(n.id).status, 'enviado');
  clock.reset();
});

test('indicador de e-mail separa mensagens aceitas de falhas e não afirma leitura', async () => {
  const helena = await t.como('helena');
  const g = (await helena.get('/api/indicadores')).j;
  assert.ok(g.emails.enviado >= 1);
  assert.match(g.emails.observacao, /não comprova leitura/);
});

test('destinatário inativo (desligamento): mensagem é descartada, não enviada', async () => {
  notificar(t.db, { evento: 'x', usuarioId: U.beatriz, assunto: 'a', texto: 't', chave: 'inativo:1' });
  t.db.prepare('UPDATE usuarios SET ativo = 0 WHERE id = ?').run(U.beatriz);
  clock.set(new Date(Date.now() + 10_000).toISOString());
  await processarFila(t.db);
  assert.equal(t.db.prepare("SELECT status FROM notificacoes WHERE chave='inativo:1'").get().status, 'descartado');
  clock.reset();
});
