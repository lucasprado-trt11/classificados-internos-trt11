import { createApp } from './app.js';
import { config } from './config.js';
import { seedDemo } from './seed.js';

const { app, db } = createApp({ dbPath: config.dbPath, worker: true });

if (config.seedDemo && db.prepare('SELECT COUNT(*) AS n FROM usuarios').get().n === 0) {
  seedDemo(db);
  console.log('Dados fictícios de demonstração carregados (SEED_DEMO=0 desativa).');
}

app.listen(config.port, () => {
  console.log(`Classificados Internos do TRT11 (protótipo) em ${config.baseUrl}  [autenticação: ${config.authMode}]`);
});
