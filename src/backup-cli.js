// Uso: node src/backup-cli.js backup <arquivo-destino>   |   node src/backup-cli.js verificar <arquivo>
import { config } from './config.js';
import { openDb } from './db.js';
import { fazerBackup, verificarBackup } from './backup.js';

const [cmd, arq] = process.argv.slice(2);
if (cmd === 'backup' && arq) {
  const db = openDb(config.dbPath);
  fazerBackup(db, arq);
  db.close();
  console.log('Backup criado:', arq, verificarBackup(arq));
} else if (cmd === 'verificar' && arq) {
  console.log(verificarBackup(arq));
} else {
  console.error('Uso: node src/backup-cli.js backup <destino> | verificar <arquivo>');
  process.exit(1);
}
