import { Router } from 'express';
import { tx } from '../db.js';
import { clock } from '../clock.js';
import { audit } from '../audit.js';
import { notificar } from '../notify.js';
import { erro, texto } from '../util.js';
import {
  carregarVaga, decorarVaga, setStatusCandidatura, eventoCandidatura, contarSelecionados, avisarResponsaveis,
  cancelarEntrevistasAbertas, participantesDaEntrevista,
} from '../core.js';
import { gerencia, avaliaVaga, podeVerCandidaturas } from '../perms.js';
import { CAND_ATIVAS, CANDIDATURA_STATUS } from '../status.js';

const FINAIS = ['nao_selecionado', 'desistencia', 'encerrada_cancelamento'];

function carregarCand(db, id) {
  const c = db.prepare('SELECT * FROM candidaturas WHERE id = ?').get(Number(id));
  if (!c) throw erro.naoEncontrado('Candidatura não encontrada.');
  return c;
}

function visaoCandidato(db, c) {
  const vaga = decorarVaga(carregarVaga(db, c.vaga_id));
  const entrevistas = db.prepare('SELECT * FROM entrevistas WHERE candidatura_id = ? ORDER BY inicio').all(c.id);
  for (const e of entrevistas) e.entrevistadores = participantesDaEntrevista(db, e.id).map((id) => db.prepare('SELECT nome FROM usuarios WHERE id = ?').get(id)?.nome);
  return {
    candidatura: {
      id: c.id, protocolo: c.protocolo, status: c.status, status_rotulo: CANDIDATURA_STATUS[c.status], criada_em: c.criada_em,
      resumo_profissional: c.resumo_profissional, conhecimentos_experiencias: c.conhecimentos_experiencias, interesse: c.interesse,
    },
    vaga: { id: vaga.id, titulo: vaga.titulo, unidade_sigla: vaga.unidade_sigla, unidade_nome: vaga.unidade_nome, situacao: vaga.situacao, situacao_rotulo: vaga.situacao_rotulo, entrevista_prevista: vaga.entrevista_prevista },
    eventos: db.prepare('SELECT ts, tipo, descricao FROM candidatura_eventos WHERE candidatura_id = ? ORDER BY id').all(c.id),
    entrevistas,
    // RF09 — comunicações da aplicação (referência mesmo se o e-mail falhar).
    comunicacoes: db.prepare(
      'SELECT id, evento, assunto, corpo, status, criada_em FROM notificacoes WHERE candidatura_id = ? AND usuario_id = ? ORDER BY id DESC',
    ).all(c.id, c.usuario_id),
  };
}

