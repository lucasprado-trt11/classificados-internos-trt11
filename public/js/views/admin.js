// Tela 12 (Administração) e indicadores.
import { api } from '../api.js';
import {
  html, raw, $, $$, montar, dataHora, aviso, erroDe, mostrarErros, limparErros, opcoes, selo, vazio, pagina, confirmarAcao,
} from '../ui.js';
import { estado } from '../estado.js';

const ABAS = [
  ['permissoes', 'Permissões', (p) => p.gestor], ['tabelas', 'Tabelas', (p) => p.gestor], ['parametros', 'Parâmetros', () => true],
  ['emails', 'Fila de e-mails', (p) => p.admin], ['auditoria', 'Auditoria', () => true],
];

export async function admin(raiz, _p, q) {
  const painel = await api.get('/admin/painel');
  const abas = ABAS.filter(([, , ok]) => ok(painel.perfis));
  const aba = abas.some(([k]) => k === q.aba) ? q.aba : abas[0][0];
  const conteudo = html`<nav class="abas" aria-label="Seções da administração"><ul>${abas.map(([k, r]) => html`<li><a href="#/admin?aba=${k}" ${k === aba ? raw('aria-current="page"') : ''}>${r}</a></li>`)}</ul></nav><div id="aba"></div>`;
  montar(raiz, pagina('Administração', conteudo));
  const alvo = $('#aba');
  const recarregar = () => admin(raiz, _p, q);
  if (aba === 'permissoes') await abaPermissoes(alvo, painel, recarregar);
  else if (aba === 'tabelas') abaTabelas(alvo, painel, recarregar);
  else if (aba === 'parametros') abaParametros(alvo, painel, recarregar);
  else if (aba === 'emails') await abaEmails(alvo, recarregar, q);
  else await abaAuditoria(alvo, q);
}

async function abaPermissoes(alvo, p, recarregar) {
  const porUnidade = p.unidades.map((u) => ({ u, resp: p.responsaveis.filter((r) => r.unidade_id === u.id) }));
  alvo.innerHTML = html`
    <section class="painel" aria-labelledby="pr-t"><h2 id="pr-t">Responsáveis por unidade</h2>
      <p class="muted">Quem pode criar e administrar vagas de cada unidade (PRD §5.1). A autenticação, por si só, não autoriza publicar.</p>
      ${porUnidade.map(({ u, resp }) => html`<h3>${u.sigla} <span class="muted">${u.nome}</span></h3>
        ${resp.length ? html`<ul class="lista-simples">${resp.map((r) => html`<li>${r.nome} ${r.ativo ? '' : selo('descartado', 'inativo')} <button class="btn btn-sec btn-peq" data-rev="${r.usuario_id}:${r.unidade_id}">Revogar<span class="so-leitor"> ${r.nome} em ${u.sigla}</span></button></li>`)}</ul>` : vazio('Sem responsáveis cadastrados.')}`)}
      <form id="form-resp" class="formulario linha-form"><div class="campo"><label for="ad-u">Usuário</label><select id="ad-u" name="usuario_id">${opcoes(p.usuarios.filter((x) => x.ativo), '', { rotulo: (x) => x.nome })}</select></div>
        <div class="campo"><label for="ad-un">Unidade</label><select id="ad-un" name="unidade_id">${opcoes(p.unidades, '', { rotulo: (x) => x.sigla })}</select></div>
        <button class="btn btn-pri" type="submit">Conceder vínculo</button></form></section>
    <section class="painel" aria-labelledby="pu-t"><h2 id="pu-t">Usuários (desligamento/reativação)</h2>
      <p class="muted">Desativar encerra as sessões do usuário e interrompe e-mails a ele. Vagas em que seja responsável principal ficam sinalizadas abaixo para reatribuição.</p>
      <div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Usuários</caption><thead><tr><th scope="col">Nome</th><th scope="col">Matrícula</th><th scope="col">Situação</th><th scope="col"><span class="so-leitor">Ação</span></th></tr></thead>
      <tbody>${p.usuarios.map((u) => html`<tr><td>${u.nome}</td><td>${u.matricula}</td><td>${u.ativo ? selo('enviado', 'Ativo') : selo('descartado', 'Inativo')}</td>
        <td>${u.id === estado.me.id ? '' : html`<button class="btn btn-sec btn-peq" data-ativo="${u.id}:${u.ativo ? 0 : 1}">${u.ativo ? 'Desativar' : 'Reativar'}<span class="so-leitor"> ${u.nome}</span></button>`}</td></tr>`)}</tbody></table></div></section>
    ${p.vagas_sem_responsavel_ativo.length ? html`<section class="painel painel-alerta" aria-labelledby="ps-t"><h2 id="ps-t">Vagas sem responsável principal ativo</h2>
      <ul class="lista-simples">${p.vagas_sem_responsavel_ativo.map((v) => html`<li><a href="#/vagas/${v.id}">${v.titulo || `Vaga ${v.id}`}</a> (${v.sigla}) — reatribuir a
        <select data-vaga="${v.id}" aria-label="Novo responsável da vaga ${v.titulo}">${opcoes(p.responsaveis.filter((r) => r.sigla === v.sigla && r.ativo).map((r) => ({ id: r.usuario_id, nome: r.nome })), '', { vazio: 'Selecione' })}</select>
        <button class="btn btn-sec btn-peq" data-reatribuir="${v.id}">Reatribuir</button></li>`)}</ul></section>` : ''}`.s;
  const falha = (e) => aviso(erroDe(e), 'erro');
  $('#form-resp').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    try { await api.post('/admin/responsaveis', { usuario_id: Number(f.usuario_id.value), unidade_id: Number(f.unidade_id.value) }); aviso('Vínculo concedido.'); recarregar(); } catch (er) { falha(er); }
  });
  $$('[data-rev]', alvo).forEach((b) => b.addEventListener('click', async () => {
    const [u, un] = b.dataset.rev.split(':');
    if (await confirmarAcao('Revogar vínculo', 'O usuário perde imediatamente a autoridade de administrar vagas desta unidade.', 'Revogar', true)) { try { await api.del(`/admin/responsaveis/${u}/${un}`); aviso('Vínculo revogado.'); recarregar(); } catch (er) { falha(er); } }
  }));
  $$('[data-ativo]', alvo).forEach((b) => b.addEventListener('click', async () => {
    const [u, a] = b.dataset.ativo.split(':');
    if (await confirmarAcao(a === '1' ? 'Reativar usuário' : 'Desativar usuário', a === '1' ? 'O usuário poderá entrar novamente.' : 'As sessões serão encerradas e o usuário não poderá entrar.', a === '1' ? 'Reativar' : 'Desativar', a !== '1')) {
      try { await api.post(`/admin/usuarios/${u}/ativo`, { ativo: a === '1' }); aviso('Situação atualizada.'); recarregar(); } catch (er) { falha(er); }
    }
  }));
  $$('[data-reatribuir]', alvo).forEach((b) => b.addEventListener('click', async () => {
    const sel = $(`[data-vaga="${b.dataset.reatribuir}"]`, alvo);
    if (!sel.value) return aviso('Selecione o novo responsável.', 'erro');
    try { await api.post(`/admin/vagas/${b.dataset.reatribuir}/responsavel`, { usuario_id: Number(sel.value) }); aviso('Responsável reatribuído.'); recarregar(); } catch (er) { falha(er); }
  }));
}

