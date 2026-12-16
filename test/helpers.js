import { createApp } from '../src/app.js';
import { seedDemo } from '../src/seed.js';
import { clock } from '../src/clock.js';
import { processarFila } from '../src/notify.js';

// IDs do seed (ver src/seed.js)
export const U = { maria: 1, joao: 2, beatriz: 3, carlos: 4, ana: 5, rodrigo: 6, paulo: 7, fernanda: 8, paula: 9, helena: 10, rafael: 11 };
export const UN = { SGPES: 1, SETIC: 2, EJUD: 3, SECOM: 4, VT01: 5 };
export const V = { aberta_sgpes: 1, aberta_setic: 2, aguardando: 3, em_selecao: 4, formalizacao: 5, preenchida: 6, cancelada: 7, rascunho: 8 };

export async function iniciar({ semSeed = false } = {}) {
  clock.reset();
  const inst = createApp();
  if (!semSeed) seedDemo(inst.db);
  const srv = await new Promise((ok) => { const s = inst.app.listen(0, () => ok(s)); });
  const base = `http://localhost:${srv.address().port}`;

  function cliente() {
    let cookie = '';
    const c = {
      async req(metodo, caminho, corpo, extra = {}) {
        const r = await fetch(base + caminho, {
          method: metodo,
          headers: { 'content-type': 'application/json', ...(extra.semCsrf ? {} : { 'x-requested-with': 'classificados' }), cookie },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
        });
        const sc = r.headers.get('set-cookie');
        if (sc) cookie = sc.split(';')[0].includes('=;') || sc.includes('Max-Age=0') ? '' : sc.split(';')[0];
        let j = null;
        try { j = await r.json(); } catch { /* sem corpo */ }
        return { s: r.status, j };
      },
      get: (p) => c.req('GET', p),
      post: (p, b = {}) => c.req('POST', p, b),
      put: (p, b = {}) => c.req('PUT', p, b),
      del: (p) => c.req('DELETE', p),
      login: async (id) => { const r = await c.post('/api/auth/login', { usuario_id: id }); if (r.s !== 200) throw new Error('login falhou'); return c; },
    };
    return c;
  }

  const como = async (chave) => cliente().login(U[chave]);
  const fechar = async () => { await new Promise((ok) => srv.close(ok)); inst.close(); clock.reset(); };
  const enviarFila = () => processarFila(inst.db);
  return { ...inst, base, cliente, como, fechar, enviarFila };
}

export const horas = (n, ref = clock.now()) => new Date(ref.getTime() + n * 3_600_000).toISOString();

export function corpoVaga(over = {}) {
  return {
    unidade_id: UN.SGPES, titulo: 'Vaga de teste', localidade: 'Manaus', quantidade: 1,
    atividades: 'Atividades de teste.', aceita_teletrabalho: false, possui_fc: false,
    conhecimentos: 'Conhecimentos de teste.', habilidades: 'Habilidades de teste.', experiencia: 'Não exigida',
    criterios_analise: 'Critérios de teste.', etapas_previstas: 'Análise e entrevista.', entrevista_prevista: true,
    inicio_inscricoes: horas(-1), fim_inscricoes: horas(48), ...over,
  };
}

export async function criarVagaPublicada(cli, over = {}) {
  const r = await cli.post('/api/vagas', corpoVaga(over));
  if (r.s !== 201) throw new Error(`criar vaga: ${JSON.stringify(r.j)}`);
  const p = await cli.post(`/api/vagas/${r.j.id}/publicar`);
  if (p.s !== 200) throw new Error(`publicar: ${JSON.stringify(p.j)}`);
  return r.j.id;
}

export const corpoInscricao = (over = {}) => ({
  resumo_profissional: 'Resumo.', conhecimentos_experiencias: 'Conhecimentos.', interesse: 'Interesse.',
  ciente_condicoes: true, ciente_privacidade: true, ...over,
});

export async function inscrever(cli, vagaId) {
  const r = await cli.post(`/api/vagas/${vagaId}/candidaturas`, corpoInscricao());
  if (r.s !== 201) throw new Error(`inscrever: ${JSON.stringify(r.j)}`);
  return r.j;
}

/** Avança o relógio para depois do fim das inscrições (vaga passa a "Em seleção"). */
export const passarPrazo = (vagaFimIso) => clock.set(new Date(new Date(vagaFimIso).getTime() + 60_000).toISOString());
