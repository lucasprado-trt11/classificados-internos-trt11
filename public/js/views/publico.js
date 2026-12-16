// Telas do servidor/candidato: mural, detalhe da vaga, inscrição, minhas candidaturas, detalhe da candidatura.
import { api } from '../api.js';
import {
  html, raw, $, $$, montar, dataHora, dataCurta, aviso, erroDe, mostrarErros, limparErros, opcoes, selo, vazio, pagina, sn,
  confirmarAcao, pedirMotivo,
} from '../ui.js';
import { estado, ehResponsavel, rotuloVaga, rotuloCand, rotuloEntrevista } from '../estado.js';
import { anuncio } from '../anuncio.js';

// ---------- 1. Mural de vagas ----------
export async function mural(raiz, _p, q) {
  const f = { q: '', unidade: '', localidade: '', teletrabalho: '', fc: '', situacao: 'abertas', ...q };
  const pagina_ = async () => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    const { vagas } = await api.get(`/vagas?${qs}`);
    $('#lista-vagas').innerHTML = (vagas.length ? html`<ul class="cartoes" aria-label="Oportunidades">${vagas.map((v) => html`<li class="cartao">
      <div class="cartao-topo"><h2><a href="#/vagas/${v.id}">${v.titulo}</a></h2>${selo(v.situacao, v.situacao_rotulo)}</div>
      <p class="muted">${v.unidade_sigla} · ${v.localidade || '—'} · ${v.quantidade} oportunidade${v.quantidade > 1 ? 's' : ''}</p>
      <ul class="etiquetas">
        <li>Teletrabalho: ${v.aceita_teletrabalho === 1 ? `sim (${v.modalidade_teletrabalho})` : 'não'}</li>
        <li>FC: ${v.possui_fc === 1 ? `${v.fc_codigo || 'sim'}` : 'não'}</li>
        <li>Inscrições até ${dataHora(v.fim_inscricoes)}</li>
        ${v.minha_candidatura ? html`<li class="etq-dest">Você se inscreveu</li>` : ''}
      </ul></li>`)}</ul>` : vazio('Nenhuma oportunidade encontrada com estes filtros.')).s;
    $('#contagem').textContent = `${vagas.length} resultado${vagas.length === 1 ? '' : 's'}`;
  };
  montar(raiz, pagina('Mural de oportunidades', html`
    <form class="filtros" id="filtros" role="search" aria-label="Buscar e filtrar oportunidades">
      <div class="campo campo-largo"><label for="f-q">Buscar</label><input id="f-q" name="q" type="search" value="${f.q}" placeholder="Título, atividades, conhecimentos…"></div>
      <div class="campo"><label for="f-un">Unidade</label><select id="f-un" name="unidade">${opcoes(estado.ref.unidades, f.unidade, { vazio: 'Todas', rotulo: (u) => u.sigla })}</select></div>
      <div class="campo"><label for="f-loc">Localidade</label><input id="f-loc" name="localidade" value="${f.localidade}"></div>
      <div class="campo"><label for="f-tt">Teletrabalho</label><select id="f-tt" name="teletrabalho"><option value="">Indiferente</option><option value="sim" ${f.teletrabalho === 'sim' ? raw('selected') : ''}>Aceita</option><option value="nao" ${f.teletrabalho === 'nao' ? raw('selected') : ''}>Não aceita</option></select></div>
      <div class="campo"><label for="f-fc">Função comissionada</label><select id="f-fc" name="fc"><option value="">Indiferente</option><option value="sim" ${f.fc === 'sim' ? raw('selected') : ''}>Com FC</option><option value="nao" ${f.fc === 'nao' ? raw('selected') : ''}>Sem FC</option></select></div>
      <div class="campo"><label for="f-sit">Situação</label><select id="f-sit" name="situacao">
        <option value="abertas" ${f.situacao === 'abertas' ? raw('selected') : ''}>Abertas / a iniciar</option>
        <option value="em_andamento" ${f.situacao === 'em_andamento' ? raw('selected') : ''}>Em seleção / formalização</option>
        <option value="encerradas" ${f.situacao === 'encerradas' ? raw('selected') : ''}>Encerradas</option>
        <option value="todas" ${f.situacao === 'todas' ? raw('selected') : ''}>Todas</option></select></div>
      <div class="acoes"><button class="btn btn-pri" type="submit">Buscar</button><button class="btn btn-sec" type="button" id="limpar">Limpar</button></div>
    </form>
    <p id="contagem" class="muted" aria-live="polite"></p><div id="lista-vagas"></div>`));
  const form = $('#filtros');
  const ler = () => { for (const [k, v] of new FormData(form).entries()) f[k] = v; };
  form.addEventListener('submit', (e) => { e.preventDefault(); ler(); pagina_().catch((er) => aviso(erroDe(er), 'erro')); });
  $$('select', form).forEach((s) => s.addEventListener('change', () => { ler(); pagina_(); }));
  $('#limpar').addEventListener('click', () => { location.hash = '#/'; location.reload(); });
  await pagina_();
}

