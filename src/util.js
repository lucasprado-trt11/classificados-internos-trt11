import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, codigo, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.extra = extra;
  }
}

export const erro = {
  invalido: (msg, campos) => new HttpError(422, 'DADOS_INVALIDOS', msg, campos ? { campos } : {}),
  proibido: (msg = 'Acesso negado.') => new HttpError(403, 'ACESSO_NEGADO', msg),
  naoEncontrado: (msg = 'Registro não encontrado.') => new HttpError(404, 'NAO_ENCONTRADO', msg),
  conflito: (codigo, msg, extra) => new HttpError(409, codigo, msg, extra),
  naoAutenticado: () => new HttpError(401, 'NAO_AUTENTICADO', 'Autenticação necessária.'),
};

const vazio = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

export function texto(v, { max = 4000, obrigatorio = false, campo = 'campo' } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro.invalido(`Informe: ${campo}.`, { [campo]: 'Obrigatório.' });
    return null;
  }
  if (typeof v !== 'string') throw erro.invalido(`Valor inválido em ${campo}.`, { [campo]: 'Texto esperado.' });
  const s = v.trim();
  if (s.length > max) throw erro.invalido(`${campo}: máximo de ${max} caracteres.`, { [campo]: `Máximo de ${max} caracteres.` });
  return s;
}

export function inteiro(v, { min = 1, max = 1_000_000, obrigatorio = false, campo = 'campo' } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro.invalido(`Informe: ${campo}.`, { [campo]: 'Obrigatório.' });
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw erro.invalido(`${campo}: informe um número inteiro entre ${min} e ${max}.`, { [campo]: 'Valor inválido.' });
  }
  return n;
}

export function bool01(v, campo = 'campo') {
  if (v === undefined || v === null || v === '') return null;
  if (v === true || v === 1 || v === 'true' || v === '1' || v === 'sim') return 1;
  if (v === false || v === 0 || v === 'false' || v === '0' || v === 'nao') return 0;
  throw erro.invalido(`${campo}: informe sim ou não.`, { [campo]: 'Valor inválido.' });
}

export function dataIso(v, campo = 'campo') {
  if (vazio(v)) return null;
  const d = new Date(v);
  if (typeof v !== 'string' || Number.isNaN(d.getTime())) {
    throw erro.invalido(`${campo}: data/hora inválida.`, { [campo]: 'Data/hora inválida.' });
  }
  return d.toISOString();
}

export const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const FMT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: config.fusoPadrao, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
// Fuso sempre explícito (PRD §12.1). Manaus: UTC−04:00, sem horário de verão.
export function fmtDataHora(iso) {
  if (!iso) return '—';
  return `${FMT.format(new Date(iso)).replace(',', '')} (horário de Manaus, UTC−04:00)`;
}

export const ativo = (v) => (v ? 1 : 0);
