import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, criarVagaPublicada, inscrever, horas } from './helpers.js';
import { clock } from '../src/clock.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

const corpo = (inicioH, over = {}) => ({
  inicio: horas(inicioH), duracao_min: 30, modalidade: 'remota', local_ou_link: 'https://exemplo.invalid/sala', orientacoes: 'Traga dúvidas.', ...over,
});

test('RF12/RF13: propor, confirmar, solicitar reagendamento e re-propor preservando o histórico', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  const { id: cid } = await inscrever(maria, id);

  const p1 = await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(30));
  assert.equal(p1.s, 201);
  let det = (await maria.get(`/api/candidaturas/${cid}`)).j;
  assert.equal(det.candidatura.status, 'entrevista_proposta');
  assert.equal(det.entrevistas[0].fuso, 'America/Manaus');
  const aviso = det.comunicacoes.find((c) => c.evento === 'entrevista_proposta');
  assert.match(aviso.corpo, /horário de Manaus, UTC−04:00/, 'fuso explícito na comunicação');
  assert.match(aviso.corpo, /30 min/);

  assert.equal((await maria.post(`/api/entrevistas/${p1.j.id}/confirmar`)).s, 200);
  det = (await maria.get(`/api/candidaturas/${cid}`)).j;
  assert.equal(det.candidatura.status, 'entrevista_confirmada');
  assert.equal((await maria.post(`/api/entrevistas/${p1.j.id}/confirmar`)).s, 409, 'não confirma duas vezes');

  assert.equal((await maria.post(`/api/entrevistas/${p1.j.id}/reagendar`, {})).s, 422, 'motivo obrigatório');
  assert.equal((await maria.post(`/api/entrevistas/${p1.j.id}/reagendar`, { motivo: 'Audiência no mesmo horário' })).s, 200);
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='entrevista_reagendamento' AND vaga_id=?").get(id), 'responsável avisado');

  const p2 = await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(54));
  assert.equal(p2.s, 201);
  const hist = (await maria.get(`/api/candidaturas/${cid}`)).j.entrevistas.map((e) => e.status);
  assert.deepEqual(hist, ['reagendamento_solicitado'.replace('reagendamento_solicitado', 'substituida'), 'proposta']);
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM entrevistas WHERE candidatura_id=? AND status IN ('proposta','confirmada','reagendamento_solicitado')").get(cid).n, 1);

  // outra pessoa não confirma entrevista alheia
  const joao = await t.como('joao');
  assert.equal((await joao.post(`/api/entrevistas/${p2.j.id}/confirmar`)).s, 403);
});

test('entrevista exige previsão na vaga, data futura e campos obrigatórios', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria');
  const semEntrevista = await criarVagaPublicada(ana, { entrevista_prevista: false });
  const c0 = await inscrever(maria, semEntrevista);
  const r0 = await ana.post(`/api/candidaturas/${c0.id}/entrevistas`, corpo(30));
  assert.equal(r0.s, 409); assert.equal(r0.j.erro.codigo, 'ENTREVISTA_NAO_PREVISTA');

  const id = await criarVagaPublicada(ana);
  const { id: cid } = await inscrever(maria, id);
  assert.equal((await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(-2))).s, 422);
  assert.equal((await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(30, { local_ou_link: '' }))).s, 422);
  assert.equal((await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(30, { modalidade: 'hibrida' }))).s, 422);
  assert.equal((await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(30, { entrevistadores: [1] }))).s, 422, 'entrevistador precisa ser da vaga');
});

