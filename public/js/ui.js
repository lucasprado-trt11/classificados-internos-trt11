// Utilitários de interface: template com escape automático, datas em horário de Manaus, avisos e diálogos.

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function render(v) {
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(render).join('');
  if (v === null || v === undefined || v === false) return '';
  return esc(v);
}

/** Template literal que escapa toda interpolação, exceto fragmentos produzidos por `html` ou `raw`. */
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return new Raw(out);
}

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function montar(destino, fragmento) {
  destino.innerHTML = fragmento.s;
}

// --- Datas: sempre exibidas com o fuso explícito (PRD §12.1). Manaus: UTC−04:00, sem horário de verão.
const TZ = 'America/Manaus';
const fmtDT = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtD = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
export const dataHora = (iso) => (iso ? `${fmtDT.format(new Date(iso)).replace(',', '')} (Manaus)` : '—');
export const dataCurta = (iso) => (iso ? fmtD.format(new Date(iso)) : '—');

export function paraInputLocal(iso) {
  if (!iso) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export const deInputLocal = (v) => (v ? new Date(`${v}:00-04:00`).toISOString() : null);

// --- Avisos e foco
export function aviso(msg, tipo = 'ok') {
  const box = $('#avisos');
  const d = document.createElement('div');
  d.className = `aviso aviso-${tipo}`;
  d.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  d.textContent = msg;
  box.append(d);
  setTimeout(() => d.remove(), tipo === 'erro' ? 8000 : 4500);
}

export function erroDe(e) {
  if (e.status === 401) return 'Sua sessão expirou. Entre novamente.';
  return e.message || 'Não foi possível concluir a operação.';
}

export function limparErros(form) {
  $$('.erro-campo', form).forEach((n) => n.remove());
  $$('[aria-invalid]', form).forEach((n) => n.removeAttribute('aria-invalid'));
  $$('.resumo-erros', form).forEach((n) => n.remove());
}

/** Exibe erros por campo (mapa nome → mensagem) e um resumo no topo do formulário. */
export function mostrarErros(form, campos = {}, mensagem = '') {
  limparErros(form);
  const itens = [];
  for (const [nome, msg] of Object.entries(campos)) {
    const el = form.querySelector(`[name="${CSS.escape(nome)}"]`);
    itens.push({ nome, msg, el });
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      const p = document.createElement('p');
      p.className = 'erro-campo';
      p.id = `erro-${nome}`;
      p.textContent = msg;
      el.setAttribute('aria-describedby', p.id);
      (el.closest('.campo') || el.closest('.radios')?.parentElement || el.parentElement).append(p);
    }
  }
  const r = document.createElement('div');
  r.className = 'resumo-erros';
  r.setAttribute('role', 'alert');
  r.tabIndex = -1;
  r.innerHTML = html`<strong>${mensagem || 'Revise os campos indicados.'}</strong>${itens.length ? html`<ul>${itens.map((i) => html`<li>${i.msg}</li>`)}</ul>` : ''}`.s;
  form.prepend(r);
  r.focus();
}

// --- Diálogos (elemento <dialog> nativo: foco e Esc tratados pelo navegador)
export function dialogo({ titulo, corpo, confirmar = 'Confirmar', perigo = false, aoEnviar }) {
  return new Promise((resolver) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo';
    dlg.setAttribute('aria-labelledby', 'dlg-titulo');
    dlg.innerHTML = html`<form method="dialog" novalidate>
      <h2 id="dlg-titulo">${titulo}</h2>
      <div class="dlg-corpo">${corpo}</div>
      <div class="acoes">
        <button type="button" class="btn btn-sec" data-cancelar>Cancelar</button>
        <button type="submit" class="btn ${perigo ? 'btn-perigo' : 'btn-pri'}">${confirmar}</button>
      </div></form>`.s;
    document.body.append(dlg);
    const form = $('form', dlg);
    const fechar = (v) => { dlg.close(); dlg.remove(); resolver(v); };
    $('[data-cancelar]', dlg).addEventListener('click', () => fechar(null));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(null); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dados = Object.fromEntries(new FormData(form).entries());
      $$('input[type=checkbox]', form).forEach((c) => { dados[c.name] = c.checked; });
      if (aoEnviar) {
        try { await aoEnviar(dados, form); fechar(dados); } catch (err) { mostrarErros(form, err.info?.campos || {}, erroDe(err)); }
      } else fechar(dados);
    });
    dlg.showModal();
    $('input,textarea,select', dlg)?.focus();
  });
}

export const confirmarAcao = (titulo, texto, rotulo = 'Confirmar', perigo = false) => dialogo({ titulo, corpo: html`<p>${texto}</p>`, confirmar: rotulo, perigo });

export function pedirMotivo(titulo, texto, rotulo, aoEnviar, extra = html``) {
  return dialogo({
    titulo, confirmar: rotulo, perigo: true, aoEnviar,
    corpo: html`<p>${texto}</p>${extra}<div class="campo"><label for="dlg-motivo">Motivo <span class="obrig" aria-hidden="true">*</span></label>
      <textarea id="dlg-motivo" name="motivo" rows="3" maxlength="1000" required></textarea></div>`,
  });
}

// --- Componentes
const CLASSE_SITUACAO = {
  inscricoes_abertas: 'ok', aguardando_inicio: 'info', em_selecao: 'alerta', em_formalizacao: 'alerta', preenchida: 'neutro', encerrada: 'neutro', cancelada: 'erro', rascunho: 'info',
  inscricao_recebida: 'info', em_analise: 'info', entrevista_proposta: 'alerta', entrevista_confirmada: 'ok', entrevista_realizada: 'ok',
  selecionado: 'ok', nao_selecionado: 'neutro', desistencia: 'neutro', encerrada_cancelamento: 'erro',
  proposta: 'alerta', confirmada: 'ok', reagendamento_solicitado: 'alerta', realizada: 'ok', cancelada_e: 'erro', substituida: 'neutro',
  enviado: 'ok', pendente: 'info', falha: 'alerta', esgotado: 'erro', descartado: 'neutro',
};
export const selo = (chave, rotulo) => html`<span class="selo selo-${CLASSE_SITUACAO[chave] || 'neutro'}">${rotulo}</span>`;

export function opcoes(lista, atual, { vazio = null, valor = (x) => x.id, rotulo = (x) => x.nome } = {}) {
  return html`${vazio !== null ? html`<option value="">${vazio}</option>` : ''}${lista.map((x) => html`<option value="${valor(x)}" ${String(valor(x)) === String(atual ?? '') ? raw('selected') : ''}>${rotulo(x)}</option>`)}`;
}

export const sn = (v) => (v === 1 ? 'Sim' : v === 0 ? 'Não' : '—');

export function vazio(msg) { return html`<p class="vazio">${msg}</p>`; }

export function pagina(titulo, corpo, { acoes = html``, voltar = null } = {}) {
  return html`${voltar ? html`<p class="voltar"><a href="${voltar.href}">← ${voltar.rotulo}</a></p>` : ''}
    <div class="topo-pagina"><h1>${titulo}</h1><div class="acoes">${acoes}</div></div>${corpo}`;
}