// ---------- 2. Detalhe da vaga (+ painel de gestão) ----------
export async function detalheVaga(raiz, { id }) {
  const d = await api.get(`/vagas/${id}`);
  const v = d.vaga;
  const abertas = v.situacao === 'inscricoes_abertas';
  const podeInscrever = abertas && !d.minha_candidatura && !d.pode_gerenciar && !d.pode_ver_candidaturas && v.responsavel_id !== estado.me.id && v.substituto_id !== estado.me.id;
  const acoes = html`<div class="acoes acoes-anuncio">
    ${podeInscrever ? html`<a class="btn btn-pri" href="#/vagas/${v.id}/inscrever">Inscrever-me</a>` : ''}
    ${d.minha_candidatura ? html`<a class="btn btn-pri" href="#/candidaturas/${d.minha_candidatura.id}">Ver minha candidatura (${d.minha_candidatura.protocolo})</a>` : ''}
    ${v.status !== 'rascunho' ? html`<a class="btn btn-sec" href="#/vagas/${v.id}/duvidas">Enviar dúvida</a>` : ''}
    ${!podeInscrever && !d.minha_candidatura && v.status !== 'rascunho' ? html`<span class="muted">${abertas ? 'Responsáveis e avaliadores da vaga não se inscrevem nela.' : `Inscrições não abertas (${v.situacao_rotulo}).`}</span>` : ''}</div>`;

  const painel = d.pode_gerenciar || d.pode_moderar ? painelGestao(d) : html``;
  const esclar = d.esclarecimentos.length ? html`<section class="painel" aria-labelledby="esc-t"><h2 id="esc-t">Esclarecimentos gerais</h2>
    <p class="muted">Respostas impessoais publicadas pela unidade. Não identificam quem perguntou.</p>
    <ul class="lista-simples">${d.esclarecimentos.map((e) => html`<li><p class="texto">${e.texto}</p><span class="muted">Publicado em ${dataHora(e.respondida_em)}</span></li>`)}</ul></section>` : html``;

  montar(raiz, pagina(v.titulo || 'Vaga', html`<p>${selo(v.situacao, v.situacao_rotulo)} ${v.motivo_desfecho && ['encerrada', 'cancelada'].includes(v.status) ? html`<span class="muted">Motivo: ${v.motivo_desfecho}</span>` : ''}</p>
    ${painel}${anuncio(v, { acoes })}${esclar}`, { voltar: { href: ehResponsavel() && d.pode_gerenciar ? '#/unidade' : '#/', rotulo: ehResponsavel() && d.pode_gerenciar ? 'Minhas vagas' : 'Mural' } }));
  ligarGestao(raiz, d);
}

