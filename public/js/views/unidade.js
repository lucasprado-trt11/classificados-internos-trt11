// Telas da unidade anunciante/seleção: minhas vagas, editor, candidatos, análise individual, entrevistas, dúvidas.
import { api } from '../api.js';
import {
  html, raw, $, $$, montar, dataHora, paraInputLocal, deInputLocal, aviso, erroDe, mostrarErros, limparErros, opcoes, selo, vazio, pagina,
  confirmarAcao, pedirMotivo, dialogo,
} from '../ui.js';
import { estado, rotuloCand, rotuloEntrevista } from '../estado.js';
import { anuncio } from '../anuncio.js';

// ---------- 6. Minhas vagas — unidade ----------
export async function minhasVagas(raiz) {
  const { vagas } = await api.get('/vagas/minhas');
  const podeCriar = estado.me.unidades_responsavel.length > 0;
  montar(raiz, pagina('Minhas vagas', vagas.length ? html`<div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Vagas das unidades sob sua responsabilidade e vagas em que você avalia</caption>
    <thead><tr><th scope="col">Vaga</th><th scope="col">Unidade</th><th scope="col">Situação</th><th scope="col">Inscritos</th><th scope="col">Preenchidas</th><th scope="col">Seu papel</th></tr></thead>
    <tbody>${vagas.map((v) => html`<tr><td><a href="#/vagas/${v.id}">${v.titulo || '(rascunho sem título)'}</a></td><td>${v.unidade_sigla}</td><td>${selo(v.situacao, v.situacao_rotulo)}</td>
      <td>${v.contagem.validas}</td><td>${v.qtd_preenchida}/${v.quantidade ?? '—'}</td><td>${v.papel === 'responsavel' ? 'Responsável' : 'Avaliador'}</td></tr>`)}</tbody></table></div>` : vazio('Nenhuma vaga vinculada a você.'),
  { acoes: podeCriar ? html`<a class="btn btn-pri" href="#/unidade/nova">Nova vaga</a>` : html`` }));
}

// ---------- 7. Criar/editar anúncio (com prévia) ----------
const CAMPOS_TEXTO = ['titulo', 'localidade', 'atividades', 'condicoes_presencialidade', 'fc_denominacao', 'fc_condicoes', 'conhecimentos', 'habilidades', 'experiencia',
  'requisitos_eliminatorios', 'criterios_analise', 'etapas_previstas', 'informacoes_complementares', 'referencia_administrativa'];

