// Estado compartilhado da sessão (usuário logado e tabelas de referência).
export const estado = { me: null, ref: null };

export const ehResponsavel = () => (estado.me?.unidades_responsavel?.length || 0) > 0;
export const ehGestao = () => !!(estado.me?.gestor || estado.me?.admin);
export const rotuloVaga = (s) => estado.ref?.rotulos?.vaga?.[s] || s;
export const rotuloCand = (s) => estado.ref?.rotulos?.candidatura?.[s] || s;
export const rotuloEntrevista = (s) => estado.ref?.rotulos?.entrevista?.[s] || s;