function painelGestao(d) {
  const v = d.vaga; const c = d.contagem || { total: 0, validas: 0, porStatus: {} };
  const sit = v.situacao;
  const b = (acao, rotulo, cls = 'btn-sec') => html`<button class="btn ${cls}" data-acao="${acao}" type="button">${rotulo}</button>`;
  const botoes = [];
  if (d.pode_gerenciar) {
    if (v.status === 'rascunho') botoes.push(html`<a class="btn btn-sec" href="#/unidade/${v.id}/editar">Editar e publicar</a>`, b('excluir', 'Excluir rascunho', 'btn-perigo'));
    else {
      if (!['preenchida', 'encerrada', 'cancelada'].includes(v.status)) botoes.push(html`<a class="btn btn-sec" href="#/unidade/${v.id}/editar">Editar anúncio</a>`);
      if (sit === 'inscricoes_abertas') botoes.push(b('fechar-inscricoes', 'Encerrar inscrições agora'));
      if (sit === 'em_selecao') botoes.push(b('formalizar', 'Iniciar formalização', 'btn-pri'), b('reabrir', 'Reabrir inscrições'));
      if (sit === 'em_formalizacao') botoes.push(b('preencher', 'Registrar preenchimento', 'btn-pri'));
      if (['inscricoes_abertas', 'em_selecao', 'em_formalizacao'].includes(sit)) botoes.push(b('encerrar', 'Encerrar sem preenchimento', 'btn-perigo'));
      if (sit === 'encerrada') botoes.push(b('reabrir', 'Reabrir'));
    }
  }
  if ((d.pode_gerenciar || d.pode_moderar) && ['aguardando_inicio', 'inscricoes_abertas', 'em_selecao', 'em_formalizacao'].includes(sit)) botoes.push(b('cancelar', d.pode_gerenciar ? 'Cancelar vaga' : 'Cancelar (moderação)', 'btn-perigo'));
  return html`<section class="painel painel-gestao" aria-labelledby="g-t"><h2 id="g-t">Gestão da vaga</h2>
    ${d.pode_ver_candidaturas ? html`<dl class="metricas">
      <div><dt>Inscrições válidas</dt><dd>${c.validas}</dd></div><div><dt>Selecionados</dt><dd>${d.selecionados ?? 0}</dd></div>
      <div><dt>Preenchidas / oportunidades</dt><dd>${v.qtd_preenchida} / ${v.quantidade}</dd></div></dl>` : ''}
    <p class="muted">Responsável: ${v.responsavel_nome || '—'}${v.substituto_nome ? ` · Substituto: ${v.substituto_nome}` : ''}${d.avaliadores?.length ? ` · Avaliadores: ${d.avaliadores.map((a) => a.nome).join(', ')}` : ''}</p>
    <div class="acoes">${d.pode_ver_candidaturas ? html`<a class="btn btn-sec" href="#/vagas/${v.id}/candidatos">Candidatos</a>` : ''}
      ${d.pode_gerenciar ? html`<a class="btn btn-sec" href="#/vagas/${v.id}/duvidas">Dúvidas recebidas</a>` : ''}${botoes}</div></section>`;
}

