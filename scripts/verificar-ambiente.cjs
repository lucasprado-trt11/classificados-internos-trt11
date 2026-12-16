// Verifica o ambiente antes de iniciar/testar. Escrito em CommonJS e sem dependências para
// funcionar mesmo em versões antigas do Node (que falhariam ao carregar o código do projeto).
const [maior, menor] = process.versions.node.split('.').map(Number);
const ok = maior > 22 || (maior === 22 && menor >= 13);

if (!ok) {
  console.error(`
ERRO: Node.js ${process.versions.node} é muito antigo. Este projeto exige Node.js 22.13 ou superior
(usa o SQLite embutido do Node, sem dependências nativas).

Como resolver:
  • Windows:  winget install OpenJS.NodeJS.LTS      (ou baixe o instalador LTS em https://nodejs.org)
  • macOS:    brew install node@22                   (ou https://nodejs.org)
  • Linux:    nvm install 22 && nvm use 22           (ou https://nodejs.org)
Depois feche e abra o terminal, confira com "node -v" e rode o comando novamente.
Alternativa sem instalar Node: Docker  →  docker compose up --build
`);
  process.exit(1);
}

try {
  require.resolve('express');
} catch {
  console.error('\nERRO [DEPENDENCIAS_AUSENTES]: dependências não instaladas. Execute primeiro:  npm install\n');
  process.exit(1);
}
