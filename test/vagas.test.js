import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, corpoVaga, criarVagaPublicada, inscrever, corpoInscricao, U, UN, V, horas } from './helpers.js';
import { clock } from '../src/clock.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

test('RF04: publicação é bloqueada sem campos obrigatórios e informa quais', async () => {
  const ana = await t.como('ana');
  const { j } = await ana.post('/api/vagas', { unidade_id: UN.SGPES, titulo: 'Incompleta' });
  const r = await ana.post(`/api/vagas/${j.id}/publicar`);
  assert.equal(r.s, 422);
  for (const campo of ['localidade', 'atividades', 'conhecimentos', 'habilidades', 'criterios_analise', 'inicio_inscricoes', 'fim_inscricoes', 'aceita_teletrabalho', 'possui_fc']) {
    assert.ok(r.j.erro.campos[campo], `esperava pendência em ${campo}`);
  }
  assert.deepEqual(Object.keys((await ana.get(`/api/vagas/${j.id}/validacao`)).j.pendencias).sort(), Object.keys(r.j.erro.campos).sort());
});

test('RF04: campos condicionais — teletrabalho exige modalidade/presencialidade; FC exige nível e denominação', async () => {
  const ana = await t.como('ana');
  const { j } = await ana.post('/api/vagas', corpoVaga({ aceita_teletrabalho: true, possui_fc: true }));
  const r = await ana.post(`/api/vagas/${j.id}/publicar`);
  assert.equal(r.s, 422);
  assert.ok(r.j.erro.campos.modalidade_teletrabalho && r.j.erro.campos.condicoes_presencialidade);
  assert.ok(r.j.erro.campos.fc_nivel_id && r.j.erro.campos.fc_denominacao);
  await ana.put(`/api/vagas/${j.id}`, { modalidade_teletrabalho: 'parcial', condicoes_presencialidade: '2 dias/semana', fc_nivel_id: 2, fc_denominacao: 'Assistente' });
  assert.equal((await ana.post(`/api/vagas/${j.id}/publicar`)).s, 200);
});

test('RF04: nível de FC inexistente é rejeitado; fim anterior ao início é rejeitado', async () => {
  const ana = await t.como('ana');
  assert.equal((await ana.post('/api/vagas', corpoVaga({ possui_fc: true, fc_nivel_id: 999, fc_denominacao: 'x' }))).s, 422);
  const { j } = await ana.post('/api/vagas', corpoVaga({ inicio_inscricoes: horas(10), fim_inscricoes: horas(5) }));
  assert.equal((await ana.post(`/api/vagas/${j.id}/publicar`)).s, 422);
});

test('RF02/RF03: mural exibe campos exigidos e filtros se combinam', async () => {
  const maria = await t.como('maria');
  const todas = (await maria.get('/api/vagas?situacao=todas')).j.vagas;
  assert.ok(!todas.some((v) => v.id === V.rascunho), 'rascunho não aparece no mural');
  const v = todas.find((x) => x.id === V.aberta_sgpes);
  for (const k of ['titulo', 'unidade_sigla', 'localidade', 'aceita_teletrabalho', 'possui_fc', 'fc_codigo', 'fim_inscricoes', 'situacao_rotulo']) assert.ok(k in v, k);
  assert.equal(v.situacao, 'inscricoes_abertas');

  const q1 = (await maria.get('/api/vagas?q=lotação&teletrabalho=sim&fc=sim&unidade=1')).j.vagas;
  assert.deepEqual(q1.map((x) => x.id), [V.aberta_sgpes]);
  assert.equal((await maria.get('/api/vagas?q=lotação&teletrabalho=nao')).j.vagas.length, 0);
  assert.equal((await maria.get('/api/vagas?unidade=2&fc=sim')).j.vagas.length, 0);
  assert.deepEqual((await maria.get('/api/vagas?localidade=escola')).j.vagas.map((x) => x.id), [V.aguardando]);
  assert.equal((await maria.get('/api/vagas?q=%25')).j.vagas.length, 0, 'curinga SQL é tratado como texto');
  const abertas = (await maria.get('/api/vagas')).j.vagas.map((x) => x.id).filter((id) => id <= 8).sort();
  assert.deepEqual(abertas, [V.aberta_sgpes, V.aberta_setic, V.aguardando].sort());
  const enc = (await maria.get('/api/vagas?situacao=encerradas')).j.vagas.map((x) => x.id).sort();
  assert.deepEqual(enc, [V.preenchida, V.cancelada].sort());
});