function ligarGestao(raiz, d) {
  const v = d.vaga;
  const recarregar = () => detalheVaga(raiz, { id: v.id });
  const acao = async (nome, fn) => { try { await fn(); aviso('Operação concluída.'); await recarregar(); } catch (e) { aviso(erroDe(e), 'erro'); } };
  const mapa = {
    excluir: async () => { if (await confirmarAcao('Excluir rascunho', 'O rascunho nunca publicado será excluído definitivamente.', 'Excluir', true)) { try { await api.del(`/vagas/${v.id}`); location.hash = '#/unidade'; } catch (e) { aviso(erroDe(e), 'erro'); } } },
    'fechar-inscricoes': async () => { if (await confirmarAcao('Encerrar inscrições', 'O prazo será encerrado agora e a vaga passa a "Em seleção". Os inscritos serão avisados da alteração do prazo.', 'Encerrar inscrições')) await acao('fechar', () => api.put(`/vagas/${v.id}`, { fim_inscricoes: new Date().toISOString() })); },
    formalizar: async () => { if (await confirmarAcao('Iniciar formalização', 'Indica que há seleção realizada e efetivação pendente. As providências administrativas ocorrem fora da aplicação.', 'Iniciar')) await acao('formalizar', () => api.post(`/vagas/${v.id}/formalizacao`)); },
    preencher: async () => {
      const max = (d.selecionados ?? 0) - v.qtd_preenchida;
      await dialogoPreenchimento(v, max, recarregar);
    },
    encerrar: async () => { await pedirMotivo('Encerrar sem preenchimento', 'Todas as candidaturas ativas receberão o desfecho "Não selecionado" com comunicação individual. Entrevistas futuras serão canceladas.', 'Encerrar', async (dd) => { await api.post(`/vagas/${v.id}/encerrar`, { motivo: dd.motivo }); }) && recarregar(); },
    cancelar: async () => { await pedirMotivo('Cancelar vaga', 'Os inscritos serão comunicados do cancelamento e do motivo; entrevistas futuras serão canceladas.', 'Cancelar vaga', async (dd) => { await api.post(`/vagas/${v.id}/cancelar`, { motivo: dd.motivo }); }) && recarregar(); },
    reabrir: async () => {
      const exigeFim = v.situacao === 'em_selecao';
      await pedirMotivo('Reabrir', 'A reabertura registra o motivo e notifica os envolvidos.', 'Reabrir', async (dd) => { await api.post(`/vagas/${v.id}/reabrir`, { motivo: dd.motivo, novo_fim: dd.novo_fim ? new Date(`${dd.novo_fim}:00-04:00`).toISOString() : undefined }); },
        html`<div class="campo"><label for="dlg-nf">Novo fim das inscrições (horário de Manaus) ${exigeFim ? raw('<span class="obrig" aria-hidden="true">*</span>') : ''}</label><input id="dlg-nf" name="novo_fim" type="datetime-local" ${exigeFim ? raw('required') : ''}></div>`) && recarregar();
    },
  };
  $$('[data-acao]', raiz).forEach((b) => b.addEventListener('click', () => mapa[b.dataset.acao]()));
}

async function dialogoPreenchimento(v, max, recarregar) {
  const { dialogo } = await import('../ui.js');
  const r = await dialogo({
    titulo: 'Registrar preenchimento', confirmar: 'Confirmar preenchimento',
    corpo: html`<p>Informe quantas oportunidades tiveram a <strong>efetivação concluída</strong>. Preenchimento parcial não encerra as oportunidades restantes. Selecionados ainda não preenchidos: ${max}.</p>
      <div class="campo"><label for="dlg-q">Quantidade efetivada</label><input id="dlg-q" name="quantidade" type="number" min="1" max="${Math.max(max, 1)}" value="1" required></div>
      <div class="campo campo-check"><input id="dlg-c" type="checkbox" name="confirmo_efetivacao"><label for="dlg-c">Confirmo que as providências administrativas necessárias à efetivação foram concluídas.</label></div>`,
    aoEnviar: async (dd) => { await api.post(`/vagas/${v.id}/preenchimento`, { quantidade: Number(dd.quantidade), confirmo_efetivacao: dd.confirmo_efetivacao === true }); },
  });
  if (r) { aviso('Preenchimento registrado.'); recarregar(); }
}

