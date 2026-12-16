import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, criarVagaPublicada } from './helpers.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

test('RF11 / §8.4: pergunta privada, resposta ao solicitante, esclarecimento público impessoal', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria'); const joao = await t.como('joao'); const paulo = await t.como('paulo');
  const id = await criarVagaPublicada(ana);

  assert.equal((await maria.post(`/api/vagas/${id}/duvidas`, { pergunta: '' })).s, 422);
  const q = await maria.post(`/api/vagas/${id}/duvidas`, { pergunta: 'Posso participar estando em licença-prêmio em dezembro?' });
  assert.equal(q.s, 201);
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='nova_duvida' AND usuario_id=5 AND vaga_id=?").get(id), 'responsável avisado');

  // Acesso restrito: outro servidor não vê a pergunta; responsável vê com o autor
  assert.equal((await joao.get(`/api/vagas/${id}/duvidas`)).j.duvidas.length, 0);
  const vistaResp = (await ana.get(`/api/vagas/${id}/duvidas`)).j;
  assert.equal(vistaResp.duvidas[0].autor, 'Maria Souza'); assert.equal(vistaResp.pode_responder, true);
  assert.equal((await joao.post(`/api/duvidas/${q.j.id}/responder`, { resposta: 'x' })).s, 403);
  assert.equal((await paulo.post(`/api/duvidas/${q.j.id}/responder`, { resposta: 'x' })).s, 403, 'responsável de outra unidade');

  // Resposta + versão pública impessoal
  const resp = await ana.post(`/api/duvidas/${q.j.id}/responder`, {
    resposta: 'Sim, desde que esteja em exercício até a data de efetivação.',
    esclarecimento_publico: 'Servidores em afastamentos programados devem verificar a compatibilidade com a data prevista de efetivação.',
  });
  assert.equal(resp.s, 200);
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='resposta_duvida' AND usuario_id=1 AND vaga_id=?").get(id), 'solicitante notificado');

  const publico = (await joao.get(`/api/vagas/${id}`)).j;
  assert.equal(publico.esclarecimentos.length, 1);
  const bruto = JSON.stringify(publico);
  assert.ok(!bruto.includes('Maria'), 'não expõe identidade');
  assert.ok(!bruto.includes('licença-prêmio'), 'mensagem original permanece privada');
  // A resposta individual só é vista por quem perguntou
  assert.match((await maria.get(`/api/vagas/${id}/duvidas`)).j.duvidas[0].resposta, /efetivação/);
  assert.equal((await joao.get(`/api/vagas/${id}/duvidas`)).j.duvidas.length, 0);
});

test('resposta sem esclarecimento público não publica nada', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria'); const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const q = await maria.post(`/api/vagas/${id}/duvidas`, { pergunta: 'Pergunta pessoal' });
  await ana.post(`/api/duvidas/${q.j.id}/responder`, { resposta: 'Resposta individual' });
  assert.equal((await joao.get(`/api/vagas/${id}`)).j.esclarecimentos.length, 0);
});