test('RF12: alerta de sobreposição (entrevistador e candidato) sem vazar outros candidatos; confirmação permite agendar', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria'); const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const cm = await inscrever(maria, id); const cj = await inscrever(joao, id);
  assert.equal((await ana.post(`/api/candidaturas/${cm.id}/entrevistas`, corpo(40))).s, 201);
  const inicioParcial = horas(40.25); // 15 min depois: sobrepõe 30 min
  const r = await ana.post(`/api/candidaturas/${cj.id}/entrevistas`, corpo(0, { inicio: inicioParcial }));
  assert.equal(r.s, 409); assert.equal(r.j.erro.codigo, 'SOBREPOSICAO');
  assert.equal(r.j.erro.conflitos[0].motivo, 'entrevistador');
  assert.ok(!JSON.stringify(r.j).includes('Maria'), 'não revela quem é o outro candidato');
  // adjacente (termina exatamente quando começa) não é sobreposição
  assert.equal((await ana.post(`/api/candidaturas/${cj.id}/entrevistas`, corpo(0, { inicio: horas(40.5) }))).s, 201);
  // confirmando explicitamente a sobreposição
  const joao2 = await criarVagaPublicada(ana);
  const cj2 = await inscrever(joao, joao2);
  const forcado = await ana.post(`/api/candidaturas/${cj2.id}/entrevistas`, corpo(0, { inicio: horas(40.1), confirmar_sobreposicao: true }));
  assert.equal(forcado.s, 201);
  assert.equal(JSON.parse(t.db.prepare("SELECT detalhes FROM auditoria WHERE acao='entrevista.proposta' ORDER BY id DESC LIMIT 1").get().detalhes).sobreposicao_confirmada, true);
});

test('§15.1: agendamento concorrente — dois pedidos simultâneos para o mesmo horário/entrevistador: um é aceito, o outro alertado', async () => {
  const ana = await t.como('ana'); const rodrigo = await t.como('rodrigo');
  const maria = await t.como('maria'); const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const cm = await inscrever(maria, id); const cj = await inscrever(joao, id);
  const comum = corpo(0, { inicio: horas(60), entrevistadores: [5] });
  const rs = await Promise.all([
    ana.post(`/api/candidaturas/${cm.id}/entrevistas`, comum),
    rodrigo.post(`/api/candidaturas/${cj.id}/entrevistas`, comum),
  ]);
  assert.deepEqual(rs.map((r) => r.s).sort(), [201, 409]);
  assert.equal(rs.find((r) => r.s === 409).j.erro.codigo, 'SOBREPOSICAO');
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM entrevistas e JOIN entrevista_participantes p ON p.entrevista_id=e.id WHERE p.usuario_id=5 AND e.inicio=? AND e.status='proposta'").get(comum.inicio).n, 1);
});

test('cancelar entrevista avisa candidato e entrevistadores; realizada exige confirmação e horário passado', async () => {
  const ana = await t.como('ana'); const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana, { avaliadores: [9] });
  const { id: cid } = await inscrever(maria, id);
  const e = await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(30, { entrevistadores: [5, 9] }));
  assert.equal((await ana.post(`/api/entrevistas/${e.j.id}/realizada`)).s, 409, 'ainda não confirmada');
  await maria.post(`/api/entrevistas/${e.j.id}/confirmar`);
  assert.equal((await ana.post(`/api/entrevistas/${e.j.id}/realizada`)).s, 409, 'ainda não ocorreu');
  assert.equal((await ana.post(`/api/entrevistas/${e.j.id}/cancelar`, {})).s, 422);
  assert.equal((await ana.post(`/api/entrevistas/${e.j.id}/cancelar`, { motivo: 'Indisponibilidade da banca' })).s, 200);
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='entrevista_cancelada' AND usuario_id=1 AND vaga_id=?").get(id));
  assert.ok(t.db.prepare("SELECT 1 FROM notificacoes WHERE evento='entrevista_cancelada' AND usuario_id=9 AND vaga_id=?").get(id));
  assert.equal((await maria.get(`/api/candidaturas/${cid}`)).j.candidatura.status, 'em_analise');

  const e2 = await ana.post(`/api/candidaturas/${cid}/entrevistas`, corpo(30));
  await maria.post(`/api/entrevistas/${e2.j.id}/confirmar`);
  clock.set(horas(31));
  const ana2 = await t.como('ana');
  assert.equal((await ana2.post(`/api/entrevistas/${e2.j.id}/realizada`)).s, 200);
  assert.equal(t.db.prepare('SELECT status FROM candidaturas WHERE id=?').get(cid).status, 'entrevista_realizada');
  clock.reset();
});

test('agenda: responsável vê entrevistas das suas vagas; candidato não usa a agenda de gestão', async () => {
  const ana = await t.como('ana'); const paulo = await t.como('paulo');
  const todas = (await ana.get('/api/entrevistas')).j.entrevistas;
  assert.ok(todas.length >= 2);
  assert.ok(todas.every((e) => e.pode_gerenciar));
  assert.equal((await paulo.get('/api/entrevistas')).j.entrevistas.length, 0, 'outra unidade não vê');
});
