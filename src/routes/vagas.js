import { Router } from 'express';
import { tx } from '../db.js';
import { clock } from '../clock.js';
import { audit } from '../audit.js';
import { notificar } from '../notify.js';
import {
  erro, texto, inteiro, bool01, dataIso, escapeLike,
} from '../util.js';
import {
  carregarVaga, listarVagasBase, listarVagasPorUnidades, vagasDoAvaliador, decorarVaga, contarSelecionados,
  aplicarDesfechoGeral, avisarResponsaveis,
} from '../core.js';
import { exigirGerencia, gerencia, podeVerCandidaturas, avaliaVaga, podeModerar } from '../perms.js';
import { APRESENTACAO_ATIVA, CAND_ABERTAS_COM_SELECIONADO, VAGA_FINAIS } from '../status.js';

const T = { titulo: 150, curto: 300, longo: 4000 };

// Campos cuja alteração, após a publicação, é "material" (comunicada aos inscritos ativos — RF21 / §10.3 regra 2).
const MATERIAIS = {
  titulo: 'título', localidade: 'localidade', quantidade: 'quantidade de oportunidades', atividades: 'descrição das atividades',
  aceita_teletrabalho: 'teletrabalho', modalidade_teletrabalho: 'modalidade de teletrabalho',
  condicoes_presencialidade: 'condições de presencialidade', possui_fc: 'função comissionada', fc_nivel_id: 'nível da FC',
  fc_denominacao: 'denominação da função', fc_condicoes: 'condições relativas à função', conhecimentos: 'conhecimentos desejáveis',
  habilidades: 'habilidades desejáveis', experiencia: 'experiência desejável', requisitos_eliminatorios: 'requisitos eliminatórios',
  criterios_analise: 'critérios de análise', etapas_previstas: 'etapas previstas', entrevista_prevista: 'previsão de entrevista',
  inicio_inscricoes: 'início das inscrições', fim_inscricoes: 'fim das inscrições', previsao_conclusao: 'previsão de conclusão',
};
// Mudança de critérios após existirem inscrições é BLOQUEADA (§10.3 regra 4).
const CRITERIOS = ['criterios_analise', 'etapas_previstas', 'entrevista_prevista', 'requisitos_eliminatorios'];

function normalizar(body, db) {
  const o = {};
  const tem = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const t = (k, max, campo) => { if (tem(k)) o[k] = texto(body[k], { max, campo: campo || k }); };
  t('titulo', T.titulo, 'título'); t('localidade', T.curto, 'localidade'); t('atividades', T.longo, 'atividades');
  t('condicoes_presencialidade', T.longo, 'condições de presencialidade');
  t('fc_denominacao', T.curto, 'denominação da função'); t('fc_condicoes', T.longo, 'condições relativas à função');
  t('conhecimentos', T.longo, 'conhecimentos'); t('habilidades', T.longo, 'habilidades'); t('experiencia', T.longo, 'experiência');
  t('requisitos_eliminatorios', T.longo, 'requisitos eliminatórios'); t('criterios_analise', T.longo, 'critérios de análise');
  t('etapas_previstas', T.longo, 'etapas previstas'); t('informacoes_complementares', T.longo, 'informações complementares');
  t('referencia_administrativa', T.curto, 'referência administrativa');
  if (tem('quantidade')) o.quantidade = inteiro(body.quantidade, { min: 1, max: 999, campo: 'quantidade' });
  if (tem('aceita_teletrabalho')) o.aceita_teletrabalho = bool01(body.aceita_teletrabalho, 'aceita teletrabalho');
  if (tem('possui_fc')) o.possui_fc = bool01(body.possui_fc, 'possui função comissionada');
  if (tem('entrevista_prevista')) o.entrevista_prevista = bool01(body.entrevista_prevista, 'entrevista prevista') ?? 0;
  if (tem('modalidade_teletrabalho')) {
    const m = texto(body.modalidade_teletrabalho, { max: 20 });
    if (m && !['integral', 'parcial'].includes(m)) throw erro.invalido('Modalidade de teletrabalho inválida.', { modalidade_teletrabalho: 'Use integral ou parcial.' });
    o.modalidade_teletrabalho = m;
  }
  if (tem('fc_nivel_id')) {
    o.fc_nivel_id = inteiro(body.fc_nivel_id, { campo: 'nível da FC' });
    if (o.fc_nivel_id && !db.prepare('SELECT 1 FROM fc_niveis WHERE id = ? AND ativo = 1').get(o.fc_nivel_id)) {
      throw erro.invalido('Nível de FC inexistente ou inativo.', { fc_nivel_id: 'Selecione um nível da tabela institucional.' });
    }
  }
  for (const k of ['inicio_inscricoes', 'fim_inscricoes', 'previsao_conclusao']) if (tem(k)) o[k] = dataIso(body[k], k);
  if (tem('responsavel_id')) o.responsavel_id = inteiro(body.responsavel_id, { campo: 'responsável' });
  if (tem('substituto_id')) o.substituto_id = inteiro(body.substituto_id, { campo: 'substituto' });
  // Limpa campos condicionais que deixaram de se aplicar.
  const aceita = tem('aceita_teletrabalho') ? o.aceita_teletrabalho : undefined;
  if (aceita === 0) { o.modalidade_teletrabalho = null; o.condicoes_presencialidade = null; }
  if (tem('possui_fc') && o.possui_fc === 0) { o.fc_nivel_id = null; o.fc_denominacao = null; o.fc_condicoes = null; }
  return o;
}

