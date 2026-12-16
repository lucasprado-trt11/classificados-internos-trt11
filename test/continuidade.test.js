import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { iniciar, criarVagaPublicada, inscrever, U, UN, V } from './helpers.js';
import { fazerBackup, verificarBackup, removerBackup } from '../src/backup.js';
import { openDb } from '../src/db.js';

let t;
before(async () => { t = await iniciar(); });
after(async () => { await t.fechar(); });

test('§15.1: troca/desligamento do responsável — sessão encerrada, substituto segue atuando, vaga sinalizada e reatribuição pela gestão', async () => {
  const helena = await t.como('helena'); const ana = await t.como('ana'); const rodrigo = await t.como('rodrigo'); const beatriz = await t.como('beatriz');
  assert.equal((await ana.get('/api/me')).s, 200);
  assert.equal((await helena.post(`/api/admin/usuarios/${U.ana}/ativo`, { ativo: false })).s, 200);
  assert.equal((await ana.get('/api/me')).s, 401, 'sessão do desligado é encerrada');
  assert.equal((await t.cliente().post('/api/auth/login', { usuario_id: U.ana })).s, 422, 'não faz login');

  const painel = (await helena.get('/api/admin/painel')).j;
  assert.ok(painel.vagas_sem_responsavel_ativo.some((v) => v.id === V.aberta_sgpes), 'vagas sem responsável ativo são sinalizadas');

  // O substituto continua administrando e passa a receber os avisos
  assert.equal((await rodrigo.put(`/api/vagas/${V.aberta_sgpes}`, { informacoes_complementares: 'Atualizado pelo substituto' })).s, 200);
  const { id } = await inscrever(beatriz, V.aberta_sgpes);
  const avisados = t.db.prepare("SELECT usuario_id FROM notificacoes WHERE evento='nova_inscricao' AND candidatura_id=?").all(id).map((n) => n.usuario_id);
  assert.deepEqual(avisados, [U.rodrigo], 'aviso vai ao substituto ativo, não ao desligado');

  // Reatribuição do responsável principal
  assert.equal((await helena.post(`/api/admin/vagas/${V.aberta_sgpes}/responsavel`, { usuario_id: U.paulo })).s, 422, 'novo responsável precisa ser da unidade');
  assert.equal((await helena.post(`/api/admin/vagas/${V.aberta_sgpes}/responsavel`, { usuario_id: U.rodrigo })).s, 200);
  assert.equal(t.db.prepare('SELECT responsavel_id FROM vagas WHERE id=?').get(V.aberta_sgpes).responsavel_id, U.rodrigo);
  assert.ok(t.db.prepare("SELECT 1 FROM auditoria WHERE acao='vaga.responsavel_reatribuido'").get());
  assert.equal((await helena.post(`/api/admin/usuarios/${U.helena}/ativo`, { ativo: false })).s, 422, 'ninguém desativa a si mesmo');
});

test('revogar vínculo de responsável retira imediatamente a autoridade sobre a unidade', async () => {
  const helena = await t.como('helena'); const paulo = await t.como('paulo');
  const id = await criarVagaPublicada(paulo, { unidade_id: UN.SETIC, titulo: 'SETIC' });
  assert.equal((await paulo.put(`/api/vagas/${id}`, { informacoes_complementares: 'ok' })).s, 200);
  assert.equal((await helena.del(`/api/admin/responsaveis/${U.paulo}/${UN.SETIC}`)).s, 200);
  assert.equal((await paulo.put(`/api/vagas/${id}`, { informacoes_complementares: 'depois' })).s, 403);
});

test('§15.1 / continuidade: backup consistente e restauração verificável (integridade, contagens, trilha de auditoria imutável)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cl-bkp-'));
  const arq = join(dir, 'backup.db');
  fazerBackup(t.db, arq);
  const v = verificarBackup(arq);
  assert.equal(v.integridade, 'ok');
  for (const tabela of ['vagas', 'candidaturas', 'usuarios', 'auditoria']) {
    assert.equal(v.contagens[tabela], t.db.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).get().n, tabela);
  }
  // "Restaura" abrindo a cópia como banco da aplicação: dados e proteções (triggers) permanecem
  const restaurado = openDb(arq);
  assert.ok(restaurado.prepare('SELECT COUNT(*) AS n FROM candidaturas').get().n >= 1);
  assert.throws(() => restaurado.prepare('DELETE FROM auditoria').run(), /imutável/);
  restaurado.close();
  assert.throws(() => fazerBackup(t.db, arq), /já existe/, 'não sobrescreve backup existente');
  removerBackup(arq);
});
