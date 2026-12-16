import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, U, V, UN } from './helpers.js';
import { clock } from '../src/clock.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

test('RF01: sem autenticação não acessa vagas, candidaturas, admin nem indicadores', async () => {
  const anon = t.cliente();
  for (const p of ['/api/vagas', `/api/vagas/${V.aberta_sgpes}`, '/api/candidaturas/minhas', '/api/candidaturas/1', '/api/admin/painel', '/api/indicadores', '/api/entrevistas']) {
    const r = await anon.get(p);
    assert.equal(r.s, 401, p);
  }
});

test('login/logout: sessão encerrada deixa de acessar', async () => {
  const c = await t.como('maria');
  assert.equal((await c.get('/api/vagas')).s, 200);
  await c.post('/api/auth/logout');
  assert.equal((await c.get('/api/vagas')).s, 401);
});

test('CSRF: método que altera estado sem cabeçalho de segurança é rejeitado', async () => {
  const c = await t.como('maria');
  const r = await c.req('POST', `/api/vagas/${V.aberta_setic}/duvidas`, { pergunta: 'x' }, { semCsrf: true });
  assert.equal(r.s, 403);
});

test('sessão expira por inatividade (parâmetro sessao_ociosa_min)', async () => {
  const c = await t.como('maria');
  assert.equal((await c.get('/api/me')).s, 200);
  clock.set(new Date(Date.now() + 31 * 60_000).toISOString());
  assert.equal((await c.get('/api/me')).s, 401);
  clock.reset();
});

test('§15.1: servidor não acessa candidatura alheia (nem lista de inscritos da vaga)', async () => {
  const maria = await t.como('maria');
  const joao = await t.como('joao');
  const minha = (await maria.get('/api/candidaturas/minhas')).j.candidaturas[0];
  assert.equal((await maria.get(`/api/candidaturas/${minha.id}`)).s, 200);
  assert.equal((await joao.get(`/api/candidaturas/${minha.id}`)).s, 403);
  assert.equal((await joao.get(`/api/vagas/${minha.vaga_id}/candidaturas`)).s, 403);
  assert.equal((await joao.post(`/api/candidaturas/${minha.id}/desistir`)).s, 403);
});

test('§15.1: responsável de uma unidade não administra vaga de outra unidade', async () => {
  const paulo = await t.como('paulo'); // SETIC
  assert.equal((await paulo.put(`/api/vagas/${V.aberta_sgpes}`, { titulo: 'Invadida' })).s, 403);
  assert.equal((await paulo.post(`/api/vagas/${V.aberta_sgpes}/cancelar`, { motivo: 'x' })).s, 403);
  assert.equal((await paulo.get(`/api/vagas/${V.em_selecao}/candidaturas`)).s, 403);
  assert.equal((await paulo.post('/api/vagas', { unidade_id: UN.SGPES, titulo: 'x' })).s, 403);
  assert.equal((await paulo.get(`/api/vagas/${V.rascunho}`)).s, 404, 'rascunho de outra unidade não é visível');
});

test('servidor comum não cria vaga, não vê indicadores nem administração', async () => {
  const maria = await t.como('maria');
  assert.equal((await maria.post('/api/vagas', { unidade_id: UN.VT01, titulo: 'x' })).s, 403);
  assert.equal((await maria.get('/api/indicadores')).s, 403);
  assert.equal((await maria.get('/api/admin/painel')).s, 403);
  assert.equal((await maria.get('/api/usuarios')).s, 403);
});

test('avaliador vê candidatos e avalia, mas não decide resultado nem administra a vaga', async () => {
  const paula = await t.como('paula');
  const lista = await paula.get(`/api/vagas/${V.em_selecao}/candidaturas`);
  assert.equal(lista.s, 200);
  const cid = lista.j.candidaturas[0].id;
  assert.equal((await paula.post(`/api/candidaturas/${cid}/avaliacoes`, { aderencia: 'atende', observacao: 'Atende ao critério 1.' })).s, 201);
  assert.equal((await paula.post(`/api/candidaturas/${cid}/resultado`, { resultado: 'selecionado', fundamento: 'x' })).s, 403);
  assert.equal((await paula.put(`/api/vagas/${V.em_selecao}`, { titulo: 'x' })).s, 403);
  assert.equal((await paula.post(`/api/candidaturas/${cid}/entrevistas`, {})).s, 403);
});

test('candidato não vê avaliações internas nem dados de outros candidatos', async () => {
  const maria = await t.como('maria');
  const cid = (await maria.get('/api/candidaturas/minhas')).j.candidaturas.find((c) => c.vaga_id === V.em_selecao).id;
  const r = await maria.get(`/api/candidaturas/${cid}`);
  assert.equal(r.j.papel, 'candidato');
  assert.equal(r.j.avaliacoes, undefined);
  assert.ok(!JSON.stringify(r.j).includes('João Lima'));
});

test('RF20: auditoria é imutável (UPDATE/DELETE abortados) e registra autor, ação e entidade', async () => {
  const ana = await t.como('ana');
  await ana.post('/api/vagas', { unidade_id: UN.SGPES, titulo: 'Para auditoria' });
  const gestor = await t.como('helena');
  const ev = (await gestor.get('/api/admin/auditoria?acao=vaga.criada')).j.eventos[0];
  assert.equal(ev.usuario_nome, 'Ana Costa');
  assert.equal(ev.entidade, 'vaga');
  assert.ok(ev.ts);
  assert.throws(() => t.db.prepare('UPDATE auditoria SET acao = ? WHERE id = ?').run('x', ev.id), /imutável/);
  assert.throws(() => t.db.prepare('DELETE FROM auditoria WHERE id = ?').run(ev.id), /imutável/);
});

test('administração: gestor altera permissões; admin técnico não; configurações técnicas só pelo admin', async () => {
  const helena = await t.como('helena');
  const rafael = await t.como('rafael');
  assert.equal((await helena.post('/api/admin/responsaveis', { usuario_id: U.carlos, unidade_id: UN.VT01 })).s, 201);
  assert.equal((await rafael.post('/api/admin/responsaveis', { usuario_id: U.maria, unidade_id: UN.VT01 })).s, 403);
  assert.equal((await helena.put('/api/admin/configuracoes', { email_simular_falha: '1' })).s, 403);
  assert.equal((await rafael.put('/api/admin/configuracoes', { sessao_ociosa_min: '45' })).s, 200);
  assert.equal((await rafael.get('/api/admin/notificacoes')).s, 200);
  assert.equal((await helena.get('/api/admin/notificacoes')).s, 403);
  // Gestor funcional não acessa candidaturas por padrão (§5)
  assert.equal((await helena.get(`/api/vagas/${V.em_selecao}/candidaturas`)).s, 403);
});
