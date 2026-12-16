import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { iniciar, criarVagaPublicada, inscrever, corpoInscricao, V } from './helpers.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

test('RF07: inscrição gera protocolo, é persistida e gera confirmação para o candidato e aviso ao responsável', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  const r = await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao());
  assert.equal(r.s, 201);
  assert.match(r.j.protocolo, /^CL-\d{4}-\d{6}$/);
  const det = (await maria.get(`/api/candidaturas/${r.j.id}`)).j;
  assert.equal(det.candidatura.status, 'inscricao_recebida');
  assert.equal(det.comunicacoes.length, 1, 'comprovante na aplicação');
  assert.match(det.comunicacoes[0].assunto, new RegExp(r.j.protocolo));
  assert.ok(det.eventos.length >= 1);
  // aviso ao responsável principal e ao substituto (se houver); aqui apenas Ana
  const nResp = t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE evento='nova_inscricao' AND vaga_id=?").get(id).n;
  assert.equal(nResp, 1);
  // dados da inscrição vêm do cadastro institucional (não do corpo da requisição)
  const c = t.db.prepare('SELECT nome, matricula, email FROM candidaturas WHERE id=?').get(r.j.id);
  assert.equal(c.nome, 'Maria Souza');
});

test('RF07: ciência das condições e do aviso de privacidade é obrigatória; textos obrigatórios', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  assert.equal((await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao({ ciente_privacidade: false }))).s, 422);
  assert.equal((await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao({ ciente_condicoes: false }))).s, 422);
  assert.equal((await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao({ interesse: '  ' }))).s, 422);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM candidaturas WHERE vaga_id=?').get(id).n, 0);
});

test('RF08: inscrição duplicada na mesma vaga é impedida', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  await inscrever(maria, id);
  const r = await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao());
  assert.equal(r.s, 409); assert.equal(r.j.erro.codigo, 'JA_INSCRITO');
});

test('§15.1: duplo clique — requisições simultâneas geram uma única inscrição', async () => {
  const ana = await t.como('ana');
  const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const rs = await Promise.all(Array.from({ length: 6 }, () => joao.post(`/api/vagas/${id}/candidaturas`, corpoInscricao())));
  assert.equal(rs.filter((r) => r.s === 201).length, 1);
  assert.equal(rs.filter((r) => r.s === 409).length, 5);
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM candidaturas WHERE vaga_id=?').get(id).n, 1);
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE evento='inscricao' AND vaga_id=?").get(id).n, 1, 'sem comprovante duplicado');
});

test('regra proposta: responsável e avaliador da vaga não se inscrevem nela', async () => {
  const rodrigo = await t.como('rodrigo'); // substituto/responsável SGPES
  const paula = await t.como('paula'); // avaliadora
  assert.equal((await rodrigo.post(`/api/vagas/${V.aberta_sgpes}/candidaturas`, corpoInscricao())).s, 403);
  assert.equal((await paula.post(`/api/vagas/${V.aberta_sgpes}/candidaturas`, corpoInscricao())).s, 403);
});

test('rascunho não aceita inscrição nem dúvida', async () => {
  const maria = await t.como('maria');
  assert.equal((await maria.post(`/api/vagas/${V.rascunho}/candidaturas`, corpoInscricao())).s, 404);
  assert.equal((await maria.post(`/api/vagas/${V.rascunho}/duvidas`, { pergunta: 'x' })).s, 404);
});

test('RF15: desistência é registrada, confirmada ao candidato e comunicada ao responsável; não repete', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const id = await criarVagaPublicada(ana);
  const { id: cid } = await inscrever(maria, id);
  assert.equal((await maria.post(`/api/candidaturas/${cid}/desistir`)).s, 200);
  const det = (await maria.get(`/api/candidaturas/${cid}`)).j;
  assert.equal(det.candidatura.status, 'desistencia');
  assert.ok(det.comunicacoes.some((c) => c.evento === 'desistencia'));
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM notificacoes WHERE evento='desistencia' AND vaga_id=?").get(id).n, 2);
  assert.equal((await maria.post(`/api/candidaturas/${cid}/desistir`)).s, 409);
  // Unicidade continua valendo: não há reinscrição após desistir (ponto a validar institucionalmente)
  assert.equal((await maria.post(`/api/vagas/${id}/candidaturas`, corpoInscricao())).s, 409);
});

test('RF10: painel da unidade lista inscritos por ordem de inscrição (sem ranking) e filtra por etapa', async () => {
  const ana = await t.como('ana');
  const maria = await t.como('maria');
  const joao = await t.como('joao');
  const id = await criarVagaPublicada(ana);
  const c1 = await inscrever(maria, id);
  await inscrever(joao, id);
  await ana.post(`/api/candidaturas/${c1.id}/analise`);
  const todas = (await ana.get(`/api/vagas/${id}/candidaturas`)).j.candidaturas;
  assert.deepEqual(todas.map((c) => c.nome), ['Maria Souza', 'João Lima']);
  assert.ok(!('pontuacao' in todas[0]) && !('ranking' in todas[0]));
  const emAnalise = (await ana.get(`/api/vagas/${id}/candidaturas?etapa=em_analise`)).j.candidaturas;
  assert.deepEqual(emAnalise.map((c) => c.nome), ['Maria Souza']);
  assert.equal((await ana.get(`/api/vagas/${id}/candidaturas?etapa=invalida`)).s, 422);
});