export async function editor(raiz, { id }) {
  let v = { unidade_id: estado.me.unidades_responsavel[0], quantidade: 1, aceita_teletrabalho: null, possui_fc: null, entrevista_prevista: 1, experiencia: '' };
  let avaliadoresSel = [];
  let d = null;
  if (id) {
    d = await api.get(`/vagas/${id}`);
    if (!d.pode_gerenciar) { location.hash = `#/vagas/${id}`; return; }
    v = d.vaga; avaliadoresSel = (d.avaliadores || []).map((a) => a.id);
    if (['preenchida', 'encerrada', 'cancelada'].includes(v.status)) { aviso('Vaga encerrada não pode ser editada.', 'erro'); location.hash = `#/vagas/${id}`; return; }
  }
  const publicada = v.status && v.status !== 'rascunho';
  const bloqueiaCriterios = publicada && (d?.contagem?.total || 0) > 0;
  const usuarios = (await api.get('/usuarios')).usuarios;
  const unidadesMinhas = estado.ref.unidades.filter((u) => estado.me.unidades_responsavel.includes(u.id));
  const respUnidade = (uid) => estado.ref.responsaveis_por_unidade[uid] || [];
  const txt = (nome, rot, { linhas = 3, max = 4000, obrig = false, dica = '', bloqueado = false } = {}) => html`<div class="campo"><label for="e-${nome}">${rot}${obrig ? html` <span class="obrig" aria-hidden="true">*</span>` : ''}</label>
    <textarea id="e-${nome}" name="${nome}" rows="${linhas}" maxlength="${max}" ${bloqueado ? raw('disabled') : ''} ${dica ? raw(`aria-describedby="dica-${nome}"`) : ''}>${v[nome] || ''}</textarea>${dica ? html`<p class="dica" id="dica-${nome}">${dica}</p>` : ''}</div>`;
  const rad = (nome, atual) => html`<div class="radios" role="radiogroup" aria-labelledby="l-${nome}"><label><input type="radio" name="${nome}" value="1" ${atual === 1 ? raw('checked') : ''}> Sim</label>
    <label><input type="radio" name="${nome}" value="0" ${atual === 0 ? raw('checked') : ''}> Não</label></div>`;
  const dt = (nome, rot, obrig) => html`<div class="campo"><label for="e-${nome}">${rot}${obrig ? html` <span class="obrig" aria-hidden="true">*</span>` : ''}</label><input id="e-${nome}" name="${nome}" type="datetime-local" value="${paraInputLocal(v[nome])}"><p class="dica">Horário de Manaus (UTC−04:00).</p></div>`;

  montar(raiz, pagina(id ? `Editar anúncio` : 'Nova vaga', html`
    ${bloqueiaCriterios ? html`<p class="nota-aviso">Há inscrições registradas: critérios de análise, etapas e requisitos eliminatórios estão bloqueados. Alterações materiais nos demais campos serão comunicadas aos inscritos.</p>` : ''}
    ${publicada ? html`<p class="nota-aviso">Anúncio publicado: alterações relevantes geram aviso aos inscritos ativos e ficam registradas no histórico.</p>` : ''}
    <div class="editor-grade"><form id="form-vaga" class="formulario" novalidate>
      <fieldset><legend>Identificação</legend>
        <div class="campo"><label for="e-titulo">Título <span class="obrig" aria-hidden="true">*</span></label><input id="e-titulo" name="titulo" maxlength="150" value="${v.titulo || ''}"></div>
        <div class="grade-2"><div class="campo"><label for="e-unidade_id">Unidade <span class="obrig" aria-hidden="true">*</span></label>
          <select id="e-unidade_id" name="unidade_id" ${id ? raw('disabled') : ''}>${opcoes(unidadesMinhas, v.unidade_id, { rotulo: (u) => `${u.sigla} — ${u.nome}` })}</select></div>
          <div class="campo"><label for="e-localidade">Localidade <span class="obrig" aria-hidden="true">*</span></label><input id="e-localidade" name="localidade" value="${v.localidade || ''}" placeholder="Município e local, quando pertinente"></div></div>
        <div class="campo campo-curto"><label for="e-quantidade">Quantidade de oportunidades <span class="obrig" aria-hidden="true">*</span></label><input id="e-quantidade" name="quantidade" type="number" min="1" max="999" value="${v.quantidade ?? ''}"></div>
        ${txt('atividades', 'Descrição das atividades', { linhas: 4, obrig: true, dica: 'Texto objetivo sobre o que será feito.' })}
      </fieldset>
      <fieldset><legend>Teletrabalho</legend>
        <p id="l-aceita_teletrabalho" class="rotulo">Aceita teletrabalho? <span class="obrig" aria-hidden="true">*</span></p>${rad('aceita_teletrabalho', v.aceita_teletrabalho)}
        <div id="bloco-tt" ${v.aceita_teletrabalho === 1 ? '' : raw('hidden')}>
          <div class="campo"><label for="e-modalidade_teletrabalho">Modalidade <span class="obrig" aria-hidden="true">*</span></label><select id="e-modalidade_teletrabalho" name="modalidade_teletrabalho">
            <option value="">Selecione</option><option value="parcial" ${v.modalidade_teletrabalho === 'parcial' ? raw('selected') : ''}>Parcial</option><option value="integral" ${v.modalidade_teletrabalho === 'integral' ? raw('selected') : ''}>Integral</option></select></div>
          ${txt('condicoes_presencialidade', 'Condições de presencialidade', { obrig: true, dica: 'Frequência ou condições aplicáveis. O anúncio informará que o teletrabalho não é concedido automaticamente.' })}
        </div></fieldset>
      <fieldset><legend>Função comissionada</legend>
        <p id="l-possui_fc" class="rotulo">Possui função comissionada? <span class="obrig" aria-hidden="true">*</span></p>${rad('possui_fc', v.possui_fc)}
        <div id="bloco-fc" ${v.possui_fc === 1 ? '' : raw('hidden')}>
          <div class="grade-2"><div class="campo"><label for="e-fc_nivel_id">Nível da FC <span class="obrig" aria-hidden="true">*</span></label><select id="e-fc_nivel_id" name="fc_nivel_id">${opcoes(estado.ref.fc_niveis, v.fc_nivel_id, { vazio: 'Selecione', rotulo: (f) => f.codigo })}</select></div>
            <div class="campo"><label for="e-fc_denominacao">Denominação da função <span class="obrig" aria-hidden="true">*</span></label><input id="e-fc_denominacao" name="fc_denominacao" maxlength="300" value="${v.fc_denominacao || ''}"></div></div>
          ${txt('fc_condicoes', 'Condições relativas à função', { dica: 'Disponibilidade e formalização. Não exibir valores remuneratórios.' })}
        </div></fieldset>
      <fieldset><legend>Perfil desejável</legend>
        ${txt('conhecimentos', 'Conhecimentos desejáveis', { obrig: true, dica: 'Conteúdos e ferramentas conhecidos.' })}
        ${txt('habilidades', 'Habilidades desejáveis', { obrig: true, dica: 'Capacidades de aplicação no trabalho.' })}
        ${txt('experiencia', 'Experiência desejável', { obrig: true, dica: 'Vivências relacionadas às atividades. Admite "Não exigida".' })}
        ${txt('requisitos_eliminatorios', 'Requisitos eliminatórios (se houver)', { bloqueado: bloqueiaCriterios, dica: 'Apresentados separadamente das características desejáveis.' })}
      </fieldset>
      <fieldset><legend>Seleção e prazos</legend>
        ${txt('criterios_analise', 'Critérios de análise', { obrig: true, bloqueado: bloqueiaCriterios, dica: 'Critérios orientadores da avaliação humana. Não há classificação automática por palavras-chave.' })}
        ${txt('etapas_previstas', 'Etapas previstas', { obrig: true, bloqueado: bloqueiaCriterios, dica: 'Análise e entrevista opcional.' })}
        <div class="campo campo-check"><input id="e-entrevista_prevista" type="checkbox" name="entrevista_prevista" ${v.entrevista_prevista ? raw('checked') : ''} ${bloqueiaCriterios ? raw('disabled') : ''}><label for="e-entrevista_prevista">Está prevista entrevista nesta seleção</label></div>
        <div class="grade-2">${dt('inicio_inscricoes', 'Início das inscrições', true)}${dt('fim_inscricoes', 'Fim das inscrições', true)}</div>
        ${dt('previsao_conclusao', 'Previsão de conclusão (indicativa)', false)}
      </fieldset>
      <fieldset><legend>Responsabilidades</legend>
        <div class="grade-2"><div class="campo"><label for="e-responsavel_id">Responsável principal <span class="obrig" aria-hidden="true">*</span></label>
          <select id="e-responsavel_id" name="responsavel_id">${opcoes(respUnidade(v.unidade_id), v.responsavel_id ?? estado.me.id)}</select></div>
          <div class="campo"><label for="e-substituto_id">Substituto</label><select id="e-substituto_id" name="substituto_id">${opcoes(respUnidade(v.unidade_id), v.substituto_id, { vazio: 'Nenhum' })}</select></div></div>
        <fieldset class="aninhado"><legend>Avaliadores (podem analisar candidatos desta vaga; não publicam nem administram)</legend>
          <div class="grade-checks">${usuarios.map((u) => html`<label class="check-linha"><input type="checkbox" name="avaliadores" value="${u.id}" ${avaliadoresSel.includes(u.id) ? raw('checked') : ''}> ${u.nome} <span class="muted">(${u.unidade || '—'})</span></label>`)}</div></fieldset>
        ${txt('informacoes_complementares', 'Informações complementares', { linhas: 2 })}
        <div class="campo"><label for="e-referencia_administrativa">Referência administrativa</label><input id="e-referencia_administrativa" name="referencia_administrativa" maxlength="300" value="${v.referencia_administrativa || ''}" placeholder="Identificador de expediente, se houver"></div>
      </fieldset>
      <div class="acoes barra-fixa">
        <button class="btn btn-sec" type="button" id="previa">Prévia</button>
        <button class="btn btn-sec" type="submit" data-modo="salvar">${publicada ? 'Salvar alterações' : 'Salvar rascunho'}</button>
        ${publicada ? '' : html`<button class="btn btn-pri" type="submit" data-modo="publicar">Salvar e publicar</button>`}
        <a class="btn btn-sec" href="${id ? `#/vagas/${id}` : '#/unidade'}">Cancelar</a>
      </div></form>
      <aside id="painel-previa" class="previa" aria-label="Prévia do anúncio" hidden><h2>Prévia do anúncio</h2><div id="previa-corpo"></div></aside></div>`,
  { voltar: { href: id ? `#/vagas/${id}` : '#/unidade', rotulo: id ? 'Voltar à vaga' : 'Minhas vagas' } }));

  const form = $('#form-vaga');
  const alternar = () => {
    $('#bloco-tt').hidden = form.elements.aceita_teletrabalho.value !== '1';
    $('#bloco-fc').hidden = form.elements.possui_fc.value !== '1';
  };
  $$('input[type=radio]', form).forEach((r) => r.addEventListener('change', alternar));
  $('#e-unidade_id')?.addEventListener('change', (e) => {
    const lista = respUnidade(Number(e.target.value));
    $('#e-responsavel_id').innerHTML = opcoes(lista, estado.me.id).s; $('#e-substituto_id').innerHTML = opcoes(lista, '', { vazio: 'Nenhum' }).s;
  });
  const coletar = () => {
    const fd = new FormData(form); const o = {};
    for (const [k, val] of fd.entries()) if (k !== 'avaliadores') o[k] = val;
    for (const n of CAMPOS_TEXTO) if (form.elements[n]?.disabled) delete o[n];
    o.avaliadores = fd.getAll('avaliadores').map(Number);
    o.quantidade = o.quantidade ? Number(o.quantidade) : null;
    o.aceita_teletrabalho = form.elements.aceita_teletrabalho.value === '' ? null : form.elements.aceita_teletrabalho.value === '1';
    o.possui_fc = form.elements.possui_fc.value === '' ? null : form.elements.possui_fc.value === '1';
    if (!form.elements.entrevista_prevista.disabled) o.entrevista_prevista = form.elements.entrevista_prevista.checked;
    else delete o.entrevista_prevista;
    for (const n of ['inicio_inscricoes', 'fim_inscricoes', 'previsao_conclusao']) o[n] = deInputLocal(o[n]) ;
    o.fc_nivel_id = o.fc_nivel_id ? Number(o.fc_nivel_id) : null;
    o.responsavel_id = o.responsavel_id ? Number(o.responsavel_id) : null;
    o.substituto_id = o.substituto_id ? Number(o.substituto_id) : null;
    if (form.elements.unidade_id.disabled) delete o.unidade_id; else o.unidade_id = Number(o.unidade_id);
    return o;
  };
  const mostrarPrevia = () => {
    const o = coletar();
    const un = estado.ref.unidades.find((u) => u.id === (o.unidade_id || v.unidade_id));
    const dados = { ...v, ...o, unidade_id: o.unidade_id || v.unidade_id, unidade_nome: un?.nome, unidade_sigla: un?.sigla,
      aceita_teletrabalho: o.aceita_teletrabalho === null ? null : +o.aceita_teletrabalho, possui_fc: o.possui_fc === null ? null : +o.possui_fc, entrevista_prevista: o.entrevista_prevista ?? v.entrevista_prevista };
    $('#previa-corpo').innerHTML = anuncio(dados).s;
    $('#painel-previa').hidden = false; $('#painel-previa').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  $('#previa').addEventListener('click', mostrarPrevia);
  let idAtual = id; // após criar o rascunho, falhas de publicação passam a editar o mesmo registro (sem duplicar)
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); limparErros(form);
    const modo = e.submitter?.dataset.modo || 'salvar';
    const botoes = $$('button', form); botoes.forEach((b) => { b.disabled = true; });
    try {
      const corpo = coletar();
      if (idAtual) { await api.put(`/vagas/${idAtual}`, corpo); } else { idAtual = (await api.post('/vagas', corpo)).id; }
      const vid = idAtual;
      if (modo === 'publicar') await api.post(`/vagas/${vid}/publicar`);
      aviso(modo === 'publicar' ? 'Vaga publicada.' : 'Alterações salvas.');
      location.hash = `#/vagas/${vid}`;
    } catch (err) {
      botoes.forEach((b) => { b.disabled = false; });
      mostrarErros(form, err.info?.campos || {}, erroDe(err));
    }
  });
}

