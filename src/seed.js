import { clock } from './clock.js';
import { audit } from './audit.js';
import { notificar } from './notify.js';

// DADOS FICTÍCIOS — pessoas, unidades e vagas são exemplos para demonstração do protótipo.
// Não representam servidores, unidades, funções ou procedimentos reais do TRT11.

const h = (horas) => new Date(clock.now().getTime() + horas * 3_600_000).toISOString();

export function seedDemo(db) {
  const un = {};
  for (const [sigla, nome] of [
    ['SGPES', 'Secretaria de Gestão de Pessoas (exemplo)'], ['SETIC', 'Secretaria de Tecnologia da Informação e Comunicação (exemplo)'],
    ['EJUD', 'Escola Judicial (exemplo)'], ['SECOM', 'Secretaria de Comunicação Social (exemplo)'], ['VT01', '1ª Vara do Trabalho (exemplo)'],
  ]) un[sigla] = Number(db.prepare('INSERT INTO unidades (sigla, nome) VALUES (?,?)').run(sigla, nome).lastInsertRowid);

  // Níveis de FC: tabela ilustrativa — deve ser substituída pela tabela validada institucionalmente (PRD §7).
  const fc = {};
  for (const c of ['FC-01', 'FC-02', 'FC-03', 'FC-04', 'FC-05', 'FC-06']) fc[c] = Number(db.prepare('INSERT INTO fc_niveis (codigo, descricao) VALUES (?,?)').run(c, 'Nível ilustrativo').lastInsertRowid);

  const us = {};
  const novoUsuario = (chave, nome, cargo, unidade, extra = {}) => {
    const n = Object.keys(us).length + 1;
    us[chave] = Number(db.prepare(
      'INSERT INTO usuarios (nome, matricula, email, cargo, unidade_id, is_gestor, is_admin) VALUES (?,?,?,?,?,?,?)',
    ).run(nome, `T${String(1000 + n)}`, `${chave}@exemplo.trt11.invalid`, cargo, un[unidade], extra.gestor ? 1 : 0, extra.admin ? 1 : 0).lastInsertRowid);
  };
  novoUsuario('maria', 'Maria Souza', 'Analista Judiciário', 'VT01');
  novoUsuario('joao', 'João Lima', 'Técnico Judiciário', 'SECOM');
  novoUsuario('beatriz', 'Beatriz Alves', 'Técnica Judiciária', 'EJUD');
  novoUsuario('carlos', 'Carlos Nogueira', 'Analista Judiciário', 'SETIC');
  novoUsuario('ana', 'Ana Costa', 'Analista Judiciário', 'SGPES');
  novoUsuario('rodrigo', 'Rodrigo Menezes', 'Analista Judiciário', 'SGPES');
  novoUsuario('paulo', 'Paulo Ribeiro', 'Analista Judiciário', 'SETIC');
  novoUsuario('fernanda', 'Fernanda Castro', 'Analista Judiciário', 'EJUD');
  novoUsuario('paula', 'Paula Reis', 'Técnica Judiciária', 'SGPES');
  novoUsuario('helena', 'Helena Barros', 'Analista Judiciário', 'SGPES', { gestor: true });
  novoUsuario('rafael', 'Rafael Tech', 'Técnico Judiciário', 'SETIC', { admin: true });

  const resp = db.prepare('INSERT INTO unidade_responsaveis (usuario_id, unidade_id) VALUES (?,?)');
  resp.run(us.ana, un.SGPES); resp.run(us.rodrigo, un.SGPES);
  resp.run(us.paulo, un.SETIC);
  resp.run(us.fernanda, un.EJUD); resp.run(us.fernanda, un.SECOM);

  const agora = clock.iso();
  const vaga = (o) => {
    const base = {
      status: 'publicada', quantidade: 1, aceita_teletrabalho: 0, possui_fc: 0, entrevista_prevista: 0, experiencia: 'Não exigida',
      etapas_previstas: 'Análise das inscrições e entrevista.', qtd_preenchida: 0, versao: 1, criada_em: h(-24 * 12), atualizada_em: agora,
      publicada_em: h(-24 * 10),
    };
    const v = { ...base, ...o, unidade_id: un[o.unidade] };
    delete v.unidade;
    const cols = Object.keys(v);
    return Number(db.prepare(`INSERT INTO vagas (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).run(...cols.map((c) => v[c] ?? null)).lastInsertRowid);
  };

  const v1 = vaga({
    unidade: 'SGPES', titulo: 'Apoio à gestão de pessoas — rotinas de lotação e frequência', localidade: 'Manaus — Edifício-sede', quantidade: 2,
    atividades: 'Apoiar o atendimento a demandas de lotação, frequência e cadastro funcional; elaborar minutas de despachos e planilhas de acompanhamento.',
    aceita_teletrabalho: 1, modalidade_teletrabalho: 'parcial', condicoes_presencialidade: 'Presencial em dois dias por semana, conforme definição da chefia imediata. O teletrabalho depende de autorização própria e não é concedido automaticamente.',
    possui_fc: 1, fc_nivel_id: fc['FC-02'], fc_denominacao: 'Assistente de Seção (ilustrativo)', fc_condicoes: 'A função depende de designação formal pela autoridade competente; o anúncio não garante a designação.',
    conhecimentos: 'Planilhas eletrônicas; redação administrativa; noções de gestão de pessoas.', habilidades: 'Organização; comunicação escrita; atenção a prazos.',
    experiencia: 'Rotinas administrativas ou elaboração de relatórios (desejável).',
    requisitos_eliminatorios: 'Estar em exercício no TRT11 e não estar em afastamento de longa duração.',
    criterios_analise: '1) Aderência às atividades descritas; 2) conhecimentos e habilidades desejáveis; 3) experiência relacionada; 4) interesse e disponibilidade manifestados.',
    entrevista_prevista: 1, inicio_inscricoes: h(-24 * 3), fim_inscricoes: h(24 * 5), previsao_conclusao: h(24 * 20),
    responsavel_id: us.ana, substituto_id: us.rodrigo, referencia_administrativa: 'PROAD ____/2026 (exemplo)',
  });
  const v2 = vaga({
    unidade: 'SETIC', titulo: 'Suporte a sistemas judiciais de 1º grau', localidade: 'Manaus — Edifício-sede', quantidade: 2,
    atividades: 'Atender chamados de usuários internos sobre sistemas judiciais, registrar ocorrências e apoiar a homologação de versões.',
    conhecimentos: 'Atendimento a usuários; noções de sistemas de processo eletrônico.', habilidades: 'Comunicação; resolução de problemas.',
    criterios_analise: 'Aderência às atividades; conhecimentos; habilidades demonstradas na apresentação de interesse.',
    inicio_inscricoes: h(-24 * 1), fim_inscricoes: h(24 * 9), responsavel_id: us.paulo, publicada_em: h(-24 * 1),
  });
  const v3 = vaga({
    unidade: 'EJUD', titulo: 'Apoio à organização de eventos de capacitação', localidade: 'Manaus — Escola Judicial', quantidade: 1,
    atividades: 'Apoiar a logística de cursos e eventos: lista de presença, comunicação com participantes e organização de materiais.',
    aceita_teletrabalho: 1, modalidade_teletrabalho: 'integral', condicoes_presencialidade: 'Comparecimento presencial nos dias de evento.',
    conhecimentos: 'Ferramentas de videoconferência; planilhas.', habilidades: 'Organização; atendimento.',
    criterios_analise: 'Aderência às atividades e disponibilidade para eventos.', inicio_inscricoes: h(20), fim_inscricoes: h(24 * 14),
    responsavel_id: us.fernanda, publicada_em: h(-2),
  });
  const v4 = vaga({
    unidade: 'SGPES', titulo: 'Assistente de atendimento ao servidor', localidade: 'Manaus — Edifício-sede', quantidade: 1,
    atividades: 'Atender servidores presencialmente e por canais eletrônicos sobre benefícios, licenças e documentos funcionais.',
    conhecimentos: 'Normas internas de pessoal; atendimento ao público.', habilidades: 'Empatia; comunicação oral; organização.',
    criterios_analise: 'Aderência às atividades; conhecimentos; habilidades de atendimento; interesse.', entrevista_prevista: 1,
    inicio_inscricoes: h(-24 * 12), fim_inscricoes: h(-24 * 1), responsavel_id: us.ana, substituto_id: us.rodrigo, publicada_em: h(-24 * 12),
  });
  const v5 = vaga({
    unidade: 'SETIC', titulo: 'Apoio à segurança da informação', localidade: 'Manaus — Edifício-sede', quantidade: 1, status: 'em_formalizacao',
    atividades: 'Acompanhar alertas, apoiar ações de conscientização e registrar incidentes.', conhecimentos: 'Noções de segurança da informação.',
    habilidades: 'Atenção a detalhes; comunicação.', criterios_analise: 'Aderência às atividades; conhecimentos; interesse.',
    inicio_inscricoes: h(-24 * 30), fim_inscricoes: h(-24 * 20), responsavel_id: us.paulo, publicada_em: h(-24 * 30),
  });
  const v6 = vaga({
    unidade: 'SECOM', titulo: 'Apoio à produção de conteúdo institucional', localidade: 'Manaus — Edifício-sede', quantidade: 1, status: 'preenchida', qtd_preenchida: 1,
    atividades: 'Redigir notas, revisar textos e apoiar a cobertura de eventos institucionais.', conhecimentos: 'Redação; revisão de textos.',
    habilidades: 'Escrita; síntese.', criterios_analise: 'Aderência às atividades e qualidade da apresentação de interesse.',
    inicio_inscricoes: h(-24 * 50), fim_inscricoes: h(-24 * 40), responsavel_id: us.fernanda, publicada_em: h(-24 * 50), encerrada_em: h(-24 * 25),
  });
  const v7 = vaga({
    unidade: 'EJUD', titulo: 'Apoio à biblioteca (cancelada)', localidade: 'Manaus — Escola Judicial', quantidade: 1, status: 'cancelada',
    motivo_desfecho: 'Necessidade da unidade revista (exemplo).', atividades: 'Apoio ao atendimento da biblioteca.', conhecimentos: 'Organização de acervos.',
    habilidades: 'Atendimento.', criterios_analise: 'Aderência às atividades.', inicio_inscricoes: h(-24 * 20), fim_inscricoes: h(-24 * 10),
    responsavel_id: us.fernanda, publicada_em: h(-24 * 20), encerrada_em: h(-24 * 15),
  });
  vaga({ unidade: 'SGPES', status: 'rascunho', titulo: 'Rascunho: apoio a concursos internos', responsavel_id: us.ana, publicada_em: null });
  void v7;

  db.prepare('INSERT INTO vaga_avaliadores (vaga_id, usuario_id) VALUES (?,?)').run(v4, us.paula);
  db.prepare('INSERT INTO vaga_avaliadores (vaga_id, usuario_id) VALUES (?,?)').run(v1, us.paula);

  const cand = (vagaId, chave, status, extra = {}) => {
    const u = db.prepare('SELECT u.*, un.sigla FROM usuarios u JOIN unidades un ON un.id=u.unidade_id WHERE u.id=?').get(us[chave]);
    const criada = extra.criada_em || h(-24 * 2);
    const id = Number(db.prepare(
      `INSERT INTO candidaturas (vaga_id, usuario_id, nome, matricula, email, unidade_atual, cargo, resumo_profissional, conhecimentos_experiencias,
        interesse, ciente_condicoes, ciente_privacidade, status, fundamento_resultado, criada_em, atualizada_em) VALUES (?,?,?,?,?,?,?,?,?,?,1,1,?,?,?,?)`,
    ).run(vagaId, u.id, u.nome, u.matricula, u.email, u.sigla, u.cargo,
      'Servidor(a) com experiência em rotinas administrativas e atendimento interno.',
      'Elaboração de planilhas de acompanhamento, redação de despachos e atendimento a demandas internas.',
      'Tenho interesse em atuar diretamente nas atividades descritas e disponibilidade para iniciar após a conclusão do processo.',
      status, extra.fundamento || null, criada, criada).lastInsertRowid);
    db.prepare('UPDATE candidaturas SET protocolo = ? WHERE id = ?').run(`CL-${clock.now().getUTCFullYear()}-${String(id).padStart(6, '0')}`, id);
    db.prepare('INSERT INTO candidatura_eventos (candidatura_id, ts, tipo, descricao) VALUES (?,?,?,?)').run(id, criada, 'inscricao', 'Inscrição recebida.');
    return id;
  };

  cand(v1, 'maria', 'inscricao_recebida', { criada_em: h(-24 * 1) });
  const c12 = cand(v1, 'joao', 'em_analise', { criada_em: h(-20) });
  db.prepare("INSERT INTO avaliacoes (candidatura_id, autor_id, aderencia, observacao, criada_em) VALUES (?,?,?,?,?)")
    .run(c12, us.paula, 'atende_parcialmente', 'Experiência em planilhas alinhada às atividades (critério 3); sem vivência em lotação (critério 1).', h(-10));
  cand(v2, 'carlos', 'inscricao_recebida', { criada_em: h(-5) });

  // v4 — em seleção, com entrevistas
  const c41 = cand(v4, 'maria', 'entrevista_confirmada', { criada_em: h(-24 * 6) });
  const c42 = cand(v4, 'joao', 'entrevista_proposta', { criada_em: h(-24 * 5) });
  cand(v4, 'beatriz', 'em_analise', { criada_em: h(-24 * 4) });
  const entrevista = (candId, inicioH, status) => {
    const inicio = h(inicioH); const fim = new Date(new Date(inicio).getTime() + 30 * 60_000).toISOString();
    const id = Number(db.prepare(
      `INSERT INTO entrevistas (candidatura_id, inicio, fim, duracao_min, fuso, modalidade, local_ou_link, orientacoes, status, criada_por, criada_em, atualizada_em)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(candId, inicio, fim, 30, 'America/Manaus', 'remota', 'https://exemplo.invalid/sala-entrevista', 'Conversa sobre experiência e disponibilidade.', status, us.ana, agora, agora).lastInsertRowid);
    db.prepare('INSERT INTO entrevista_participantes (entrevista_id, usuario_id) VALUES (?,?)').run(id, us.ana);
    db.prepare('INSERT INTO entrevista_participantes (entrevista_id, usuario_id) VALUES (?,?)').run(id, us.paula);
  };
  entrevista(c41, 48, 'confirmada');
  entrevista(c42, 72, 'proposta');
  db.prepare("INSERT INTO candidatura_eventos (candidatura_id, ts, tipo, descricao) VALUES (?,?,?,?)").run(c41, h(-24), 'entrevista', 'Entrevista proposta.');
  db.prepare("INSERT INTO candidatura_eventos (candidatura_id, ts, tipo, descricao) VALUES (?,?,?,?)").run(c41, h(-20), 'entrevista', 'Entrevista confirmada.');

  cand(v5, 'carlos', 'selecionado', { criada_em: h(-24 * 28), fundamento: 'Maior aderência aos critérios 1 e 2 (exemplo).' });
  cand(v6, 'beatriz', 'selecionado', { criada_em: h(-24 * 45), fundamento: 'Aderência plena (exemplo).' });

  // Duas dúvidas: uma respondida com esclarecimento público.
  const d1 = Number(db.prepare('INSERT INTO duvidas (vaga_id, usuario_id, pergunta, criada_em) VALUES (?,?,?,?)').run(v1, us.joao, 'A função comissionada é garantida a quem for selecionado?', h(-30)).lastInsertRowid);
  db.prepare('UPDATE duvidas SET resposta=?, respondida_por=?, respondida_em=?, esclarecimento_publico=? WHERE id=?')
    .run('Não. A designação depende de ato formal da autoridade competente.', us.ana, h(-26),
      'A designação para função comissionada depende de ato formal da autoridade competente e não é garantida pela seleção.', d1);
  db.prepare('INSERT INTO duvidas (vaga_id, usuario_id, pergunta, criada_em) VALUES (?,?,?,?)').run(v1, us.maria, 'Há exigência de curso específico?', h(-3));

  // Notificações de exemplo (a fila as envia de forma simulada).
  const protocolo = (cid) => db.prepare('SELECT protocolo FROM candidaturas WHERE id = ?').get(cid).protocolo;
  notificar(db, {
    evento: 'inscricao', usuarioId: us.maria, vagaId: v4, candidaturaId: c41, assunto: `Inscrição recebida — ${protocolo(c41)}`,
    texto: 'Sua inscrição na oportunidade "Assistente de atendimento ao servidor" foi registrada.', caminho: `/candidaturas/${c41}`, chave: 'seed:c41:inscricao',
  });
  notificar(db, {
    evento: 'entrevista_proposta', usuarioId: us.maria, vagaId: v4, candidaturaId: c41, assunto: `Entrevista proposta — ${protocolo(c41)}`,
    texto: 'Entrevista (remota) proposta; acesse o sistema para confirmar ou solicitar reagendamento.', caminho: `/candidaturas/${c41}`, chave: 'seed:c41:entrevista',
  });
  notificar(db, {
    evento: 'entrevista_proposta', usuarioId: us.joao, vagaId: v4, candidaturaId: c42, assunto: `Entrevista proposta — ${protocolo(c42)}`,
    texto: 'Entrevista (remota) proposta; acesse o sistema para confirmar ou solicitar reagendamento.', caminho: `/candidaturas/${c42}`, chave: 'seed:c42:entrevista',
  });
  audit(db, { nome: 'sistema' }, 'seed.carga_demo', 'sistema', null, { observacao: 'Dados fictícios de demonstração' });
}
