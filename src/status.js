// Estados e rótulos (PRD §10). A situação "efetiva" da vaga combina o status gravado com o prazo:
// "O prazo encerra inscrições, não a seleção" — após o fim das inscrições a vaga passa a "Em seleção".

export const VAGA_SITUACOES = {
  rascunho: 'Rascunho',
  aguardando_inicio: 'Publicada — aguardando início',
  inscricoes_abertas: 'Inscrições abertas',
  em_selecao: 'Em seleção',
  em_formalizacao: 'Em formalização',
  preenchida: 'Preenchida',
  encerrada: 'Encerrada sem preenchimento',
  cancelada: 'Cancelada',
};

export const CANDIDATURA_STATUS = {
  inscricao_recebida: 'Inscrição recebida',
  em_analise: 'Em análise',
  entrevista_proposta: 'Entrevista proposta',
  entrevista_confirmada: 'Entrevista confirmada',
  entrevista_realizada: 'Entrevista realizada',
  selecionado: 'Selecionado',
  nao_selecionado: 'Não selecionado',
  desistencia: 'Desistência',
  encerrada_cancelamento: 'Encerrada por cancelamento da vaga',
};

// Candidaturas ainda "ativas" (sem desfecho individual definitivo).
export const CAND_ATIVAS = ['inscricao_recebida', 'em_analise', 'entrevista_proposta', 'entrevista_confirmada', 'entrevista_realizada'];
// Inscritos ativos para fins de aviso de alteração material (inclui selecionados).
export const CAND_ABERTAS_COM_SELECIONADO = [...CAND_ATIVAS, 'selecionado'];

export const ENTREVISTA_STATUS = {
  proposta: 'Proposta',
  confirmada: 'Confirmada',
  reagendamento_solicitado: 'Reagendamento solicitado',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
  substituida: 'Substituída (reagendada)',
};
export const ENTREVISTA_ABERTAS = ['proposta', 'confirmada', 'reagendamento_solicitado'];

export const VAGA_FINAIS = ['preenchida', 'encerrada', 'cancelada'];

export function situacaoVaga(v, agoraIso) {
  if (v.status !== 'publicada') return v.status;
  if (agoraIso < v.inicio_inscricoes) return 'aguardando_inicio';
  if (agoraIso <= v.fim_inscricoes) return 'inscricoes_abertas'; // limite inclusivo
  return 'em_selecao';
}

export const APRESENTACAO_ATIVA = ['aguardando_inicio', 'inscricoes_abertas'];