// ---------- 8. Candidatos da vaga ----------
export async function candidatos(raiz, { id }, q) {
  const etapa = q.etapa || '';
  const d = await api.get(`/vagas/${id}/candidaturas${etapa ? `?etapa=${etapa}` : ''}`);
  const etapas = Object.entries(estado.ref.rotulos.candidatura);
  montar(raiz, pagina(`Candidatos — ${d.vaga.titulo}`, html`
    <form class="filtros" id="f-etapa"><div class="campo"><label for="etapa">Filtrar por etapa</label><select id="etapa" name="etapa">
      <option value="">Todas</option>${etapas.map(([k, r]) => html`<option value="${k}" ${k === etapa ? raw('selected') : ''}>${r}</option>`)}</select></div></form>
    <p class="muted">Ordem de inscrição. A plataforma não classifica nem ranqueia candidatos; a avaliação é humana e baseada nos critérios publicados.</p>
    ${d.candidaturas.length ? html`<div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Candidaturas da vaga</caption>
      <thead><tr><th scope="col">Protocolo</th><th scope="col">Nome</th><th scope="col">Matrícula</th><th scope="col">Unidade/cargo</th><th scope="col">Situação</th><th scope="col">Entrevista</th><th scope="col">Avaliações</th><th scope="col"><span class="so-leitor">Ação</span></th></tr></thead>
      <tbody>${d.candidaturas.map((c) => html`<tr><td>${c.protocolo}</td><td>${c.nome}</td><td>${c.matricula}</td><td>${c.unidade_atual || '—'}<br><span class="muted">${c.cargo || ''}</span></td>
        <td>${selo(c.status, c.status_rotulo)}</td><td>${c.proxima_entrevista ? dataHora(c.proxima_entrevista) : '—'}</td><td>${c.avaliacoes}</td>
        <td><a class="btn btn-sec btn-peq" href="#/vagas/${id}/candidatos/${c.id}">Analisar<span class="so-leitor"> ${c.nome}</span></a></td></tr>`)}</tbody></table></div>` : vazio('Nenhuma candidatura nesta etapa.')}`,
  { voltar: { href: `#/vagas/${id}`, rotulo: 'Vaga' } }));
  $('#etapa').addEventListener('change', (e) => { location.hash = `#/vagas/${id}/candidatos${e.target.value ? `?etapa=${e.target.value}` : ''}`; });
}