// ---------- 3. Inscrição ----------
export async function inscricao(raiz, { id }) {
  const d = await api.get(`/vagas/${id}`);
  const v = d.vaga; const me = estado.me;
  if (v.situacao !== 'inscricoes_abertas' || d.minha_candidatura) { location.hash = `#/vagas/${id}`; return; }
  const un = estado.ref.unidades.find((u) => u.id === me.unidade_id);
  montar(raiz, pagina(`Inscrição: ${v.titulo}`, html`
    <section class="painel" aria-labelledby="cond-t"><h2 id="cond-t">Condições essenciais</h2>
      <ul class="lista-simples">
        <li><strong>Unidade/local:</strong> ${v.unidade_sigla} · ${v.localidade}</li>
        <li><strong>Teletrabalho:</strong> ${sn(v.aceita_teletrabalho)}${v.aceita_teletrabalho === 1 ? ` (${v.modalidade_teletrabalho}) — não é concessão automática` : ''}</li>
        <li><strong>Função comissionada:</strong> ${sn(v.possui_fc)}${v.possui_fc === 1 ? ' — depende de designação formal; não é garantida' : ''}</li>
        <li><strong>Inscrições até:</strong> ${dataHora(v.fim_inscricoes)}</li>
        <li><strong>Critérios:</strong> ${v.criterios_analise}</li>
        ${v.requisitos_eliminatorios ? html`<li><strong>Requisitos eliminatórios:</strong> ${v.requisitos_eliminatorios}</li>` : ''}
      </ul><p><a href="#/vagas/${v.id}">Ver anúncio completo</a></p></section>
    <form id="form-inscricao" class="formulario" novalidate>
      <fieldset><legend>Seus dados institucionais</legend>
        <p class="muted">Obtidos do cadastro institucional; não editáveis aqui.</p>
        <dl class="resumo-vaga"><div><dt>Nome</dt><dd>${me.nome}</dd></div><div><dt>Matrícula</dt><dd>${me.matricula}</dd></div><div><dt>E-mail</dt><dd>${me.email}</dd></div>
          <div><dt>Unidade atual</dt><dd>${un?.sigla || '—'}</dd></div><div><dt>Cargo/especialidade</dt><dd>${me.cargo || '—'}</dd></div></dl></fieldset>
      <div class="campo"><label for="resumo">Resumo profissional <span class="obrig" aria-hidden="true">*</span></label>
        <textarea id="resumo" name="resumo_profissional" rows="3" maxlength="1000" required aria-describedby="dica-resumo"></textarea><p class="dica" id="dica-resumo">Texto curto. Informe apenas o que for relevante para esta oportunidade (até 1000 caracteres).</p></div>
      <div class="campo"><label for="conh">Conhecimentos e experiências relacionados às atividades <span class="obrig" aria-hidden="true">*</span></label>
        <textarea id="conh" name="conhecimentos_experiencias" rows="5" maxlength="3000" required></textarea></div>
      <div class="campo"><label for="int">Apresentação de interesse <span class="obrig" aria-hidden="true">*</span></label>
        <textarea id="int" name="interesse" rows="3" maxlength="1000" required></textarea></div>
      <div class="campo campo-check"><input id="c1" type="checkbox" name="ciente_condicoes" required><label for="c1">Estou ciente das condições da oportunidade (atividades, teletrabalho, função comissionada, critérios e prazos) e de que a inscrição e a seleção não substituem autorizações nem atos administrativos aplicáveis.</label></div>
      <div class="campo campo-check"><input id="c2" type="checkbox" name="ciente_privacidade" required><label for="c2">Li o aviso de privacidade: meus dados serão tratados para fins desta seleção interna. <span class="muted">(Texto, base legal e prazo de guarda a definir institucionalmente — PRD §16.1.)</span></label></div>
      <div class="acoes"><button class="btn btn-pri" type="submit" id="enviar">Concluir inscrição</button><a class="btn btn-sec" href="#/vagas/${v.id}">Cancelar</a></div>
    </form>`, { voltar: { href: `#/vagas/${v.id}`, rotulo: 'Voltar ao anúncio' } }));
  const form = $('#form-inscricao');
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); limparErros(form);
    const btn = $('#enviar'); btn.disabled = true; // evita duplo clique; o servidor também garante unicidade
    try {
      const corpo = Object.fromEntries(new FormData(form).entries());
      corpo.ciente_condicoes = $('#c1').checked; corpo.ciente_privacidade = $('#c2').checked;
      const r = await api.post(`/vagas/${id}/candidaturas`, corpo);
      montar(raiz, pagina('Inscrição concluída', html`<section class="painel painel-ok" role="status"><p>Sua inscrição foi registrada.</p>
        <p class="protocolo">Protocolo <strong>${r.protocolo}</strong></p><p>Você receberá o comprovante por e-mail e pode acompanhar a situação em <em>Minhas candidaturas</em>.</p>
        <div class="acoes"><a class="btn btn-pri" href="#/candidaturas/${r.id}">Acompanhar candidatura</a><a class="btn btn-sec" href="#/">Voltar ao mural</a></div></section>${pesquisaSatisfacao()}`));
      ligarSatisfacao(raiz);
    } catch (err) {
      btn.disabled = false; mostrarErros(form, err.info?.campos || {}, erroDe(err));
    }
  });
}