test('RF06 / §15.1: inscrição só no intervalo — limite exato do prazo é aceito, 1 ms depois é negado; antes do início, negada', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const inicio = horas(2); const fim = horas(24);
  const id = await criarVagaPublicada(ana, { inicio_inscricoes: inicio, fim_inscricoes: fim });
  let r = await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao());
  assert.equal(r.s, 409); assert.equal(r.j.erro.codigo, 'FORA_DO_PRAZO');
  assert.equal((await maria.get(`/api/vagas/${id}`)).j.vaga.situacao, 'aguardando_inicio');

  clock.set(fim); // exatamente no limite (sessões novas: o relógio avançou além da ociosidade)
  const joao = await t.como('joao');
  const beatriz = await t.como('beatriz');
  r = await joao.post(`/api/vagas/${id}/candidaturas`, corpoInscricao());
  assert.equal(r.s, 201, 'no limite do prazo deve aceitar');
  clock.set(new Date(new Date(fim).getTime() + 1).toISOString());
  r = await beatriz.post(`/api/vagas/${id}/candidaturas`, corpoInscricao());
  assert.equal(r.s, 409); assert.equal(r.j.erro.codigo, 'FORA_DO_PRAZO');
  assert.equal((await beatriz.get(`/api/vagas/${id}`)).j.vaga.situacao, 'em_selecao', 'prazo encerra inscrições, não a seleção');
  clock.reset();
});

test('§10.3 regra 3: não reduzir o prazo para antes do horário atual', async () => {
  const ana = await t.como('ana');
  const id = await criarVagaPublicada(ana);
  assert.equal((await ana.put(`/api/vagas/${id}`, { fim_inscricoes: horas(-1) })).s, 422);
  assert.equal((await ana.put(`/api/vagas/${id}`, { fim_inscricoes: horas(5) })).s, 200);
});

test('§10.3 regra 4 / RF21: critérios bloqueados após inscrições; alteração material notifica inscritos; não material não notifica', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  // Sem inscritos: critérios podem mudar
  assert.equal((await ana.put(`/api/vagas/${id}`, { criterios_analise: 'Novos critérios' })).s, 200);
  const { id: cid } = await inscrever(maria, id);
  const bloqueio = await ana.put(`/api/vagas/${id}`, { criterios_analise: 'Mudança tardia' });
  assert.equal(bloqueio.s, 409); assert.equal(bloqueio.j.erro.codigo, 'CRITERIOS_BLOQUEADOS');
  assert.equal((await ana.put(`/api/vagas/${id}`, { requisitos_eliminatorios: 'Novo eliminatório' })).s, 409);

  const antes = t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE evento='vaga_alterada'").get().n;
  assert.equal((await ana.put(`/api/vagas/${id}`, { informacoes_complementares: 'Apenas informativo' })).s, 200);
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE evento='vaga_alterada'").get().n, antes);

  const r = await ana.put(`/api/vagas/${id}`, { localidade: 'Outra localidade', atividades: 'Atividades revistas' });
  assert.equal(r.s, 200);
  const n = t.db.prepare("SELECT * FROM notificacoes WHERE evento='vaga_alterada' AND candidatura_id = ?").all(cid);
  assert.equal(n.length, 1);
  assert.match(n[0].corpo, /localidade/);
  // Histórico preservado na auditoria (antes/depois)
  const aud = t.db.prepare("SELECT detalhes FROM auditoria WHERE acao='vaga.alterada' AND entidade_id=? ORDER BY id DESC LIMIT 1").get(id);
  assert.equal(JSON.parse(aud.detalhes).campos.localidade.antes, 'Manaus');
});

test('§10.3 regra 6: anúncio publicado não é excluído; rascunho sim', async () => {
  const ana = await t.como('ana');
  const id = await criarVagaPublicada(ana);
  assert.equal((await ana.del(`/api/vagas/${id}`)).s, 409);
  const rasc = (await ana.post('/api/vagas', { unidade_id: UN.SGPES, titulo: 'Excluir' })).j.id;
  assert.equal((await ana.del(`/api/vagas/${rasc}`)).s, 200);
});