// ---------- 9. Análise individual ----------
export async function analise(raiz, { id, cid }) {
  const d = await api.get(`/candidaturas/${cid}`);
  if (d.papel === 'candidato') { location.replace(`#/candidaturas/${cid}`); return; }
  const c = d.candidatura; const v = d.vaga; const gerencia = d.papel === 'responsavel';
  const ativa = ['inscricao_recebida', 'em_analise', 'entrevista_proposta', 'entrevista_confirmada', 'entrevista_realizada'].includes(c.status);
  const podeResultado = gerencia && ativa && ['em_selecao', 'em_formalizacao'].includes(v.situacao);
  montar(raiz, pagina(`${c.nome} — ${c.protocolo}`, html`
    <section class="painel"><p>${selo(c.status, c.status_rotulo)} <span class="muted">${v.titulo} · ${v.situacao_rotulo}</span></p>
      <dl class="resumo-vaga"><div><dt>Matrícula</dt><dd>${c.matricula}</dd></div><div><dt>E-mail</dt><dd>${c.email}</dd></div><div><dt>Unidade atual</dt><dd>${c.unidade_atual || '—'}</dd></div><div><dt>Cargo</dt><dd>${c.cargo || '—'}</dd></div>
        <div><dt>Inscrito em</dt><dd>${dataHora(c.criada_em)}</dd></div></dl>
      <h3>Resumo profissional</h3><p class="texto">${c.resumo_profissional}</p><h3>Conhecimentos e experiências</h3><p class="texto">${c.conhecimentos_experiencias}</p><h3>Apresentação de interesse</h3><p class="texto">${c.interesse}</p>
      <details><summary>Critérios publicados (referência para a análise)</summary><p class="texto">${v.criterios_analise}</p>${v.requisitos_eliminatorios ? html`<p class="rotulo">Requisitos eliminatórios</p><p class="texto">${v.requisitos_eliminatorios}</p>` : ''}</details></section>

    <section class="painel" aria-labelledby="av-t"><h2 id="av-t">Observações da análise <span class="selo selo-info">internas — o candidato não vê</span></h2>
      ${d.avaliacoes.length ? html`<ul class="lista-simples">${d.avaliacoes.map((a) => html`<li><strong>${a.autor}</strong> · ${dataHora(a.criada_em)} · <em>${{ atende: 'Atende', atende_parcialmente: 'Atende parcialmente', nao_atende: 'Não atende' }[a.aderencia]}</em><p class="texto">${a.observacao}</p></li>`)}</ul>` : vazio('Nenhuma observação registrada.')}
      ${ativa ? html`<form id="form-av" class="formulario" novalidate><h3>Nova observação</h3>
        <div class="campo"><label for="av-ad">Aderência aos critérios publicados</label><select id="av-ad" name="aderencia"><option value="atende">Atende</option><option value="atende_parcialmente">Atende parcialmente</option><option value="nao_atende">Não atende</option></select></div>
        <div class="campo"><label for="av-obs">Observação <span class="obrig" aria-hidden="true">*</span></label><textarea id="av-obs" name="observacao" rows="3" maxlength="2000" aria-describedby="av-dica"></textarea>
          <p class="dica" id="av-dica">Vincule a observação às atividades e aos critérios publicados. Evite impressões sem fundamento.</p></div>
        <button class="btn btn-sec" type="submit">Registrar observação</button></form>` : ''}</section>

    <section class="painel" aria-labelledby="ent-t"><h2 id="ent-t">Entrevistas</h2>
      ${d.entrevistas.length ? html`<ul class="lista-simples">${d.entrevistas.map((e) => html`<li><strong>${dataHora(e.inicio)}</strong> · ${e.duracao_min} min · ${e.modalidade} · ${selo(e.status, rotuloEntrevista(e.status))}<br>
        <span class="muted">${e.local_ou_link} · Entrevistadores: ${e.entrevistadores.map((x) => x.nome).join(', ')}${e.motivo ? ` · Motivo: ${e.motivo}` : ''}</span></li>`)}</ul>` : vazio('Nenhuma entrevista.')}
      ${gerencia && ativa && v.entrevista_prevista && v.situacao !== 'preenchida' ? html`<button class="btn btn-sec" id="propor" type="button">Propor entrevista</button>` : ''}
      ${gerencia && ativa && !v.entrevista_prevista ? html`<p class="muted">Entrevista não prevista nas etapas desta vaga.</p>` : ''}</section>

    <section class="painel" aria-labelledby="res-t"><h2 id="res-t">Resultado</h2>
      ${c.fundamento_resultado ? html`<p><strong>Fundamento registrado:</strong></p><p class="texto">${c.fundamento_resultado}</p>` : ''}
      ${podeResultado ? html`<p class="muted">Selecionados até o momento: ${d.selecionados} de ${v.quantidade} oportunidade(s).</p><div class="acoes"><button class="btn btn-pri" data-res="selecionado" type="button">Registrar como selecionado</button><button class="btn btn-sec" data-res="nao_selecionado" type="button">Registrar como não selecionado</button></div>`
        : ativa && gerencia ? html`<p class="muted">O resultado só pode ser registrado após o encerramento das inscrições (vaga em seleção ou formalização).</p>` : ''}
      ${gerencia && c.status === 'inscricao_recebida' ? html`<button class="btn btn-sec" id="marcar-analise" type="button">Marcar como em análise</button>` : ''}</section>

    <section class="painel" aria-labelledby="hist-t"><h2 id="hist-t">Histórico</h2><ol class="linha-tempo">${d.eventos.map((e) => html`<li><time>${dataHora(e.ts)}</time> ${e.descricao}</li>`)}</ol></section>`,
  { voltar: { href: `#/vagas/${v.id}/candidatos`, rotulo: 'Candidatos da vaga' } }));
  const recarregar = () => analise(raiz, { id, cid });
  const fa = $('#form-av');
  fa?.addEventListener('submit', async (e) => {
    e.preventDefault(); limparErros(fa);
    try { await api.post(`/candidaturas/${cid}/avaliacoes`, Object.fromEntries(new FormData(fa).entries())); aviso('Observação registrada.'); recarregar(); } catch (er) { mostrarErros(fa, er.info?.campos || {}, erroDe(er)); }
  });
  $('#marcar-analise')?.addEventListener('click', async () => { try { await api.post(`/candidaturas/${cid}/analise`); recarregar(); } catch (e) { aviso(erroDe(e), 'erro'); } });
  $$('[data-res]', raiz).forEach((b) => b.addEventListener('click', async () => {
    const res = b.dataset.res;
    const ok = await dialogo({
      titulo: res === 'selecionado' ? 'Registrar como selecionado' : 'Registrar como não selecionado', confirmar: 'Registrar e comunicar', perigo: res !== 'selecionado',
      corpo: html`<p>O resultado é comunicado individualmente ao candidato. Informe o fundamento com base nos critérios publicados.</p><div class="campo"><label for="dlg-f">Fundamento <span class="obrig" aria-hidden="true">*</span></label><textarea id="dlg-f" name="fundamento" rows="3" maxlength="2000" required></textarea></div>`,
      aoEnviar: async (dd) => { await api.post(`/candidaturas/${cid}/resultado`, { resultado: res, fundamento: dd.fundamento }); },
    });
    if (ok) { aviso('Resultado registrado e comunicado.'); recarregar(); }
  }));
  $('#propor')?.addEventListener('click', () => proporEntrevista(cid, v, recarregar));
}

