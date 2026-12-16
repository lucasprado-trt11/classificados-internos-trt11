#!/usr/bin/env bash
# Inicia o protótipo em Linux/macOS: verifica o Node, instala dependências se necessário e sobe o servidor.
set -e
cd "$(dirname "$0")"
PORTA="${PORT:-3411}"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js não encontrado. Instale a versão 22.13 ou superior:"
  echo "  macOS: brew install node@22   |   Linux: nvm install 22   |   ou https://nodejs.org"
  exit 1
fi
if ! node scripts/verificar-ambiente.cjs 2>/tmp/cl-verif.$$; then
  # Se falhou só por dependências ausentes, instala; se for a versão do Node, mostra a mensagem.
  if grep -q "DEPENDENCIAS_AUSENTES" /tmp/cl-verif.$$; then
    echo "Instalando dependências (npm install)…"; npm install
  else
    cat /tmp/cl-verif.$$; rm -f /tmp/cl-verif.$$; exit 1
  fi
fi
rm -f /tmp/cl-verif.$$

echo "Abrindo http://localhost:${PORTA} (Ctrl+C para encerrar)"
( sleep 2; (command -v xdg-open >/dev/null && xdg-open "http://localhost:${PORTA}") || (command -v open >/dev/null && open "http://localhost:${PORTA}") || true ) >/dev/null 2>&1 &
PORT="$PORTA" npm start