function abaTabelas(alvo, p, recarregar) {
  alvo.innerHTML = html`<div class="grade-2">
    <section class="painel" aria-labelledby="tu-t"><h2 id="tu-t">Unidades</h2><ul class="lista-simples">${p.unidades.map((u) => html`<li><strong>${u.sigla}</strong> — ${u.nome}</li>`)}</ul>
      <form id="form-un" class="formulario" novalidate><div class="campo"><label for="un-s">Sigla</label><input id="un-s" name="sigla" maxlength="20"></div>
        <div class="campo"><label for="un-n">Nome</label><input id="un-n" name="nome" maxlength="200"></div><button class="btn btn-pri" type="submit">Adicionar unidade</button></form></section>
    <section class="painel" aria-labelledby="tf-t"><h2 id="tf-t">Níveis de função comissionada</h2>
      <p class="muted">Tabela a ser validada institucionalmente. O MVP não exibe valores remuneratórios.</p><ul class="lista-simples">${p.fc_niveis.map((f) => html`<li><strong>${f.codigo}</strong> ${f.descricao || ''}</li>`)}</ul>
      <form id="form-fc" class="formulario" novalidate><div class="campo"><label for="fc-c">Código</label><input id="fc-c" name="codigo" maxlength="20"></div>
        <div class="campo"><label for="fc-d">Descrição</label><input id="fc-d" name="descricao" maxlength="200"></div><button class="btn btn-pri" type="submit">Adicionar nível</button></form></section></div>`.s;
  const enviar = (sel, caminho, ok) => $(sel).addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target; limparErros(f);
    try { await api.post(caminho, Object.fromEntries(new FormData(f).entries())); aviso(ok); recarregar(); } catch (er) { mostrarErros(f, er.info?.campos || {}, erroDe(er)); }
  });
  enviar('#form-un', '/admin/unidades', 'Unidade adicionada.'); enviar('#form-fc', '/admin/fc-niveis', 'Nível adicionado.');
}