async function proporEntrevista(cid, vaga, recarregar) {
  const { usuarios } = await api.get('/usuarios');
  const corpoForm = html`<div class="campo"><label for="en-i">Data e horário (Manaus, UTC−04:00) <span class="obrig" aria-hidden="true">*</span></label><input id="en-i" name="inicio" type="datetime-local" required></div>
    <div class="grade-2"><div class="campo"><label for="en-d">Duração (min) <span class="obrig" aria-hidden="true">*</span></label><input id="en-d" name="duracao_min" type="number" min="10" max="480" value="30" required></div>
      <div class="campo"><label for="en-m">Modalidade</label><select id="en-m" name="modalidade"><option value="remota">Remota</option><option value="presencial">Presencial</option></select></div></div>
    <div class="campo"><label for="en-l">Local ou link <span class="obrig" aria-hidden="true">*</span></label><input id="en-l" name="local_ou_link" maxlength="300" required></div>
    <div class="campo"><label for="en-o">Orientações</label><textarea id="en-o" name="orientacoes" rows="2" maxlength="1500"></textarea></div>
    <fieldset class="aninhado"><legend>Entrevistadores</legend><div class="grade-checks">${usuarios.map((u) => html`<label class="check-linha"><input type="checkbox" name="ent_${u.id}" ${u.id === estado.me.id ? raw('checked') : ''}> ${u.nome}</label>`)}</div>
      <p class="dica">Devem ser responsáveis ou avaliadores desta vaga.</p></fieldset>
    <div id="alerta-sobreposicao"></div>`;
  let forcar = false;
  const r = await dialogo({
    titulo: 'Propor entrevista', confirmar: 'Propor', corpo: corpoForm,
    aoEnviar: async (dd) => {
      const entrevistadores = Object.keys(dd).filter((k) => k.startsWith('ent_') && dd[k]).map((k) => Number(k.slice(4)));
      try {
        await api.post(`/candidaturas/${cid}/entrevistas`, {
          inicio: deInputLocal(dd.inicio), duracao_min: Number(dd.duracao_min), modalidade: dd.modalidade, local_ou_link: dd.local_ou_link,
          orientacoes: dd.orientacoes, entrevistadores, confirmar_sobreposicao: forcar,
        });
      } catch (e) {
        if (e.info?.codigo === 'SOBREPOSICAO') {
          forcar = true;
          document.querySelector('#alerta-sobreposicao').innerHTML = html`<div class="nota-aviso" role="alert"><strong>Atenção: sobreposição.</strong> ${e.info.conflitos.map((x) => html`<br>${dataHora(x.inicio)} — conflito de ${x.motivo === 'candidato' ? 'candidato' : `entrevistador${x.entrevistador ? ` (${x.entrevistador})` : ''}`}.`)}
            <br>Clique em “Propor” novamente para agendar mesmo assim ou ajuste o horário.</div>`.s;
          const e2 = new Error('Sobreposição de horários. Confirme para continuar.'); e2.info = {}; throw e2;
        }
        throw e;
      }
    },
  });
  if (r) { aviso('Entrevista proposta; o candidato foi avisado.'); recarregar(); }
}

