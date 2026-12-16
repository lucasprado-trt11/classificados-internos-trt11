import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, criarVagaPublicada, inscrever, passarPrazo, horas } from './helpers.js';
import { clock } from '../src/clock.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

const status = (id) => t.db.prepare('SELECT status FROM candidaturas WHERE id=?').get(id).status;
const fimDe = async (cli, id) => (await cli.get(`/api/vagas/${id}`)).j.vaga.fim_inscricoes;

test('RF16/RF17 + regras 8 e 10: seleção, formalização, preenchimento parcial e total; todos recebem desfecho', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria'); const joao = await t.como('joao'); const beatriz = await t.como('beatriz'); const carlos = await t.como('carlos');
  const id = await criarVagaPublicada(ana, { quantidade: 2 });
  const c = { maria: await inscrever(maria, id), joao: await inscrever(joao, id), beatriz: await inscrever(beatriz, id), carlos: await inscrever(carlos, id) };

  // Resultado antes do encerramento das inscrições é rejeitado
  assert.equal((await ana.post(`/api/candidaturas/${c.maria.id}/resultado`, { resultado: 'selecionado', fundamento: 'x' })).s, 409);
  passarPrazo(await fimDe(ana, id));
  const ana2 = await t.como('ana');

  assert.equal((await ana2.get(`/api/vagas/${id}`)).j.vaga.situacao, 'em_selecao');
  assert.equal((await ana2.post(`/api/vagas/${id}/formalizacao`)).s, 409, 'sem selecionados não há formalização');
  assert.equal((await ana2.post(`/api/candidaturas/${c.maria.id}/resultado`, { resultado: 'selecionado' })).s, 422, 'fundamento obrigatório');
  assert.equal((await ana2.post(`/api/candidaturas/${c.maria.id}/resultado`, { resultado: 'selecionado', fundamento: 'Critérios 1 e 2' })).s, 200);
  assert.equal((await ana2.post(`/api/candidaturas/${c.joao.id}/resultado`, { resultado: 'selecionado', fundamento: 'Critérios 1 e 3' })).s, 200);
  const extra = await ana2.post(`/api/candidaturas/${c.beatriz.id}/resultado`, { resultado: 'selecionado', fundamento: 'x' });
  assert.equal(extra.s, 409); assert.equal(extra.j.erro.codigo, 'LIMITE_SELECIONADOS');

  assert.equal((await ana2.post(`/api/vagas/${id}/formalizacao`)).s, 200);
  assert.equal((await ana2.get(`/api/vagas/${id}`)).j.vaga.situacao, 'em_formalizacao');

  // RF17: exige confirmação explícita
  assert.equal((await ana2.post(`/api/vagas/${id}/preenchimento`, { quantidade: 1 })).s, 422);
  assert.equal((await ana2.post(`/api/vagas/${id}/preenchimento`, { quantidade: 3, confirmo_efetivacao: true })).s, 422, 'acima do número de selecionados');
  // Preenchimento parcial não encerra as oportunidades restantes
  const parcial = await ana2.post(`/api/vagas/${id}/preenchimento`, { quantidade: 1, confirmo_efetivacao: true });
  assert.equal(parcial.s, 200); assert.equal(parcial.j.encerrada, false); assert.equal(parcial.j.qtd_preenchida, 1);
  assert.equal((await ana2.get(`/api/vagas/${id}`)).j.vaga.situacao, 'em_formalizacao');
  assert.equal(status(c.beatriz.id), 'inscricao_recebida', 'demais candidaturas seguem ativas no preenchimento parcial');

  const total = await ana2.post(`/api/vagas/${id}/preenchimento`, { quantidade: 1, confirmo_efetivacao: true });
  assert.equal(total.j.encerrada, true);
  const vaga = (await ana2.get(`/api/vagas/${id}`)).j.vaga;
  assert.equal(vaga.situacao, 'preenchida'); assert.equal(vaga.qtd_preenchida, 2);
  // Regra 10: todos os inscritos têm desfecho e comunicação
  assert.equal(status(c.beatriz.id), 'nao_selecionado'); assert.equal(status(c.carlos.id), 'nao_selecionado');
  assert.equal(status(c.maria.id), 'selecionado');
  for (const k of Object.keys(c)) {
    const n = t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE candidatura_id=? AND evento='resultado'").get(c[k].id).n;
    assert.ok(n >= 1, `${k} sem comunicação de desfecho`);
  }
  // Aviso padronizado: seleção não garante movimentação/função
  const msg = t.db.prepare("SELECT corpo FROM notificacoes WHERE candidatura_id=? AND evento='resultado' AND assunto LIKE 'Resultado%'").get(c.maria.id).corpo;
  assert.match(msg, /não garante/);
  // Vaga preenchida não pode mais ser editada
  assert.equal((await ana2.put(`/api/vagas/${id}`, { titulo: 'x' })).s, 409);
  clock.reset();
});

test('RF18: encerramento sem preenchimento exige motivo e dá desfecho a todas as candidaturas ativas', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria'); const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const cm = await inscrever(maria, id); const cj = await inscrever(joao, id);
  assert.equal((await ana.post(`/api/vagas/${id}/encerrar`, {})).s, 422);
  const r = await ana.post(`/api/vagas/${id}/encerrar`, { motivo: 'Necessidade da unidade deixou de existir' });
  assert.equal(r.s, 200); assert.equal(r.j.candidaturas_encerradas, 2);
  assert.equal(status(cm.id), 'nao_selecionado'); assert.equal(status(cj.id), 'nao_selecionado');
  const corpo = t.db.prepare("SELECT corpo FROM notificacoes WHERE candidatura_id=? AND evento='resultado'").get(cm.id).corpo;
  assert.match(corpo, /Necessidade da unidade/);
  assert.equal((await ana.get(`/api/vagas/${id}`)).j.vaga.situacao, 'encerrada');
});