function abaParametros(alvo, p, recarregar) {
  const c = p.configuracoes; const tecnico = p.perfis.admin; const gestor = p.perfis.gestor;
  alvo.innerHTML = html`<form id="form-cfg" class="formulario painel" novalidate><h2>Parâmetros</h2>
    <fieldset ${tecnico ? '' : raw('disabled')}><legend>Técnicos ${tecnico ? '' : html`<span class="muted">(somente administrador técnico)</span>`}</legend>
      <div class="campo"><label for="c-sess">Expiração da sessão por inatividade (minutos)</label><input id="c-sess" name="sessao_ociosa_min" type="number" min="1" value="${c.sessao_ociosa_min}"></div>
      <div class="campo"><label for="c-max">Tentativas máximas de envio de e-mail</label><input id="c-max" name="email_max_tentativas" type="number" min="1" value="${c.email_max_tentativas}"></div>
      <div class="campo"><label for="c-int">Intervalo base entre tentativas (segundos)</label><input id="c-int" name="email_intervalo_retentativa_s" type="number" min="1" value="${c.email_intervalo_retentativa_s}"></div>
      <div class="campo campo-check"><input id="c-sim" type="checkbox" name="email_simular_falha" ${c.email_simular_falha === '1' ? raw('checked') : ''}><label for="c-sim">Simular falha do serviço de e-mail (para testar retentativas e tratamento de falhas)</label></div></fieldset>
    <fieldset ${gestor ? '' : raw('disabled')}><legend>Funcionais ${gestor ? '' : html`<span class="muted">(somente gestor funcional)</span>`}</legend>
      <div class="campo"><label for="c-ret">Prazo de retenção dos dados (meses)</label><input id="c-ret" name="retencao_meses" value="${c.retencao_meses}" aria-describedby="c-ret-d"><p class="dica" id="c-ret-d">A definir institucionalmente antes da produção (PRD §16.1). No protótipo é apenas registrado — nenhuma rotina de expurgo é executada.</p></div></fieldset>
    <button class="btn btn-pri" type="submit">Salvar parâmetros</button></form>`.s;
  const f = $('#form-cfg');
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); limparErros(f);
    const corpo = {};
    if (tecnico) { corpo.sessao_ociosa_min = f.sessao_ociosa_min.value; corpo.email_max_tentativas = f.email_max_tentativas.value; corpo.email_intervalo_retentativa_s = f.email_intervalo_retentativa_s.value; corpo.email_simular_falha = f.email_simular_falha.checked ? '1' : '0'; }
    if (gestor) corpo.retencao_meses = f.retencao_meses.value;
    try { await api.put('/admin/configuracoes', corpo); aviso('Parâmetros salvos.'); recarregar(); } catch (er) { mostrarErros(f, er.info?.campos || {}, erroDe(er)); }
  });
}

async function abaEmails(alvo, recarregar, q) {
  const st = q.status || '';
  const d = await api.get(`/admin/notificacoes${st ? `?status=${st}` : ''}`);
  alvo.innerHTML = html`<section class="painel" aria-labelledby="em-t"><h2 id="em-t">Fila de e-mails</h2>
    <p class="muted">“Enviado” significa aceito pelo serviço de e-mail (simulado no protótipo); não comprova leitura pelo destinatário. Falhas são reprocessadas com limite de tentativas e podem ser reenviadas manualmente.</p>
    <ul class="etiquetas">${['pendente', 'enviado', 'falha', 'esgotado', 'descartado'].map((s) => html`<li><a href="#/admin?aba=emails&status=${s}">${s}: ${d.resumo[s] || 0}</a></li>`)}<li><a href="#/admin?aba=emails">todas</a></li></ul>
    ${d.notificacoes.length ? html`<div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Notificações por e-mail</caption><thead><tr><th scope="col">#</th><th scope="col">Evento</th><th scope="col">Destinatário</th><th scope="col">Assunto</th><th scope="col">Situação</th><th scope="col">Tentativas</th><th scope="col">Último erro</th><th scope="col"><span class="so-leitor">Ação</span></th></tr></thead>
      <tbody>${d.notificacoes.map((n) => html`<tr><td>${n.id}</td><td>${n.evento}</td><td>${n.email}</td><td>${n.assunto}</td><td>${selo(n.status, n.status)}</td><td>${n.tentativas}</td><td>${n.ultimo_erro || '—'}</td>
        <td>${['falha', 'esgotado'].includes(n.status) ? html`<button class="btn btn-sec btn-peq" data-reenviar="${n.id}">Reenviar</button>` : ''}</td></tr>`)}</tbody></table></div>` : vazio('Nenhuma notificação.')}</section>`.s;
  $$('[data-reenviar]', alvo).forEach((b) => b.addEventListener('click', async () => { try { await api.post(`/admin/notificacoes/${b.dataset.reenviar}/reenviar`); aviso('Reenvio agendado.'); recarregar(); } catch (e) { aviso(erroDe(e), 'erro'); } }));
}