// ---------- 10. Entrevistas (agenda) ----------
export async function entrevistas(raiz, _p, q) {
  const todas = q.todas === '1';
  const { entrevistas: lista } = await api.get(`/entrevistas${todas ? '?todas=1' : ''}`);
  montar(raiz, pagina('Entrevistas', html`
    <p class="muted">Entrevistas registradas nesta aplicação das vagas que você administra/avalia ou nas quais é entrevistador. A aplicação alerta sobreposições apenas entre entrevistas aqui registradas (não consulta agendas externas).</p>
    <p><a href="#/entrevistas${todas ? '' : '?todas=1'}">${todas ? 'Mostrar apenas em aberto' : 'Mostrar também realizadas, canceladas e substituídas'}</a></p>
    ${lista.length ? html`<div class="tabela-rolavel"><table class="tabela"><caption class="so-leitor">Agenda de entrevistas</caption>
      <thead><tr><th scope="col">Quando</th><th scope="col">Candidato</th><th scope="col">Vaga</th><th scope="col">Formato / local</th><th scope="col">Entrevistadores</th><th scope="col">Situação</th><th scope="col"><span class="so-leitor">Ações</span></th></tr></thead>
      <tbody>${lista.map((e) => html`<tr><td>${dataHora(e.inicio)}<br><span class="muted">${e.duracao_min} min</span></td><td><a href="#/vagas/${e.vaga_id}/candidatos/${e.cand_id}">${e.candidato}</a></td>
        <td>${e.vaga_titulo}</td><td>${e.modalidade}<br><span class="muted">${e.local_ou_link}</span></td><td>${e.entrevistadores.join(', ')}</td><td>${selo(e.status, e.status_rotulo)}</td>
        <td>${e.pode_gerenciar && ['proposta', 'confirmada', 'reagendamento_solicitado'].includes(e.status) ? html`<button class="btn btn-sec btn-peq" data-cancelar="${e.id}">Cancelar</button>` : ''}
          ${e.pode_gerenciar && e.status === 'confirmada' ? html`<button class="btn btn-sec btn-peq" data-realizada="${e.id}">Marcar realizada</button>` : ''}</td></tr>`)}</tbody></table></div>` : vazio('Nenhuma entrevista.')}`));
  $$('[data-cancelar]', raiz).forEach((b) => b.addEventListener('click', async () => {
    await pedirMotivo('Cancelar entrevista', 'O candidato e os entrevistadores serão avisados.', 'Cancelar entrevista', async (dd) => { await api.post(`/entrevistas/${b.dataset.cancelar}/cancelar`, { motivo: dd.motivo }); }) && entrevistas(raiz, _p, q);
  }));
  $$('[data-realizada]', raiz).forEach((b) => b.addEventListener('click', async () => {
    try { await api.post(`/entrevistas/${b.dataset.realizada}/realizada`); aviso('Entrevista marcada como realizada.'); entrevistas(raiz, _p, q); } catch (e) { aviso(erroDe(e), 'erro'); }
  }));
}

