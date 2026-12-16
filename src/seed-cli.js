// Recria o banco local com dados fictícios: `npm run seed`
import { rmSync } from 'node:fs';
import { config } from './config.js';
import { openDb } from './db.js';
import { seedDemo } from './seed.js';

for (const suf of ['', '-wal', '-shm']) rmSync(config.dbPath + suf, { force: true });
const db = openDb(config.dbPath);
seedDemo(db);
console.log(`Banco ${config.dbPath} recriado com dados fictícios.`);
db.close();