export default function candidaturasRouter(ctx) {
  const { db } = ctx;
  const r = Router();

  // RF07/RF08/RF06 — inscrição.
  r.post('/vagas/:id/candidaturas', (req, res) => {
    const vaga = decorarVaga(carregarVaga(db, req.params.id));
    if (vaga.status === 'rascunho') throw erro.naoEncontrado('Vaga não encontrada.');
    if (vaga.situacao !== 'inscricoes_abertas') {
      throw erro.conflito('FORA_DO_PRAZO', vaga.situacao === 'aguardando_inicio'
        ? 'As inscrições ainda não foram iniciadas.' : 'As inscrições para esta oportunidade não estão abertas.');
    }
    // Regra proposta (conflito de interesse): quem administra ou avalia a vaga não pode se inscrever nela.
    if (gerencia(req.user, vaga) || avaliaVaga(db, req.user, vaga.id) || [vaga.responsavel_id, vaga.substituto_id].includes(req.user.id)) {
      throw erro.proibido('Responsáveis e avaliadores da vaga não podem se inscrever nela.');
    }
    const resumo = texto(req.body.resumo_profissional, { obrigatorio: true, max: 1000, campo: 'resumo_profissional' });
    const conh = texto(req.body.conhecimentos_experiencias, { obrigatorio: true, max: 3000, campo: 'conhecimentos_experiencias' });
    const interesse = texto(req.body.interesse, { obrigatorio: true, max: 1000, campo: 'interesse' });
    if (req.body.ciente_condicoes !== true) throw erro.invalido('Confirme a ciência das condições da oportunidade.', { ciente_condicoes: 'Obrigatório.' });
    if (req.body.ciente_privacidade !== true) throw erro.invalido('Confirme a ciência do aviso de privacidade.', { ciente_privacidade: 'Obrigatório.' });

    const u = db.prepare('SELECT u.*, un.sigla AS unidade_sigla FROM usuarios u LEFT JOIN unidades un ON un.id = u.unidade_id WHERE u.id = ?').get(req.user.id);
    const resultado = tx(db, () => {
      if (db.prepare('SELECT 1 FROM candidaturas WHERE vaga_id = ? AND usuario_id = ?').get(vaga.id, req.user.id)) {
        throw erro.conflito('JA_INSCRITO', 'Você já possui inscrição nesta oportunidade.');
      }
      const agora = clock.iso();
      const rs = db.prepare(
        `INSERT INTO candidaturas (vaga_id, usuario_id, nome, matricula, email, unidade_atual, cargo, resumo_profissional,
          conhecimentos_experiencias, interesse, ciente_condicoes, ciente_privacidade, criada_em, atualizada_em)
         VALUES (?,?,?,?,?,?,?,?,?,?,1,1,?,?)`,
      ).run(vaga.id, u.id, u.nome, u.matricula, u.email, u.unidade_sigla, u.cargo, resumo, conh, interesse, agora, agora);
      const id = Number(rs.lastInsertRowid);
      const protocolo = `CL-${clock.now().getUTCFullYear()}-${String(id).padStart(6, '0')}`;
      db.prepare('UPDATE candidaturas SET protocolo = ? WHERE id = ?').run(protocolo, id);
      eventoCandidatura(db, id, 'inscricao', 'Inscrição recebida.');
      audit(db, req.user, 'candidatura.criada', 'candidatura', id, { vaga_id: vaga.id, protocolo });
      notificar(db, {
        evento: 'inscricao', usuarioId: u.id, vagaId: vaga.id, candidaturaId: id,
        assunto: `Inscrição recebida — ${protocolo}`,
        texto: `Sua inscrição na oportunidade "${vaga.titulo}" (${vaga.unidade_sigla}) foi registrada. Protocolo: ${protocolo}.`,
        caminho: `/candidaturas/${id}`, chave: `inscricao:${id}`,
      });
      avisarResponsaveis(db, vaga, {
        evento: 'nova_inscricao', assunto: `Nova inscrição — ${vaga.titulo}`,
        texto: `Há uma nova inscrição na oportunidade "${vaga.titulo}".`, caminho: `/vagas/${vaga.id}/candidatos`,
        chavePrefixo: `nova_inscricao:${id}`, candidaturaId: id,
      });
      return { id, protocolo };
    });
    res.status(201).json(resultado);
  });

  // RF09 — painel do candidato.
  r.get('/candidaturas/minhas', (req, res) => {
    const lista = db.prepare(
      `SELECT c.id, c.protocolo, c.status, c.criada_em, c.vaga_id, v.titulo, un.sigla AS unidade_sigla, v.status AS vaga_status,
              v.inicio_inscricoes, v.fim_inscricoes,
              (SELECT MIN(e.inicio) FROM entrevistas e WHERE e.candidatura_id = c.id AND e.status IN ('proposta','confirmada','reagendamento_solicitado')) AS proxima_entrevista,
              (SELECT COUNT(*) FROM notificacoes n WHERE n.candidatura_id = c.id AND n.usuario_id = c.usuario_id) AS comunicacoes
       FROM candidaturas c JOIN vagas v ON v.id = c.vaga_id JOIN unidades un ON un.id = v.unidade_id
       WHERE c.usuario_id = ? ORDER BY c.criada_em DESC`,
    ).all(req.user.id);
    res.json({ candidaturas: lista.map((c) => ({ ...c, status_rotulo: CANDIDATURA_STATUS[c.status] })) });
  });

  r.get('/candidaturas/:id', (req, res) => {
    const c = carregarCand(db, req.params.id);
    if (c.usuario_id === req.user.id) return res.json({ papel: 'candidato', ...visaoCandidato(db, c) });
    const vaga = carregarVaga(db, c.vaga_id);
    if (!podeVerCandidaturas(db, req.user, vaga)) throw erro.proibido('Você não tem acesso a esta candidatura.'); // §15.1 — candidatura alheia
    const entrevistas = db.prepare('SELECT * FROM entrevistas WHERE candidatura_id = ? ORDER BY inicio').all(c.id);
    for (const e of entrevistas) e.entrevistadores = participantesDaEntrevista(db, e.id).map((id) => ({ id, nome: db.prepare('SELECT nome FROM usuarios WHERE id = ?').get(id)?.nome }));
    res.json({
      papel: gerencia(req.user, vaga) ? 'responsavel' : 'avaliador',
      candidatura: { ...c, status_rotulo: CANDIDATURA_STATUS[c.status] },
      vaga: decorarVaga(vaga),
      eventos: db.prepare('SELECT ts, tipo, descricao FROM candidatura_eventos WHERE candidatura_id = ? ORDER BY id').all(c.id),
      entrevistas,
      avaliacoes: db.prepare(
        'SELECT a.id, a.aderencia, a.observacao, a.criada_em, u.nome AS autor FROM avaliacoes a JOIN usuarios u ON u.id = a.autor_id WHERE a.candidatura_id = ? ORDER BY a.id',
      ).all(c.id),
      selecionados: contarSelecionados(db, vaga.id),
    });
  });

  // RF10 — painel da unidade, com filtro por etapa.
  r.get('/vagas/:id/candidaturas', (req, res) => {
    const vaga = carregarVaga(db, req.params.id);
    if (!podeVerCandidaturas(db, req.user, vaga)) throw erro.proibido('Você não tem acesso às candidaturas desta vaga.');
    const { etapa } = req.query;
    if (etapa && !CANDIDATURA_STATUS[etapa]) throw erro.invalido('Etapa inválida.');
    const lista = db.prepare(
      `SELECT c.id, c.protocolo, c.nome, c.matricula, c.unidade_atual, c.cargo, c.status, c.criada_em,
              (SELECT COUNT(*) FROM avaliacoes a WHERE a.candidatura_id = c.id) AS avaliacoes,
              (SELECT MIN(e.inicio) FROM entrevistas e WHERE e.candidatura_id = c.id AND e.status IN ('proposta','confirmada','reagendamento_solicitado')) AS proxima_entrevista
       FROM candidaturas c WHERE c.vaga_id = ? ${etapa ? 'AND c.status = ?' : ''} ORDER BY c.criada_em, c.id`,
    ).all(...(etapa ? [vaga.id, etapa] : [vaga.id]));
    // Ordem de inscrição — NÃO há ranking nem classificação automática (§10.3 regra 7).
    res.json({ vaga: { id: vaga.id, titulo: vaga.titulo }, candidaturas: lista.map((c) => ({ ...c, status_rotulo: CANDIDATURA_STATUS[c.status] })) });
  });

  r.post('/candidaturas/:id/desistir', (req, res) => {
    const c = carregarCand(db, req.params.id);
    if (c.usuario_id !== req.user.id) throw erro.proibido('Somente o próprio candidato pode desistir.');
    if (FINAIS.includes(c.status)) throw erro.conflito('ESTADO_INVALIDO', 'Esta candidatura já possui desfecho.');
    const vaga = carregarVaga(db, c.vaga_id);
    tx(db, () => {
      cancelarEntrevistasAbertas(db, req.user, vaga, [c.id], 'Desistência do candidato');
      setStatusCandidatura(db, c.id, 'desistencia', 'Desistência registrada pelo candidato.', 'desistencia');
      audit(db, req.user, 'candidatura.desistencia', 'candidatura', c.id, { vaga_id: vaga.id });
      notificar(db, {
        evento: 'desistencia', usuarioId: c.usuario_id, vagaId: vaga.id, candidaturaId: c.id,
        assunto: `Desistência registrada — ${c.protocolo}`, texto: `Registramos a sua desistência da oportunidade "${vaga.titulo}".`,
        caminho: `/candidaturas/${c.id}`, chave: `desistencia:${c.id}`,
      });
      avisarResponsaveis(db, vaga, {
        evento: 'desistencia', assunto: `Desistência — ${vaga.titulo}`, texto: `Um candidato desistiu da oportunidade "${vaga.titulo}" (${c.protocolo}).`,
        caminho: `/vagas/${vaga.id}/candidatos/${c.id}`, chavePrefixo: `desistencia_resp:${c.id}`, candidaturaId: c.id,
      });
    });
    res.json({ ok: true });
  });

  // Avaliação humana: observações vinculadas às atividades e aos critérios (§10.3 regra 9). Sem pontuação automática.
  r.post('/candidaturas/:id/avaliacoes', (req, res) => {
    const c = carregarCand(db, req.params.id);
    const vaga = carregarVaga(db, c.vaga_id);
    if (!podeVerCandidaturas(db, req.user, vaga)) throw erro.proibido();
    if (FINAIS.includes(c.status)) throw erro.conflito('ESTADO_INVALIDO', 'Candidatura encerrada.');
    const aderencia = texto(req.body.aderencia, { obrigatorio: true, max: 30, campo: 'aderencia' });
    if (!['atende', 'atende_parcialmente', 'nao_atende'].includes(aderencia)) throw erro.invalido('Aderência inválida.', { aderencia: 'Valor inválido.' });
    const obs = texto(req.body.observacao, { obrigatorio: true, max: 2000, campo: 'observacao' });
    const id = tx(db, () => {
      const rs = db.prepare('INSERT INTO avaliacoes (candidatura_id, autor_id, aderencia, observacao, criada_em) VALUES (?,?,?,?,?)')
        .run(c.id, req.user.id, aderencia, obs, clock.iso());
      if (c.status === 'inscricao_recebida') setStatusCandidatura(db, c.id, 'em_analise', 'Candidatura em análise.', 'analise');
      audit(db, req.user, 'avaliacao.criada', 'candidatura', c.id, { aderencia });
      return Number(rs.lastInsertRowid);
    });
    res.status(201).json({ id });
  });

  r.post('/candidaturas/:id/analise', (req, res) => {
    const c = carregarCand(db, req.params.id);
    const vaga = carregarVaga(db, c.vaga_id);
    if (!podeVerCandidaturas(db, req.user, vaga)) throw erro.proibido();
    if (c.status !== 'inscricao_recebida') throw erro.conflito('ESTADO_INVALIDO', 'A candidatura não está aguardando análise.');
    tx(db, () => {
      setStatusCandidatura(db, c.id, 'em_analise', 'Candidatura em análise.', 'analise');
      audit(db, req.user, 'candidatura.em_analise', 'candidatura', c.id);
    });
    res.json({ ok: true });
  });

  // RF16 — resultado individual com fundamento registrado; só após o prazo; selecionados ≤ oportunidades (regra 8).
  r.post('/candidaturas/:id/resultado', (req, res) => {
    const c = carregarCand(db, req.params.id);
    const vaga = decorarVaga(carregarVaga(db, c.vaga_id));
    if (!gerencia(req.user, vaga)) throw erro.proibido('Somente o responsável pela unidade registra resultados.');
    if (!['em_selecao', 'em_formalizacao'].includes(vaga.situacao)) {
      throw erro.conflito('ESTADO_INVALIDO', 'Resultados só podem ser registrados após o encerramento das inscrições e enquanto a vaga estiver em seleção ou formalização.');
    }
    if (!CAND_ATIVAS.includes(c.status)) throw erro.conflito('ESTADO_INVALIDO', 'Esta candidatura já possui desfecho.');
    const resultado = texto(req.body.resultado, { obrigatorio: true, max: 20, campo: 'resultado' });
    if (!['selecionado', 'nao_selecionado'].includes(resultado)) throw erro.invalido('Resultado inválido.', { resultado: 'Use selecionado ou nao_selecionado.' });
    const fundamento = texto(req.body.fundamento, { obrigatorio: true, max: 2000, campo: 'fundamento' });
    tx(db, () => {
      if (resultado === 'selecionado' && contarSelecionados(db, vaga.id) >= vaga.quantidade) {
        throw erro.conflito('LIMITE_SELECIONADOS', `O número de selecionados não pode superar as oportunidades (${vaga.quantidade}). Para ampliar, altere formalmente a quantidade da vaga.`);
      }
      db.prepare('UPDATE candidaturas SET fundamento_resultado = ? WHERE id = ?').run(fundamento, c.id);
      cancelarEntrevistasAbertas(db, req.user, vaga, [c.id], 'Resultado registrado');
      const sel = resultado === 'selecionado';
      setStatusCandidatura(db, c.id, resultado, sel ? 'Você foi selecionado(a).' : 'Você não foi selecionado(a) nesta oportunidade.', 'resultado');
      audit(db, req.user, 'candidatura.resultado', 'candidatura', c.id, { resultado, fundamento });
      notificar(db, {
        evento: 'resultado', usuarioId: c.usuario_id, vagaId: vaga.id, candidaturaId: c.id,
        assunto: `Resultado — ${c.protocolo}`,
        texto: sel
          ? `Você foi selecionado(a) na oportunidade "${vaga.titulo}". A efetivação depende das providências administrativas aplicáveis; a seleção não garante, por si só, a movimentação ou a função.`
          : `Informamos que você não foi selecionado(a) na oportunidade "${vaga.titulo}".`,
        caminho: `/candidaturas/${c.id}`, chave: `resultado:${c.id}:${resultado}`,
      });
    });
    res.json({ ok: true });
  });

  return r;
}