test('RF19 + §15.1: cancelamento exige motivo, comunica candidatos e cancela entrevistas futuras (avisando entrevistadores)', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria'); const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana, { entrevista_prevista: true, avaliadores: [9] });
  const cm = await inscrever(maria, id); const cj = await inscrever(joao, id);
  const e = await ana.post(`/api/candidaturas/${cm.id}/entrevistas`, {
    inicio: horas(30), duracao_min: 30, modalidade: 'remota', local_ou_link: 'https://exemplo.invalid/sala', entrevistadores: [5, 9],
  });
  assert.equal(e.s, 201, JSON.stringify(e.j));
  await maria.post(`/api/entrevistas/${e.j.id}/confirmar`);

  assert.equal((await ana.post(`/api/vagas/${id}/cancelar`, {})).s, 422);
  const r = await ana.post(`/api/vagas/${id}/cancelar`, { motivo: 'Mudança de prioridades' });
  assert.equal(r.s, 200);
  assert.equal(status(cm.id), 'encerrada_cancelamento'); assert.equal(status(cj.id), 'encerrada_cancelamento');
  assert.equal(t.db.prepare('SELECT status FROM entrevistas WHERE id=?').get(e.j.id).status, 'cancelada');
  // candidato notificado do cancelamento; avaliadora (entrevistadora) notificada da entrevista cancelada
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE evento='vaga_cancelada' AND vaga_id=?").get(id).n, 2);
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='entrevista_cancelada' AND usuario_id=9 AND vaga_id=?").get(id));
  // cancelamento não pode ser repetido; vaga cancelada não aceita inscrição
  assert.equal((await ana.post(`/api/vagas/${id}/cancelar`, { motivo: 'x' })).s, 409);
  const beatriz = await t.como('beatriz');
  assert.equal((await beatriz.post(`/api/vagas/${id}/candidaturas`, { }, {})).s, 409);
});

test('gestão funcional pode moderar (cancelar) e o responsável é avisado; sem acesso às candidaturas', async () => {
  const ana = await t.como('ana'); const helena = await t.como('helena'); const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  const { id: cid } = await inscrever(maria, id);
  assert.equal((await helena.post(`/api/vagas/${id}/cancelar`, { motivo: 'Conteúdo em desacordo com a política' })).s, 200);
  assert.equal(t.db.prepare('SELECT status FROM candidaturas WHERE id=?').get(cid).status, 'encerrada_cancelamento');
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='vaga_cancelada_moderacao' AND usuario_id=5").get());
  assert.ok(t.db.prepare("SELECT 1 FROM auditoria WHERE acao='vaga.cancelada_moderacao' AND entidade_id=?").get(id));
});

test('§10.3 regra 5: reabertura registra motivo, notifica envolvidos e exige novo prazo quando o prazo venceu', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  await inscrever(maria, id);
  passarPrazo(await fimDe(ana, id));
  const ana2 = await t.como('ana');
  assert.equal((await ana2.post(`/api/vagas/${id}/reabrir`, { motivo: 'x' })).s, 422, 'em seleção exige novo fim');
  assert.equal((await ana2.put(`/api/vagas/${id}`, { fim_inscricoes: horas(100) })).s, 409, 'prorrogação direta após o prazo é bloqueada');
  assert.equal((await ana2.post(`/api/vagas/${id}/reabrir`, { novo_fim: horas(100) })).s, 422, 'motivo obrigatório');
  assert.equal((await ana2.post(`/api/vagas/${id}/reabrir`, { motivo: 'Poucos inscritos', novo_fim: horas(100) })).s, 200);
  assert.equal((await ana2.get(`/api/vagas/${id}`)).j.vaga.situacao, 'inscricoes_abertas');
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='vaga_reaberta' AND vaga_id=?").get(id));
  assert.ok(t.db.prepare("SELECT 1 FROM auditoria WHERE acao='vaga.reaberta' AND entidade_id=?").get(id));
  clock.reset();
});

test('RF22: indicadores agregados respeitam o escopo e não expõem dados pessoais', async () => {
  const ana = await t.como('ana'); const paulo = await t.como('paulo'); const helena = await t.como('helena');
  const a = (await ana.get('/api/indicadores')).j;
  assert.ok(a.vagas_publicadas.total >= 1);
  assert.deepEqual(a.vagas_publicadas.por_unidade.map((x) => x.sigla), ['SGPES']);
  assert.equal((await ana.get('/api/indicadores?unidade=2')).s, 403);
  assert.equal(a.emails, null, 'dados de e-mail só para a gestão');
  const g = (await helena.get('/api/indicadores')).j;
  assert.ok(g.vagas_publicadas.por_unidade.length >= 2);
  assert.ok(g.emails.observacao.includes('não comprova leitura'));
  assert.ok(!JSON.stringify(g).includes('Maria Souza'));
  assert.equal((await paulo.post('/api/satisfacao', { nota: 6 })).s, 422);
  assert.equal((await paulo.post('/api/satisfacao', { nota: 5, comentario: 'Simples de usar' })).s, 201);
  assert.equal((await helena.get('/api/indicadores')).j.satisfacao.media, 5);
});