const pesquisaSatisfacao = () => html`<section class="painel" aria-labelledby="sat-t" id="sat"><h2 id="sat-t">Como foi usar a ferramenta?</h2>
  <div role="group" aria-label="Nota de 1 a 5" class="acoes">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" class="btn btn-sec" data-nota="${n}">${n}</button>`)}</div>
  <p class="dica">1 = muito difícil · 5 = muito fácil. A resposta é anônima.</p></section>`;
function ligarSatisfacao(raiz) {
  $$('[data-nota]', raiz).forEach((b) => b.addEventListener('click', async () => {
    try { await api.post('/satisfacao', { nota: Number(b.dataset.nota) }); $('#sat').innerHTML = '<p role="status">Obrigado pela avaliação!</p>'; } catch (e) { aviso(erroDe(e), 'erro'); }
  }));
}

// ---------- 4. Minhas candidaturas ----------
export async function minhasCandidaturas(raiz) {
  const { candidaturas } = await api.get('/candidaturas/minhas');
  montar(raiz, pagina('Minhas candidaturas', candidaturas.length ? html`<div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Candidaturas do servidor</caption>
    <thead><tr><th scope="col">Protocolo</th><th scope="col">Oportunidade</th><th scope="col">Situação da candidatura</th><th scope="col">Próxima entrevista</th><th scope="col">Inscrito em</th></tr></thead>
    <tbody>${candidaturas.map((c) => html`<tr><td><a href="#/candidaturas/${c.id}">${c.protocolo}</a></td><td>${c.titulo}<br><span class="muted">${c.unidade_sigla}</span></td>
      <td>${selo(c.status, c.status_rotulo)}</td><td>${c.proxima_entrevista ? dataHora(c.proxima_entrevista) : '—'}</td><td>${dataCurta(c.criada_em)}</td></tr>`)}</tbody></table></div>`
    : vazio('Você ainda não se inscreveu em nenhuma oportunidade. Consulte o mural.')));
}

// Remove saudação, link e rodapé do corpo do e-mail, mantendo o conteúdo da comunicação.
const textoMsg = (corpo) => corpo.split('\n\n').slice(1, -1).filter((p) => !p.startsWith('Mais detalhes')).join('\n\n');

// ---------- 5. Detalhe da candidatura (visão do candidato) ----------
export async function detalheCandidatura(raiz, { id }) {
  const d = await api.get(`/candidaturas/${id}`);
  if (d.papel !== 'candidato') { location.replace(`#/vagas/${d.vaga.id}/candidatos/${id}`); return; }
  const c = d.candidatura; const v = d.vaga;
  const ativa = !['nao_selecionado', 'desistencia', 'encerrada_cancelamento'].includes(c.status);
  montar(raiz, pagina(`Candidatura ${c.protocolo}`, html`
    <section class="painel"><p>${selo(c.status, c.status_rotulo)} <span class="muted">Oportunidade: <a href="#/vagas/${v.id}">${v.titulo}</a> (${v.unidade_sigla}) · ${v.situacao_rotulo}</span></p>
      ${c.status === 'selecionado' ? html`<p class="nota-aviso">Você foi selecionado(a). A efetivação depende das providências administrativas aplicáveis; a seleção não garante, por si só, a movimentação ou a função.</p>` : ''}
      ${ativa ? html`<div class="acoes"><button class="btn btn-perigo" id="desistir" type="button">Desistir da candidatura</button></div>` : ''}</section>
    <section class="painel" aria-labelledby="ent-t"><h2 id="ent-t">Entrevistas</h2>${d.entrevistas.length ? html`<ul class="lista-simples">${d.entrevistas.map((e) => html`<li>
      <strong>${dataHora(e.inicio)}</strong> · ${e.duracao_min} min · ${e.modalidade} · ${selo(e.status, rotuloEntrevista(e.status))}<br>
      <span class="muted">Local/link: ${e.local_ou_link}${e.orientacoes ? ` · Orientações: ${e.orientacoes}` : ''}</span><br>
      ${['proposta'].includes(e.status) ? html`<button class="btn btn-pri btn-peq" data-conf="${e.id}">Confirmar presença</button> ` : ''}
      ${['proposta', 'confirmada'].includes(e.status) ? html`<button class="btn btn-sec btn-peq" data-reag="${e.id}">Solicitar reagendamento</button>` : ''}
      ${e.status === 'reagendamento_solicitado' ? html`<span class="muted">Reagendamento solicitado. Aguarde nova proposta.</span>` : ''}</li>`)}</ul>` : vazio('Nenhuma entrevista proposta.')}</section>
    <section class="painel" aria-labelledby="hist-t"><h2 id="hist-t">Histórico</h2><ol class="linha-tempo">${d.eventos.map((e) => html`<li><time>${dataHora(e.ts)}</time> ${e.descricao}</li>`)}</ol></section>
    <section class="painel" aria-labelledby="com-t"><h2 id="com-t">Comunicações</h2>
      <p class="muted">Histórico das mensagens enviadas a você. Ele permanece aqui mesmo que o e-mail falhe.</p>
      ${d.comunicacoes.length ? html`<ul class="lista-simples">${d.comunicacoes.map((m) => html`<li><strong>${m.assunto}</strong> <span class="muted">${dataHora(m.criada_em)} · e-mail: ${m.status === 'enviado' ? 'aceito pelo serviço' : m.status === 'descartado' ? 'não enviado' : m.status === 'pendente' ? 'na fila' : 'com falha'}</span><p class="texto">${textoMsg(m.corpo)}</p></li>`)}</ul>` : vazio('Sem comunicações.')}</section>
    <section class="painel" aria-labelledby="dados-t"><h2 id="dados-t">O que você informou</h2>
      <h3>Resumo profissional</h3><p class="texto">${c.resumo_profissional}</p><h3>Conhecimentos e experiências</h3><p class="texto">${c.conhecimentos_experiencias}</p><h3>Interesse</h3><p class="texto">${c.interesse}</p></section>`,
  { voltar: { href: '#/candidaturas', rotulo: 'Minhas candidaturas' } }));
  const recarregar = () => detalheCandidatura(raiz, { id });
  $('#desistir')?.addEventListener('click', async () => {
    if (await confirmarAcao('Desistir da candidatura', 'A desistência é registrada e confirmada por mensagem. Você não poderá se inscrever novamente nesta oportunidade.', 'Desistir', true)) {
      try { await api.post(`/candidaturas/${id}/desistir`); aviso('Desistência registrada.'); recarregar(); } catch (e) { aviso(erroDe(e), 'erro'); }
    }
  });
  $$('[data-conf]', raiz).forEach((b) => b.addEventListener('click', async () => { try { await api.post(`/entrevistas/${b.dataset.conf}/confirmar`); aviso('Entrevista confirmada.'); recarregar(); } catch (e) { aviso(erroDe(e), 'erro'); } }));
  $$('[data-reag]', raiz).forEach((b) => b.addEventListener('click', async () => {
    await pedirMotivo('Solicitar reagendamento', 'Explique brevemente o motivo. A unidade proporá novo horário.', 'Solicitar', async (dd) => { await api.post(`/entrevistas/${b.dataset.reag}/reagendar`, { motivo: dd.motivo }); }) && (aviso('Reagendamento solicitado.'), recarregar());
  }));
}

export { rotuloVaga, rotuloCand };