async function abaAuditoria(alvo, q) {
  const d = await api.get(`/admin/auditoria?limite=100${q.acao ? `&acao=${encodeURIComponent(q.acao)}` : ''}`);
  alvo.innerHTML = html`<section class="painel" aria-labelledby="au-t"><h2 id="au-t">Trilha de auditoria</h2>
    <p class="muted">Registro imutável de autor, ação, data/hora e entidade (últimos 100 eventos).</p>
    <form class="filtros" id="f-au"><div class="campo"><label for="au-a">Ação começa com</label><input id="au-a" name="acao" value="${q.acao || ''}" placeholder="ex.: vaga., candidatura., entrevista."></div><button class="btn btn-sec" type="submit">Filtrar</button></form>
    <div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Eventos de auditoria</caption><thead><tr><th scope="col">Quando</th><th scope="col">Autor</th><th scope="col">Ação</th><th scope="col">Entidade</th><th scope="col">Detalhes</th></tr></thead>
    <tbody>${d.eventos.map((e) => html`<tr><td>${dataHora(e.ts)}</td><td>${e.usuario_nome}</td><td>${e.acao}</td><td>${e.entidade}${e.entidade_id ? ` #${e.entidade_id}` : ''}</td><td><code class="det">${e.detalhes ? JSON.stringify(e.detalhes) : '—'}</code></td></tr>`)}</tbody></table></div></section>`.s;
  $('#f-au').addEventListener('submit', (e) => { e.preventDefault(); const a = e.target.acao.value.trim(); location.hash = `#/admin?aba=auditoria${a ? `&acao=${encodeURIComponent(a)}` : ''}`; });
}

// ---------- Indicadores ----------
export async function indicadores(raiz) {
  const d = await api.get('/indicadores');
  const h = (x) => (x === null ? '—' : `${x} h`);
  montar(raiz, pagina('Indicadores', html`
    <p class="muted">Escopo: ${d.escopo}. Totais agregados, sem dados pessoais. Metas serão pactuadas após o piloto, sem pressupor ganhos não medidos.</p>
    <dl class="metricas grande">
      <div><dt>Vagas publicadas</dt><dd>${d.vagas_publicadas.total}</dd></div><div><dt>Vagas preenchidas</dt><dd>${d.vagas_preenchidas}</dd></div>
      <div><dt>Tempo médio até o primeiro inscrito</dt><dd>${h(d.tempo_medio_ate_primeiro_inscrito_horas)}</dd></div><div><dt>Tempo médio até o encerramento</dt><dd>${h(d.tempo_medio_ate_encerramento_horas)}</dd></div>
      <div><dt>Candidaturas sem desfecho comunicado</dt><dd>${d.candidaturas_sem_desfecho_comunicado}</dd></div>
      <div><dt>Satisfação (média / respostas)</dt><dd>${d.satisfacao.media ?? '—'} / ${d.satisfacao.respostas}</dd></div></dl>
    <section class="painel" aria-labelledby="i1"><h2 id="i1">Vagas publicadas por unidade</h2>${d.vagas_publicadas.por_unidade.length ? html`<ul class="lista-simples">${d.vagas_publicadas.por_unidade.map((x) => html`<li>${x.sigla}: <strong>${x.n}</strong></li>`)}</ul>` : vazio('Sem dados.')}</section>
    <section class="painel" aria-labelledby="i2"><h2 id="i2">Inscrições válidas por vaga</h2>${d.inscricoes_por_vaga.length ? html`<div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Inscrições por vaga</caption><thead><tr><th scope="col">Vaga</th><th scope="col">Inscrições</th></tr></thead><tbody>${d.inscricoes_por_vaga.map((x) => html`<tr><td><a href="#/vagas/${x.id}">${x.titulo}</a></td><td>${x.n}</td></tr>`)}</tbody></table></div>` : vazio('Sem dados.')}</section>
    ${d.emails ? html`<section class="painel" aria-labelledby="i3"><h2 id="i3">E-mails</h2><ul class="etiquetas">${Object.entries(d.emails).filter(([k]) => k !== 'observacao').map(([k, n]) => html`<li>${k}: ${n}</li>`)}</ul><p class="muted">${d.emails.observacao}</p></section>` : ''}`));
}