// RF04 — campos obrigatórios (PRD §7). Retorna mapa campo → mensagem.
export function camposFaltantes(v) {
  const f = {};
  const vazio = (x) => x === null || x === undefined || String(x).trim() === '';
  const obrig = {
    titulo: 'Título', localidade: 'Localidade', quantidade: 'Quantidade de oportunidades', atividades: 'Descrição das atividades',
    conhecimentos: 'Conhecimentos desejáveis', habilidades: 'Habilidades desejáveis', experiencia: 'Experiência desejável (admite "não exigida")',
    criterios_analise: 'Critérios de análise', etapas_previstas: 'Etapas previstas', inicio_inscricoes: 'Início das inscrições',
    fim_inscricoes: 'Fim das inscrições', responsavel_id: 'Responsável',
  };
  for (const [k, rot] of Object.entries(obrig)) if (vazio(v[k])) f[k] = `${rot}: obrigatório.`;
  if (v.aceita_teletrabalho === null || v.aceita_teletrabalho === undefined) f.aceita_teletrabalho = 'Informe se aceita teletrabalho.';
  if (v.aceita_teletrabalho === 1) {
    if (vazio(v.modalidade_teletrabalho)) f.modalidade_teletrabalho = 'Informe a modalidade (integral ou parcial).';
    if (vazio(v.condicoes_presencialidade)) f.condicoes_presencialidade = 'Informe a frequência/condições de presencialidade.';
  }
  if (v.possui_fc === null || v.possui_fc === undefined) f.possui_fc = 'Informe se há função comissionada vinculada.';
  if (v.possui_fc === 1) {
    if (!v.fc_nivel_id) f.fc_nivel_id = 'Selecione o nível da FC.';
    if (vazio(v.fc_denominacao)) f.fc_denominacao = 'Informe a denominação da função.';
  }
  if (v.inicio_inscricoes && v.fim_inscricoes && v.fim_inscricoes <= v.inicio_inscricoes) {
    f.fim_inscricoes = 'O fim das inscrições deve ser posterior ao início.';
  }
  return f;
}

function validarDesignados(db, unidadeId, { responsavel_id, substituto_id }) {
  const ehResp = (id) => db.prepare(
    `SELECT 1 FROM unidade_responsaveis ur JOIN usuarios u ON u.id = ur.usuario_id
     WHERE ur.usuario_id = ? AND ur.unidade_id = ? AND u.ativo = 1`,
  ).get(id, unidadeId);
  if (responsavel_id && !ehResp(responsavel_id)) throw erro.invalido('O responsável deve ser responsável ativo da unidade.', { responsavel_id: 'Usuário sem vínculo de responsável com a unidade.' });
  if (substituto_id && !ehResp(substituto_id)) throw erro.invalido('O substituto deve ser responsável ativo da unidade.', { substituto_id: 'Usuário sem vínculo de responsável com a unidade.' });
}

