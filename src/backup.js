import { DatabaseSync } from 'node:sqlite';
import { existsSync, rmSync } from 'node:fs';

// PRD §15 "Continuidade": backup e teste de restauração.
// `VACUUM INTO` gera uma cópia consistente do banco em operação (inclusive com WAL).
export function fazerBackup(db, destino) {
  if (existsSync(destino)) throw new Error(`Destino já existe: ${destino}`);
  db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  return destino;
}

const TABELAS = ['unidades', 'usuarios', 'vagas', 'candidaturas', 'entrevistas', 'duvidas', 'notificacoes', 'auditoria'];

/** Teste de restauração: abre a cópia, confere integridade e devolve contagens por tabela. */
export function verificarBackup(arquivo) {
  const b = new DatabaseSync(arquivo, { readOnly: true });
  try {
    const integridade = b.prepare('PRAGMA integrity_check').get().integrity_check;
    const contagens = Object.fromEntries(TABELAS.map((t) => [t, b.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n]));
    return { integridade, contagens };
  } finally {
    b.close();
  }
}

export function removerBackup(arquivo) {
  for (const suf of ['', '-wal', '-shm']) rmSync(arquivo + suf, { force: true });
}