// ---------- 11. Dúvidas ----------
export async function duvidas(raiz, { id }) {
  const [{ vaga }, d] = await Promise.all([api.get(`/vagas/${id}`), api.get(`/vagas/${id}/duvidas`)]);
  const resp = d.pode_responder;
  montar(raiz, pagina(`Dúvidas — ${vaga.titulo}`, html`
    ${resp ? html`<p class="muted">As perguntas são privadas. Para esclarecer algo de interesse geral, publique uma versão impessoal (sem identificar quem perguntou nem detalhes de candidatura).</p>`
      : html`<form id="form-duv" class="formulario painel" novalidate><h2>Enviar dúvida à unidade</h2><p class="muted">Sua pergunta é privada: apenas você e os responsáveis pela vaga a visualizam.</p>
        <div class="campo"><label for="duv-p">Pergunta <span class="obrig" aria-hidden="true">*</span></label><textarea id="duv-p" name="pergunta" rows="3" maxlength="1500"></textarea></div>
        <button class="btn btn-pri" type="submit">Enviar dúvida</button></form>`}
    <section aria-labelledby="duv-t"><h2 id="duv-t">${resp ? 'Dúvidas recebidas' : 'Minhas dúvidas'}</h2>
    ${d.duvidas.length ? html`<ul class="lista-cartoes">${d.duvidas.map((x) => html`<li class="painel"><p class="muted">${resp ? `${x.autor} · ` : ''}${dataHora(x.criada_em)}</p><p class="texto">${x.pergunta}</p>
      ${x.resposta ? html`<div class="resposta"><strong>Resposta</strong> <span class="muted">${dataHora(x.respondida_em)}</span><p class="texto">${x.resposta}</p>
        ${x.esclarecimento_publico ? html`<p class="muted">Esclarecimento publicado: <em>${x.esclarecimento_publico}</em></p>` : ''}</div>` : html`<p class="muted">Aguardando resposta.</p>`}
      ${resp && !x.resposta ? html`<form class="formulario form-resp" data-id="${x.id}" novalidate>
        <div class="campo"><label for="r-${x.id}">Resposta <span class="obrig" aria-hidden="true">*</span></label><textarea id="r-${x.id}" name="resposta" rows="3" maxlength="2000"></textarea></div>
        <div class="campo"><label for="p-${x.id}">Esclarecimento público impessoal (opcional)</label><textarea id="p-${x.id}" name="esclarecimento_publico" rows="2" maxlength="2000" aria-describedby="pd-${x.id}"></textarea>
          <p class="dica" id="pd-${x.id}">Se preenchido, será exibido no anúncio para todos. Não inclua nome, matrícula ou detalhes da candidatura.</p></div>
        <button class="btn btn-pri" type="submit">Responder</button></form>` : ''}</li>`)}</ul>` : vazio(resp ? 'Nenhuma dúvida recebida.' : 'Você ainda não enviou dúvidas sobre esta vaga.')}</section>`,
  { voltar: { href: `#/vagas/${id}`, rotulo: 'Vaga' } }));
  const form = $('#form-duv');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault(); limparErros(form);
    try { await api.post(`/vagas/${id}/duvidas`, { pergunta: form.elements.pergunta.value }); aviso('Dúvida enviada.'); duvidas(raiz, { id }); } catch (er) { mostrarErros(form, er.info?.campos || {}, erroDe(er)); }
  });
  $$('.form-resp', raiz).forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault(); limparErros(f);
    try { await api.post(`/duvidas/${f.dataset.id}/responder`, { resposta: f.elements.resposta.value, esclarecimento_publico: f.elements.esclarecimento_publico.value }); aviso('Resposta registrada e solicitante avisado.'); duvidas(raiz, { id }); } catch (er) { mostrarErros(f, er.info?.campos || {}, erroDe(er)); }
  }));
}

export { confirmarAcao, rotuloCand };