function gravarAvaliadores(db, user, vaga, ids) {
  if (!Array.isArray(ids)) throw erro.invalido('Lista de avaliadores inválida.');
  const novos = [...new Set(ids.map(Number))].filter(Boolean);
  for (const id of novos) {
    if (!db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND ativo = 1').get(id)) throw erro.invalido('Avaliador inexistente ou inativo.', { avaliadores: 'Usuário inválido.' });
  }
  const atuais = db.prepare('SELECT usuario_id FROM vaga_avaliadores WHERE vaga_id = ?').all(vaga.id).map((r) => r.usuario_id).sort();
  if (JSON.stringify(atuais) === JSON.stringify([...novos].sort())) return;
  db.prepare('DELETE FROM vaga_avaliadores WHERE vaga_id = ?').run(vaga.id);
  const ins = db.prepare('INSERT INTO vaga_avaliadores (vaga_id, usuario_id) VALUES (?,?)');
  for (const id of novos) ins.run(vaga.id, id);
  audit(db, user, 'vaga.avaliadores', 'vaga', vaga.id, { antes: atuais, depois: novos });
}

function avaliadoresDe(db, vagaId) {
  return db.prepare('SELECT u.id, u.nome FROM vaga_avaliadores va JOIN usuarios u ON u.id = va.usuario_id WHERE va.vaga_id = ? ORDER BY u.nome').all(vagaId);
}

function contagens(db, vagaId) {
  const rows = db.prepare('SELECT status, COUNT(*) AS n FROM candidaturas WHERE vaga_id = ? GROUP BY status').all(vagaId);
  const porStatus = Object.fromEntries(rows.map((r) => [r.status, r.n]));
  const total = rows.reduce((a, r) => a + r.n, 0);
  return { total, porStatus, validas: total - (porStatus.desistencia || 0) };
}

export default function vagasRouter(ctx) {
  const { db } = ctx;
  const r = Router();

  // Mural (RF02) com busca e filtros combináveis (RF03).
  r.get('/', (req, res) => {
    const { q, unidade, localidade, teletrabalho, fc, fc_nivel: fcNivel, situacao = 'abertas' } = req.query;
    let lista = listarVagasBase(db).map(decorarVaga);
    if (situacao === 'abertas') lista = lista.filter((v) => APRESENTACAO_ATIVA.includes(v.situacao));
    else if (situacao === 'encerradas') lista = lista.filter((v) => ['preenchida', 'encerrada', 'cancelada'].includes(v.situacao));
    else if (situacao === 'em_andamento') lista = lista.filter((v) => ['em_selecao', 'em_formalizacao'].includes(v.situacao));
    if (q && String(q).trim()) {
      const termos = String(q).toLowerCase().split(/\s+/).filter(Boolean);
      lista = lista.filter((v) => {
        const hay = [v.titulo, v.atividades, v.conhecimentos, v.habilidades, v.unidade_nome, v.unidade_sigla, v.localidade].join(' ').toLowerCase();
        return termos.every((t) => hay.includes(t));
      });
    }
    if (unidade) lista = lista.filter((v) => v.unidade_id === Number(unidade));
    if (localidade && String(localidade).trim()) lista = lista.filter((v) => (v.localidade || '').toLowerCase().includes(String(localidade).toLowerCase()));
    if (teletrabalho === 'sim') lista = lista.filter((v) => v.aceita_teletrabalho === 1);
    if (teletrabalho === 'nao') lista = lista.filter((v) => v.aceita_teletrabalho === 0);
    if (fc === 'sim') lista = lista.filter((v) => v.possui_fc === 1);
    if (fc === 'nao') lista = lista.filter((v) => v.possui_fc === 0);
    if (fcNivel) lista = lista.filter((v) => v.fc_nivel_id === Number(fcNivel));
    lista.sort((a, b) => (a.fim_inscricoes < b.fim_inscricoes ? -1 : 1));
    const minhas = new Map(db.prepare('SELECT vaga_id, id, protocolo, status FROM candidaturas WHERE usuario_id = ?').all(req.user.id).map((c) => [c.vaga_id, c]));
    res.json({
      vagas: lista.map((v) => ({
        id: v.id, titulo: v.titulo, unidade_sigla: v.unidade_sigla, unidade_nome: v.unidade_nome, localidade: v.localidade,
        quantidade: v.quantidade, aceita_teletrabalho: v.aceita_teletrabalho, modalidade_teletrabalho: v.modalidade_teletrabalho,
        possui_fc: v.possui_fc, fc_codigo: v.fc_codigo, fc_denominacao: v.fc_denominacao,
        inicio_inscricoes: v.inicio_inscricoes, fim_inscricoes: v.fim_inscricoes,
        situacao: v.situacao, situacao_rotulo: v.situacao_rotulo, minha_candidatura: minhas.get(v.id) || null,
      })),
    });
  });

  // "Minhas vagas — unidade" (tela 6): vagas das unidades que o usuário administra + vagas em que é avaliador.
  r.get('/minhas', (req, res) => {
    const doGestor = listarVagasPorUnidades(db, [...req.user.unidadesResp]);
    const avaliadas = vagasDoAvaliador(db, req.user.id).filter((v) => !doGestor.some((g) => g.id === v.id));
    const dec = (v, papel) => ({ ...decorarVaga(v), papel, contagem: contagens(db, v.id) });
    res.json({ vagas: [...doGestor.map((v) => dec(v, 'responsavel')), ...avaliadas.map((v) => dec(v, 'avaliador'))] });
  });

  r.get('/:id', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    const pode = gerencia(req.user, v);
    const avalia = avaliaVaga(db, req.user, v.id);
    if (v.status === 'rascunho' && !pode) throw erro.naoEncontrado('Vaga não encontrada.');
    const out = { vaga: decorarVaga(v), pode_gerenciar: pode, pode_ver_candidaturas: pode || avalia, pode_moderar: podeModerar(req.user) };
    const cand = db.prepare('SELECT id, protocolo, status FROM candidaturas WHERE vaga_id = ? AND usuario_id = ?').get(v.id, req.user.id);
    out.minha_candidatura = cand || null;
    out.esclarecimentos = db.prepare(
      "SELECT id, esclarecimento_publico AS texto, respondida_em FROM duvidas WHERE vaga_id = ? AND esclarecimento_publico IS NOT NULL ORDER BY respondida_em DESC",
    ).all(v.id);
    if (pode || avalia) {
      out.avaliadores = avaliadoresDe(db, v.id);
      out.contagem = contagens(db, v.id);
      out.selecionados = contarSelecionados(db, v.id);
    }
    res.json(out);
  });

  r.post('/', (req, res) => {
    const unidadeId = inteiro(req.body.unidade_id, { obrigatorio: true, campo: 'unidade' });
    if (!req.user.unidadesResp.has(unidadeId)) throw erro.proibido('Você não é responsável por esta unidade.');
    const campos = normalizar(req.body, db);
    campos.responsavel_id = campos.responsavel_id ?? req.user.id;
    validarDesignados(db, unidadeId, campos);
    const agora = clock.iso();
    const id = tx(db, () => {
      const cols = Object.keys(campos);
      const rs = db.prepare(
        `INSERT INTO vagas (unidade_id, criada_em, atualizada_em, ${cols.join(',')}) VALUES (?,?,?,${cols.map(() => '?').join(',')})`,
      ).run(unidadeId, agora, agora, ...cols.map((c) => campos[c] ?? null));
      const novo = Number(rs.lastInsertRowid);
      if (req.body.avaliadores) gravarAvaliadores(db, req.user, { id: novo }, req.body.avaliadores);
      audit(db, req.user, 'vaga.criada', 'vaga', novo, { titulo: campos.titulo ?? null });
      return novo;
    });
    res.status(201).json({ id });
  });

  r.put('/:id', (req, res) => {
    const atual = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, atual);
    if (VAGA_FINAIS.includes(atual.status)) throw erro.conflito('VAGA_ENCERRADA', 'A vaga está encerrada e não pode ser alterada. Se necessário, utilize a reabertura.');
    const patch = normalizar(req.body, db);
    if ('unidade_id' in req.body && Number(req.body.unidade_id) !== atual.unidade_id) throw erro.invalido('A unidade da vaga não pode ser alterada.');
    const agora = clock.iso();
    const resultado = tx(db, () => {
      const novo = { ...atual, ...patch };
      validarDesignados(db, atual.unidade_id, { responsavel_id: patch.responsavel_id, substituto_id: patch.substituto_id });
      const mudou = Object.keys(patch).filter((k) => (patch[k] ?? null) !== (atual[k] ?? null));
      const materiais = mudou.filter((k) => MATERIAIS[k]);
      if (atual.status !== 'rascunho') {
        const f = camposFaltantes(novo);
        if (Object.keys(f).length) throw erro.invalido('A vaga publicada deve permanecer com todos os campos obrigatórios.', f);
        const { total } = contagens(db, atual.id);
        const bloqueados = mudou.filter((k) => CRITERIOS.includes(k));
        if (total > 0 && bloqueados.length) {
          throw erro.conflito('CRITERIOS_BLOQUEADOS',
            'Após haver inscrições, critérios de análise, etapas e requisitos eliminatórios não podem ser alterados (a retificação depende de procedimento institucional expresso).',
            { campos: bloqueados });
        }
        const sit = decorarVaga(atual).situacao;
        if (mudou.includes('fim_inscricoes')) {
          if (sit === 'em_selecao' || sit === 'em_formalizacao') throw erro.conflito('USE_REABERTURA', 'O prazo já encerrou. Para reabrir inscrições, use "Reabrir" informando o motivo.');
          if (novo.fim_inscricoes < agora) throw erro.invalido('O fim das inscrições não pode ser anterior ao horário atual.', { fim_inscricoes: 'Não pode ser anterior ao horário atual.' });
        }
        if (mudou.includes('inicio_inscricoes') && sit !== 'aguardando_inicio') throw erro.conflito('INICIO_JA_OCORRIDO', 'O início das inscrições não pode ser alterado depois de iniciado.');
        if (mudou.includes('quantidade') && (novo.quantidade < contarSelecionados(db, atual.id) || novo.quantidade < atual.qtd_preenchida)) {
          throw erro.invalido('A quantidade não pode ser inferior ao número de selecionados/preenchidos.', { quantidade: 'Inferior a selecionados/preenchidos.' });
        }
      }
      if (mudou.length) {
        const cols = mudou.map((k) => `${k} = ?`).join(', ');
        const versao = materiais.length && atual.status !== 'rascunho' ? atual.versao + 1 : atual.versao;
        db.prepare(`UPDATE vagas SET ${cols}, versao = ?, atualizada_em = ? WHERE id = ?`).run(...mudou.map((k) => patch[k] ?? null), versao, agora, atual.id);
        audit(db, req.user, 'vaga.alterada', 'vaga', atual.id, {
          campos: Object.fromEntries(mudou.map((k) => [k, { antes: atual[k] ?? null, depois: patch[k] ?? null }])), material: materiais.length > 0,
        });
        if (materiais.length && atual.status !== 'rascunho') {
          const lista = materiais.map((k) => MATERIAIS[k]).join(', ');
          const inscritos = db.prepare(`SELECT id, usuario_id, protocolo FROM candidaturas WHERE vaga_id = ? AND status IN (${CAND_ABERTAS_COM_SELECIONADO.map((s) => `'${s}'`).join(',')})`).all(atual.id);
          for (const c of inscritos) {
            notificar(db, {
              evento: 'vaga_alterada', usuarioId: c.usuario_id, vagaId: atual.id, candidaturaId: c.id,
              assunto: `Oportunidade alterada — ${c.protocolo}`,
              texto: `A oportunidade "${novo.titulo}" teve alteração material nos seguintes itens: ${lista}. Confira o anúncio atualizado.`,
              caminho: `/vagas/${atual.id}`, chave: `vaga_alterada:${atual.id}:v${versao}:${c.usuario_id}`,
            });
          }
        }
      }
      if (req.body.avaliadores) gravarAvaliadores(db, req.user, atual, req.body.avaliadores);
      return { alterados: mudou };
    });
    res.json(resultado);
  });

  // RF04/RF05 — validação para publicação (a prévia é renderizada pelo cliente com os mesmos dados).
  r.get('/:id/validacao', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    res.json({ pendencias: camposFaltantes(v) });
  });

  r.post('/:id/publicar', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    if (v.status !== 'rascunho') throw erro.conflito('JA_PUBLICADA', 'A vaga já foi publicada.');
    const f = camposFaltantes(v);
    if (Object.keys(f).length) throw erro.invalido('Preencha os campos obrigatórios antes de publicar.', f);
    if (v.fim_inscricoes < clock.iso()) throw erro.invalido('O fim das inscrições já passou.', { fim_inscricoes: 'Deve ser futuro.' });
    tx(db, () => {
      const agora = clock.iso();
      db.prepare("UPDATE vagas SET status='publicada', publicada_em=?, atualizada_em=? WHERE id=?").run(agora, agora, v.id);
      audit(db, req.user, 'vaga.publicada', 'vaga', v.id, { titulo: v.titulo });
    });
    res.json({ ok: true });
  });

  // Rascunho nunca publicado pode ser excluído; anúncio publicado não (§10.3 regra 6).
  r.delete('/:id', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    if (v.status !== 'rascunho' || v.publicada_em) throw erro.conflito('EXCLUSAO_NAO_PERMITIDA', 'Anúncio publicado não pode ser excluído; use cancelamento ou encerramento.');
    tx(db, () => {
      db.prepare('DELETE FROM vaga_avaliadores WHERE vaga_id = ?').run(v.id);
      db.prepare('DELETE FROM duvidas WHERE vaga_id = ?').run(v.id);
      db.prepare('DELETE FROM vagas WHERE id = ?').run(v.id);
      audit(db, req.user, 'vaga.rascunho_excluido', 'vaga', v.id, { titulo: v.titulo });
    });
    res.json({ ok: true });
  });

  // Em seleção → Em formalização (seleção realizada, efetivação pendente).
  r.post('/:id/formalizacao', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    const sit = decorarVaga(v).situacao;
    if (sit !== 'em_selecao') throw erro.conflito('ESTADO_INVALIDO', 'A formalização só pode iniciar com as inscrições encerradas (vaga em seleção).');
    if (contarSelecionados(db, v.id) < 1) throw erro.conflito('SEM_SELECIONADOS', 'Registre ao menos um candidato como selecionado antes de iniciar a formalização.');
    tx(db, () => {
      db.prepare("UPDATE vagas SET status='em_formalizacao', atualizada_em=? WHERE id=?").run(clock.iso(), v.id);
      audit(db, req.user, 'vaga.formalizacao', 'vaga', v.id);
    });
    res.json({ ok: true });
  });

  // RF17 — preenchimento exige confirmação explícita; parcial não encerra as demais oportunidades.
  r.post('/:id/preenchimento', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    if (v.status !== 'em_formalizacao') throw erro.conflito('ESTADO_INVALIDO', 'O preenchimento só pode ser registrado com a vaga em formalização.');
    if (req.body.confirmo_efetivacao !== true) throw erro.invalido('Confirme explicitamente que as providências administrativas necessárias foram concluídas.', { confirmo_efetivacao: 'Confirmação obrigatória.' });
    const n = inteiro(req.body.quantidade, { obrigatorio: true, campo: 'quantidade preenchida' });
    const selecionados = contarSelecionados(db, v.id);
    if (v.qtd_preenchida + n > selecionados) throw erro.invalido(`Só é possível registrar preenchimento até o número de selecionados (${selecionados}); já preenchidas: ${v.qtd_preenchida}.`, { quantidade: 'Acima do número de selecionados.' });
    const completa = v.qtd_preenchida + n >= v.quantidade;
    const resultado = tx(db, () => {
      const agora = clock.iso();
      db.prepare('UPDATE vagas SET qtd_preenchida = qtd_preenchida + ?, atualizada_em = ? WHERE id = ?').run(n, agora, v.id);
      audit(db, req.user, 'vaga.preenchimento', 'vaga', v.id, { registradas: n, total: v.qtd_preenchida + n, de: v.quantidade });
      let notificados = 0;
      if (completa) {
        db.prepare("UPDATE vagas SET status='preenchida', encerrada_em=? WHERE id=?").run(agora, v.id);
        notificados = aplicarDesfechoGeral(db, req.user, v, { destino: 'nao_selecionado', motivo: 'Oportunidade preenchida', tipo: 'preenchimento' });
      }
      return { qtd_preenchida: v.qtd_preenchida + n, encerrada: completa, candidaturas_encerradas: notificados };
    });
    res.json(resultado);
  });

  // RF18 — encerramento sem preenchimento (motivo obrigatório).
  r.post('/:id/encerrar', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    const motivo = texto(req.body.motivo, { obrigatorio: true, max: 1000, campo: 'motivo' });
    const sit = decorarVaga(v).situacao;
    if (!['inscricoes_abertas', 'em_selecao', 'em_formalizacao'].includes(sit)) throw erro.conflito('ESTADO_INVALIDO', 'Nesta situação, a vaga só pode ser cancelada.');
    const n = tx(db, () => {
      const agora = clock.iso();
      db.prepare("UPDATE vagas SET status='encerrada', motivo_desfecho=?, encerrada_em=?, atualizada_em=? WHERE id=?").run(motivo, agora, agora, v.id);
      audit(db, req.user, 'vaga.encerrada', 'vaga', v.id, { motivo, qtd_preenchida: v.qtd_preenchida });
      return aplicarDesfechoGeral(db, req.user, v, { destino: 'nao_selecionado', motivo, tipo: 'encerramento' });
    });
    res.json({ ok: true, candidaturas_encerradas: n });
  });

  // RF19 — cancelamento exige motivo e comunica candidatos. Gestão funcional também pode moderar.
  r.post('/:id/cancelar', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    if (!gerencia(req.user, v) && !podeModerar(req.user)) throw erro.proibido('Você não tem autorização para cancelar esta vaga.');
    const motivo = texto(req.body.motivo, { obrigatorio: true, max: 1000, campo: 'motivo' });
    const sit = decorarVaga(v).situacao;
    if (['rascunho', 'preenchida', 'encerrada', 'cancelada'].includes(sit)) throw erro.conflito('ESTADO_INVALIDO', 'Esta vaga não pode ser cancelada na situação atual.');
    const n = tx(db, () => {
      const agora = clock.iso();
      db.prepare("UPDATE vagas SET status='cancelada', motivo_desfecho=?, encerrada_em=?, atualizada_em=? WHERE id=?").run(motivo, agora, agora, v.id);
      audit(db, req.user, gerencia(req.user, v) ? 'vaga.cancelada' : 'vaga.cancelada_moderacao', 'vaga', v.id, { motivo });
      const total = aplicarDesfechoGeral(db, req.user, v, { destino: 'encerrada_cancelamento', motivo, tipo: 'cancelamento' });
      if (!gerencia(req.user, v)) {
        avisarResponsaveis(db, v, {
          evento: 'vaga_cancelada_moderacao', assunto: `Vaga cancelada pela gestão — ${v.titulo}`,
          texto: `A oportunidade "${v.titulo}" foi cancelada pela gestão funcional. Motivo: ${motivo}`, caminho: `/vagas/${v.id}`, chavePrefixo: `cancel_mod:${v.id}`,
        });
      }
      return total;
    });
    res.json({ ok: true, candidaturas_encerradas: n });
  });

  // §10.3 regra 5 — reabertura registra motivo e notifica envolvidos.
  r.post('/:id/reabrir', (req, res) => {
    const v = carregarVaga(db, req.params.id);
    exigirGerencia(req.user, v);
    const motivo = texto(req.body.motivo, { obrigatorio: true, max: 1000, campo: 'motivo' });
    const novoFim = dataIso(req.body.novo_fim, 'novo fim');
    const sit = decorarVaga(v).situacao;
    const agora = clock.iso();
    if (!['encerrada', 'em_selecao'].includes(sit)) throw erro.conflito('ESTADO_INVALIDO', 'Somente vagas encerradas ou em seleção (prazo vencido) podem ser reabertas.');
    if (sit === 'em_selecao' && !novoFim) throw erro.invalido('Informe o novo fim das inscrições.', { novo_fim: 'Obrigatório.' });
    if (novoFim && novoFim <= agora) throw erro.invalido('O novo fim deve ser futuro.', { novo_fim: 'Deve ser futuro.' });
    tx(db, () => {
      const fim = novoFim || v.fim_inscricoes;
      db.prepare("UPDATE vagas SET status='publicada', fim_inscricoes=?, motivo_desfecho=NULL, encerrada_em=NULL, versao=versao+1, atualizada_em=? WHERE id=?").run(fim, agora, v.id);
      audit(db, req.user, 'vaga.reaberta', 'vaga', v.id, { motivo, novo_fim: novoFim });
      const envolvidos = new Set(db.prepare("SELECT usuario_id FROM candidaturas WHERE vaga_id = ? AND status <> 'desistencia'").all(v.id).map((c) => c.usuario_id));
      db.prepare('SELECT usuario_id FROM vaga_avaliadores WHERE vaga_id = ?').all(v.id).forEach((a) => envolvidos.add(a.usuario_id));
      for (const uid of envolvidos) {
        notificar(db, {
          evento: 'vaga_reaberta', usuarioId: uid, vagaId: v.id, assunto: `Oportunidade reaberta — ${v.titulo}`,
          texto: `A oportunidade "${v.titulo}" foi reaberta. Motivo: ${motivo}.${novoFim ? ' Novo prazo de inscrições registrado no anúncio.' : ''}`,
          caminho: `/vagas/${v.id}`, chave: `vaga_reaberta:${v.id}:v${v.versao + 1}:${uid}`,
        });
      }
    });
    res.json({ ok: true });
  });

  return r;
}
