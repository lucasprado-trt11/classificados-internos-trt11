import { api } from './api.js';
import { html, $, $$, montar, aviso, erroDe } from './ui.js';
import { estado, ehResponsavel, ehGestao } from './estado.js';
import { mural, detalheVaga, inscricao, minhasCandidaturas, detalheCandidatura } from './views/publico.js';
import { minhasVagas, editor, candidatos, analise, entrevistas, duvidas } from './views/unidade.js';
import { admin, indicadores } from './views/admin.js';

const raiz = $('#conteudo');

// Tabela de rotas: [padrão, visão, exige perfil?]
const ROTAS = [
  [/^\/$/, mural],
  [/^\/vagas\/(\d+)$/, detalheVaga, ['id']],
  [/^\/vagas\/(\d+)\/inscrever$/, inscricao, ['id']],
  [/^\/vagas\/(\d+)\/duvidas$/, duvidas, ['id']],
  [/^\/vagas\/(\d+)\/candidatos$/, candidatos, ['id']],
  [/^\/vagas\/(\d+)\/candidatos\/(\d+)$/, analise, ['id', 'cid']],
  [/^\/candidaturas$/, minhasCandidaturas],
  [/^\/candidaturas\/(\d+)$/, detalheCandidatura, ['id']],
  [/^\/unidade$/, minhasVagas],
  [/^\/unidade\/nova$/, editor],
  [/^\/unidade\/(\d+)\/editar$/, editor, ['id']],
  [/^\/entrevistas$/, entrevistas],
  [/^\/indicadores$/, indicadores],
  [/^\/admin$/, admin],
];

function cabecalho() {
  const me = estado.me;
  const ativo = location.hash.slice(1).split('?')[0] || '/';
  const item = (href, rot, casa) => html`<li><a href="#${href}" ${casa(ativo) ? html`aria-current="page"` : ''}>${rot}</a></li>`;
  const nav = me ? html`<nav aria-label="Principal"><ul>
      ${item('/', 'Mural', (a) => a === '/' || /^\/vagas\/\d+$/.test(a))}
      ${item('/candidaturas', 'Minhas candidaturas', (a) => a.startsWith('/candidaturas'))}
      ${ehResponsavel() || me.avaliador ? item('/unidade', 'Minhas vagas', (a) => a.startsWith('/unidade') || /candidatos|duvidas/.test(a)) : ''}
      ${ehResponsavel() || me.avaliador ? item('/entrevistas', 'Entrevistas', (a) => a === '/entrevistas') : ''}
      ${ehResponsavel() || ehGestao() ? item('/indicadores', 'Indicadores', (a) => a === '/indicadores') : ''}
      ${ehGestao() ? item('/admin', 'Administração', (a) => a === '/admin') : ''}
    </ul></nav>
    <div class="usuario"><span>${me.nome}</span><button class="btn btn-sec btn-peq" id="sair" type="button">Sair</button></div>` : html``;
  montar($('#cabecalho'), html`<div class="cabecalho-int"><a class="marca" href="#/"><span class="marca-sigla">TRT11</span> Classificados Internos</a>${nav}</div>`);
  $('#sair')?.addEventListener('click', async () => { await api.post('/auth/logout'); estado.me = null; location.hash = '#/login'; });
}

async function telaLogin() {
  estado.me = null; cabecalho();
  let personas = [];
  try { personas = (await api.get('/auth/personas')).personas; } catch { /* modo de autenticação institucional */ }
  montar(raiz, html`<section class="painel login" aria-labelledby="lg-t"><h1 id="lg-t">Entrar</h1>
    <p>Acesso restrito a servidores do TRT11. Neste protótipo, a autenticação institucional é <strong>simulada</strong>: escolha um perfil fictício para navegar.</p>
    ${personas.length ? html`<ul class="personas">${personas.map((p) => html`<li><button class="btn btn-sec persona" data-id="${p.id}" type="button"><strong>${p.nome}</strong><span>${p.cargo || ''}${p.unidade ? ` · ${p.unidade}` : ''}</span><span class="muted">${p.papeis.join(' · ')}</span></button></li>`)}</ul>`
      : html`<p>Autenticação institucional não disponível neste ambiente.</p>`}</section>`);
  $$('.persona', raiz).forEach((b) => b.addEventListener('click', async () => {
    try { await api.post('/auth/login', { usuario_id: Number(b.dataset.id) }); await carregarSessao(); location.hash = '#/'; } catch (e) { aviso(erroDe(e), 'erro'); }
  }));
}

async function carregarSessao() {
  const [{ usuario }, ref] = await Promise.all([api.get('/me'), api.get('/ref')]);
  estado.me = usuario; estado.ref = ref;
}

async function rotear() {
  const caminhoCompleto = location.hash.slice(1) || '/';
  const [caminho, qs = ''] = caminhoCompleto.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs).entries());
  if (caminho === '/login') return telaLogin();
  if (!estado.me) {
    try { await carregarSessao(); } catch { location.hash = '#/login'; return; }
  }
  cabecalho();
  for (const [re, visao, nomes = []] of ROTAS) {
    const m = caminho.match(re);
    if (!m) continue;
    const params = Object.fromEntries(nomes.map((n, i) => [n, m[i + 1]]));
    raiz.setAttribute('aria-busy', 'true');
    try {
      await visao(raiz, params, query);
      raiz.removeAttribute('aria-busy');
      raiz.focus({ preventScroll: true });
      if (!caminho.endsWith('/editar') && caminho !== '/unidade/nova') window.scrollTo(0, 0);
    } catch (e) {
      raiz.removeAttribute('aria-busy');
      if (e.status === 401) { estado.me = null; location.hash = '#/login'; return; }
      montar(raiz, html`<section class="painel painel-alerta" role="alert"><h1>Não foi possível exibir esta página</h1><p>${erroDe(e)}</p><p><a href="#/">Voltar ao mural</a></p></section>`);
    }
    return;
  }
  montar(raiz, html`<section class="painel"><h1>Página não encontrada</h1><p><a href="#/">Voltar ao mural</a></p></section>`);
}

window.addEventListener('hashchange', rotear);
rotear();
