import { html, raw, dataHora, sn } from './ui.js';
import { estado } from './estado.js';

const texto = (t) => (t ? html`<p class="texto">${t}</p>` : html`<p class="texto muted">Não informado.</p>`);

/**
 * Anúncio padronizado (PRD §14.1). Usado no detalhe da vaga e na prévia do editor.
 * Condições essenciais ficam visíveis antes da inscrição; teletrabalho e FC nunca são apresentados como garantia.
 */
export function anuncio(v, { acoes = html`` } = {}) {
  const un = estado.ref?.unidades?.find((u) => u.id === v.unidade_id);
  const fc = estado.ref?.fc_niveis?.find((f) => f.id === v.fc_nivel_id);
  const unidadeNome = v.unidade_nome || un?.nome || '—';
  const unidadeSigla = v.unidade_sigla || un?.sigla || '';
  return html`<article class="anuncio" aria-labelledby="anuncio-titulo">
    <p class="anuncio-kicker">Oportunidade para atuação na unidade ${unidadeSigla}</p>
    <h2 id="anuncio-titulo">${v.titulo || '(sem título)'}</h2>
    <dl class="resumo-vaga">
      <div><dt>Unidade</dt><dd>${unidadeNome}</dd></div>
      <div><dt>Localidade</dt><dd>${v.localidade || '—'}</dd></div>
      <div><dt>Oportunidades</dt><dd>${v.quantidade ?? '—'}${v.qtd_preenchida ? ` (${v.qtd_preenchida} preenchida${v.qtd_preenchida > 1 ? 's' : ''})` : ''}</dd></div>
      <div><dt>Teletrabalho</dt><dd>${sn(v.aceita_teletrabalho)}${v.aceita_teletrabalho === 1 ? html` — ${v.modalidade_teletrabalho || ''}` : ''}</dd></div>
      <div><dt>Função comissionada</dt><dd>${sn(v.possui_fc)}${v.possui_fc === 1 ? html` — ${fc?.codigo || v.fc_codigo || ''} ${v.fc_denominacao ? `· ${v.fc_denominacao}` : ''}` : ''}</dd></div>
      <div><dt>Inscrições</dt><dd>${dataHora(v.inicio_inscricoes)} a ${dataHora(v.fim_inscricoes)}</dd></div>
      ${v.previsao_conclusao ? html`<div><dt>Previsão de conclusão</dt><dd>${dataHora(v.previsao_conclusao)} <span class="muted">(indicativa)</span></dd></div>` : ''}
      ${v.referencia_administrativa ? html`<div><dt>Referência administrativa</dt><dd>${v.referencia_administrativa}</dd></div>` : ''}
    </dl>

    ${v.aceita_teletrabalho === 1 ? html`<div class="nota-aviso"><strong>Teletrabalho:</strong> ${v.condicoes_presencialidade || 'Condições de presencialidade não informadas.'}
      <br><em>Teletrabalho anunciado não representa concessão automática.</em></div>` : ''}
    ${v.possui_fc === 1 ? html`<div class="nota-aviso"><strong>Função comissionada:</strong> ${v.fc_condicoes || 'Condições de formalização não informadas.'}
      <br><em>A função não é garantida pela seleção; depende de designação formal conforme os procedimentos aplicáveis.</em></div>` : ''}

    <h3>Atividades</h3>${texto(v.atividades)}
    <h3>Conhecimentos desejáveis</h3>${texto(v.conhecimentos)}
    <h3>Habilidades desejáveis</h3>${texto(v.habilidades)}
    <h3>Experiência desejável</h3>${texto(v.experiencia)}
    ${v.requisitos_eliminatorios ? html`<h3>Requisitos eliminatórios <span class="selo selo-erro">distintos dos desejáveis</span></h3>${texto(v.requisitos_eliminatorios)}` : ''}
    <h3>Critérios e etapas</h3>
    <p class="rotulo">Critérios de análise (avaliação humana, sem classificação automática)</p>${texto(v.criterios_analise)}
    <p class="rotulo">Etapas previstas ${v.entrevista_prevista ? html`<span class="selo selo-info">com entrevista</span>` : html`<span class="selo selo-neutro">sem entrevista</span>`}</p>${texto(v.etapas_previstas)}
    ${v.informacoes_complementares ? html`<h3>Informações complementares</h3>${texto(v.informacoes_complementares)}` : ''}
    ${acoes}
    <p class="aviso-legal">A inscrição e a seleção não substituem autorizações nem atos administrativos aplicáveis.</p>
  </article>`;
}

export { raw };
