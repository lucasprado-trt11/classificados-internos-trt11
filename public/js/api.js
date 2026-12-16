// Cliente HTTP mínimo. O cabeçalho X-Requested-With acompanha toda requisição (proteção CSRF do servidor).
async function chamar(metodo, caminho, corpo) {
  const r = await fetch(`/api${caminho}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'classificados' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  let j = null;
  try { j = await r.json(); } catch { /* resposta sem corpo */ }
  if (!r.ok) {
    const e = new Error(j?.erro?.mensagem || `Erro ${r.status}`);
    e.status = r.status;
    e.info = j?.erro || {};
    throw e;
  }
  return j;
}

export const api = {
  get: (c) => chamar('GET', c),
  post: (c, b = {}) => chamar('POST', c, b),
  put: (c, b = {}) => chamar('PUT', c, b),
  del: (c) => chamar('DELETE', c),
};
