# Classificados Internos do TRT11
## PRD — Documento de Requisitos do Produto

> Minuta para validação institucional. As definições são propostas de requisitos, não descrição de sistemas ou procedimentos existentes.

## 1. Identificação

| Item | Definição proposta |
|---|---|
| Nome | Classificados Internos do TRT11 |
| Natureza | Aplicação web de acesso interno |
| Finalidade | Divulgar oportunidades e apoiar seleções internas simplificadas |
| Público inicial | Servidores do TRT11 e responsáveis autorizados pelas unidades |
| Unidade demandante | A definir |
| Gestão do produto | A definir institucionalmente |
| Responsabilidade técnica | A definir |
| Versão inicial | MVP — produto mínimo viável |
| Acesso | Autenticação institucional, conforme infraestrutura disponível |

### 1.1. Visão

Para as unidades que desejam divulgar oportunidades e os servidores interessados, o Classificados Internos do TRT11 será um ponto único de consulta, inscrição e acompanhamento, permitindo realizar seleções internas simplificadas de forma organizada, rastreável e com baixa complexidade operacional.

O produto será um “LinkedIn interno lite”, restrito a vagas e candidaturas: sem rede social, feed, conexões, recomendações algorítmicas ou perfis profissionais complexos.

### 1.2. Delimitação institucional

A plataforma não deverá, por si só:

- Autorizar movimentações ou alterar lotações.
- Designar ou dispensar funções comissionadas.
- Conceder teletrabalho.
- Substituir procedimentos ou atos administrativos exigíveis.
- Criar direito à movimentação, à função ou ao regime anunciado.

O anúncio deve distinguir a oportunidade das providências necessárias à sua efetivação. Teletrabalho anunciado não representa concessão automática.

## 2. Problema e necessidades

### 2.1. Hipótese de problema

A demanda indica necessidade de canal centralizado para divulgação de oportunidades e organização das candidaturas. Antes do desenvolvimento, validar como ocorrem atualmente divulgação, inscrições, comunicações, entrevistas, registros e autorizações. Não se presume a existência ou inexistência de solução equivalente.

### 2.2. Necessidades por público

| Público | Necessidade |
|---|---|
| Servidor interessado | Encontrar oportunidades e compreender suas condições |
| Candidato inscrito | Acompanhar sua candidatura e receber comunicações |
| Unidade anunciante | Divulgar requisitos e organizar interessados |
| Responsável pela seleção | Analisar inscrições, agendar entrevistas e registrar desfechos |
| Gestão do produto | Administrar acessos, acompanhar utilização e assegurar regras comuns |

## 3. Objetivos e indicadores

### 3.1. Objetivos do MVP

1. Centralizar oportunidades internas.
2. Padronizar anúncios.
3. Permitir inscrição eletrônica com confirmação.
4. Organizar candidaturas por vaga.
5. Disponibilizar canal de dúvidas.
6. Apoiar entrevistas.
7. Notificar candidatos sobre eventos relevantes.
8. Registrar preenchimento ou encerramento.
9. Preservar histórico mínimo de ações e decisões.

### 3.2. Indicadores propostos

As metas serão pactuadas após o piloto, sem pressupor ganhos não medidos.

| Indicador | Apuração |
|---|---|
| Vagas publicadas | Quantidade por período e unidade |
| Vagas preenchidas | Quantidade encerrada como preenchida |
| Inscrições por vaga | Inscrições válidas por oportunidade |
| Tempo até o primeiro inscrito | Primeira inscrição menos publicação |
| Tempo até o encerramento | Encerramento menos publicação |
| Candidaturas sem desfecho comunicado | Inscrições encerradas sem comunicação correspondente |
| Entrega de e-mails | Mensagens aceitas pelo serviço, separadas de falhas |
| Satisfação | Avaliação simples após uso |

A aceitação de e-mail pelo serviço não comprova leitura pelo destinatário.

## 4. Princípios de desenho

- Poucas telas e formulários curtos.
- Condições essenciais visíveis antes da inscrição.
- Cadastro profissional mínimo.
- Critérios apresentados previamente.
- Avaliação humana, sem classificação automática por IA.
- Acesso restrito às candidaturas.
- Registro de alterações relevantes.
- Reutilização de serviços institucionais disponíveis.
- Distinção entre seleção, formalização e preenchimento.

## 5. Perfis e permissões

| Perfil | Permissões | Restrições |
|---|---|---|
| Servidor | Consultar, inscrever-se, enviar dúvidas, acompanhar e desistir | Não acessa candidaturas alheias |
| Responsável pela unidade | Criar e administrar vagas da unidade, analisar e encerrar | Não acessa outras unidades sem autorização |
| Avaliador | Analisar candidatos das vagas vinculadas | Não publica nem administra acessos por padrão |
| Gestor funcional | Administrar parâmetros, permissões e moderação | Acesso pessoal conforme necessidade funcional |
| Administrador técnico | Infraestrutura, configuração e suporte | Não atua como selecionador por padrão |

### 5.1. Regras de autorização

- Autenticação não autoriza publicar por qualquer unidade.
- O vínculo responsável–unidade será cadastrado ou obtido de fonte validada.
- Toda vaga terá responsável principal; poderá ter substituto e avaliadores.
- A unidade de origem não será notificada automaticamente da inscrição no MVP.
- Eventual ciência da chefia será definida institucionalmente e informada previamente ao candidato.

## 6. Escopo

### 6.1. Incluído no MVP

- Autenticação institucional.
- Mural, busca e filtros.
- Cadastro e publicação de anúncios.
- Inscrição eletrônica e painel de candidaturas.
- Dúvidas e respostas.
- Agendamento manual de entrevistas.
- Notificações por e-mail.
- Seleção, formalização e preenchimento.
- Histórico e indicadores básicos.

### 6.2. Fora do escopo inicial

- Rede social, conexões e feed.
- Currículo público permanente.
- Ranking e recomendação por IA.
- Banco de talentos independente das vagas.
- Aplicativo móvel nativo.
- Movimentação funcional automática.
- Integração obrigatória com calendários ou processo administrativo.
- Gestão de provas, recursos ou concursos.
- Divulgação externa.
- Avaliação de desempenho funcional.

Exigências administrativas adicionais permanecem no procedimento institucional correspondente.

## 7. Cadastro do anúncio

| Campo | Obrigatório | Regra |
|---|---|---|
| Título | Sim | Identificação objetiva da oportunidade |
| Unidade | Sim | Cadastro institucional |
| Localidade | Sim | Município e local, quando pertinente |
| Quantidade de oportunidades | Sim | Inteiro maior que zero |
| Descrição das atividades | Sim | Texto objetivo |
| Aceita teletrabalho? | Sim | Sim ou não |
| Modalidade de teletrabalho | Condicional | Integral ou parcial, quando admitido |
| Condições de presencialidade | Condicional | Frequência ou condições aplicáveis |
| Possui função comissionada? | Sim | Sim ou não |
| Nível da FC | Condicional | Tabela validada institucionalmente |
| Denominação da função | Condicional | Obrigatória quando houver FC vinculada |
| Condições relativas à função | Não | Disponibilidade e formalização |
| Conhecimentos desejáveis | Sim | Lista ou texto estruturado |
| Habilidades desejáveis | Sim | Lista ou texto estruturado |
| Experiência desejável | Sim | Admitir “não exigida” |
| Critérios de análise | Sim | Critérios orientadores da avaliação |
| Etapas previstas | Sim | Análise e entrevista opcional |
| Início das inscrições | Sim | Data e horário |
| Fim das inscrições | Sim | Data e horário |
| Previsão de conclusão | Não | Data indicativa |
| Responsável | Sim | Usuário autorizado |
| Informações complementares | Não | Campo livre |
| Referência administrativa | Não | Identificador de expediente, se houver |

### 7.1. Função comissionada

Distinguir oportunidades sem função e com função vinculada. Possibilidade futura de função deve ser expressamente identificada e submetida à política de publicação, nunca apresentada como garantia.

Não exibir valores remuneratórios no MVP, evitando manutenção de tabelas e informação desatualizada.

### 7.2. Conhecimentos, habilidades e experiência

- Conhecimentos: conteúdos e ferramentas conhecidos.
- Habilidades: capacidades de aplicação no trabalho.
- Experiência: vivências relacionadas às atividades.

Exemplo ilustrativo: conhecimentos em planilhas e redação administrativa; habilidades de organização e comunicação escrita; experiência em rotinas administrativas ou relatórios.

Requisitos eliminatórios, se houver, devem aparecer separadamente das características desejáveis.

## 8. Jornadas

### 8.1. Publicação

1. Acessar a aplicação.
2. Selecionar “Nova vaga”.
3. Preencher anúncio.
4. Visualizar prévia.
5. Confirmar publicação.
6. Disponibilizar conforme o período.
7. Acompanhar inscrições e dúvidas.

Proposta: publicação direta por responsáveis previamente autorizados. Se exigida aprovação prévia, incluir etapa sem presumir a área competente.

### 8.2. Inscrição

1. Consultar mural e abrir anúncio.
2. Conferir atividades, condições, critérios e prazos.
3. Selecionar “Inscrever-me”.
4. Conferir dados institucionais.
5. Informar experiência e aderência.
6. Confirmar ciência das condições e do aviso de privacidade.
7. Concluir inscrição.
8. Receber comprovante na aplicação e por e-mail.
9. Acompanhar “Minhas candidaturas”.

### 8.3. Seleção

1. Consultar inscritos.
2. Analisar conforme critérios publicados.
3. Registrar observações profissionais pertinentes.
4. Convidar para entrevista, se prevista.
5. Registrar resultado e comunicar desfechos.
6. Encaminhar providências administrativas fora da aplicação.
7. Confirmar efetivação e marcar preenchimento.

### 8.4. Dúvidas

1. Usuário envia pergunta privada.
2. Responsável recebe aviso e responde.
3. Solicitante recebe notificação.
4. Quando útil, publicar versão impessoal de esclarecimento geral.

A mensagem original permanece privada. Esclarecimentos públicos não expõem identidade nem detalhes da candidatura.

## 9. Requisitos funcionais e aceite

| ID | Requisito | Critério de aceite |
|---|---|---|
| RF01 | Autenticação | Não autenticado não acessa vagas ou candidaturas |
| RF02 | Mural | Exibe título, unidade, localidade, teletrabalho, FC, prazo e situação |
| RF03 | Busca e filtros | Combina texto, unidade, localidade, teletrabalho e FC |
| RF04 | Cadastro | Bloqueia publicação sem campos obrigatórios |
| RF05 | Prévia | Permite visualizar antes de publicar |
| RF06 | Prazo | Aceita inscrições apenas no intervalo |
| RF07 | Inscrição | Gera identificador e confirmação persistida |
| RF08 | Unicidade | Impede inscrição duplicada na mesma vaga |
| RF09 | Painel do candidato | Exibe inscrições, situações, entrevistas e comunicações |
| RF10 | Painel da unidade | Lista inscritos e filtra por etapa |
| RF11 | Dúvidas | Envia e responde com acesso restrito |
| RF12 | Entrevista | Propõe data, horário, duração, formato e local/link |
| RF13 | Confirmação | Permite confirmar ou pedir reagendamento |
| RF14 | E-mail | Eventos geram mensagens e registro |
| RF15 | Desistência | Registra e confirma desistência |
| RF16 | Resultado | Registra selecionados e demais desfechos |
| RF17 | Preenchimento | Exige confirmação explícita da efetivação |
| RF18 | Encerramento sem preenchimento | Exige motivo |
| RF19 | Cancelamento | Exige motivo e comunica candidatos |
| RF20 | Auditoria | Registra autor, ação, data, hora e entidade |
| RF21 | Alteração | Preserva histórico e comunica mudanças materiais |
| RF22 | Indicadores | Totais básicos sem exposição indevida |

## 10. Estados e regras de negócio

### 10.1. Situações da vaga

```text
Rascunho
  → Publicada — aguardando início (quando aplicável)
  → Inscrições abertas
  → Em seleção
  → Em formalização
  → Preenchida

Desfechos alternativos:
  → Encerrada sem preenchimento
  → Cancelada
```

- O prazo encerra inscrições, não a seleção.
- Formalização indica seleção realizada com efetivação pendente.
- Preenchimento exige confirmação das providências necessárias.
- Para múltiplas oportunidades, registrar quantidade preenchida.
- Preenchimento parcial não encerra oportunidades restantes.
- Cancelamento e encerramento sem preenchimento exigem motivo.

### 10.2. Situações da candidatura

- Inscrição recebida.
- Em análise.
- Entrevista proposta.
- Entrevista confirmada.
- Entrevista realizada.
- Selecionado.
- Não selecionado.
- Desistência.
- Encerrada por cancelamento da vaga.

Reagendamento é evento da entrevista e não apaga histórico.

### 10.3. Regras complementares

1. Candidato não acessa dados ou avaliações dos demais.
2. Alterações materiais geram aviso aos inscritos.
3. Não reduzir prazo para antes do horário atual.
4. Mudança de critérios após inscrições deve ser bloqueada ou seguir procedimento expresso de retificação.
5. Reabertura registra motivo e notifica envolvidos.
6. Não excluir definitivamente anúncio publicado pela interface comum.
7. Não classificar automaticamente por palavras-chave.
8. Selecionados não superam oportunidades sem alteração formal.
9. Observações internas vinculam-se às atividades e aos critérios.
10. Encerramento produz desfecho para todas as candidaturas ativas.

## 11. Dados da inscrição

| Dado | Forma proposta |
|---|---|
| Nome | Identidade institucional, se disponível |
| Identificador funcional | Fonte institucional ou cadastro validado |
| E-mail institucional | Canal principal |
| Unidade atual | Cadastro ou informação do usuário |
| Cargo/especialidade | Quando necessário à elegibilidade |
| Resumo profissional | Texto curto |
| Conhecimentos e experiências | Texto direcionado à vaga |
| Apresentação de interesse | Campo breve |
| Data e hora | Geração automática |

O MVP utiliza formulário textual, sem exigir currículo anexo. Anexos dependerão de necessidade demonstrada e de requisitos próprios de segurança e retenção.

Aplicar minimização dos dados. Base legal, retenção e responsabilidades devem ser definidas institucionalmente; a marcação de aceite não substitui essa análise.

## 12. Entrevistas

### 12.1. Campos

- Candidato e entrevistadores.
- Data, horário e fuso explícito.
- Duração.
- Modalidade presencial ou remota.
- Local ou link.
- Orientações e situação.

### 12.2. Fluxo

- Responsável propõe horário.
- Candidato recebe aviso e confirma ou solicita reagendamento.
- Responsável confirma nova proposta, quando necessário.
- Alterações geram avisos e preservam histórico.
- Aplicação alerta para sobreposição de entrevistas nela registradas.

Não se pressupõe acesso à agenda completa. Integração com calendário é evolução opcional.

## 13. Notificações

| Evento | Destinatário | Conteúdo mínimo |
|---|---|---|
| Inscrição | Candidato | Vaga, identificador e acesso |
| Nova inscrição | Responsável | Aviso ou resumo configurável |
| Nova dúvida | Responsável | Aviso e acesso |
| Resposta | Solicitante | Aviso e acesso |
| Entrevista proposta | Candidato | Data, horário, fuso e confirmação |
| Confirmação/reagendamento | Responsável | Situação atual |
| Alteração/cancelamento da entrevista | Participantes | Nova condição |
| Alteração material da vaga | Inscritos ativos | Resumo |
| Resultado | Candidato | Desfecho individual |
| Cancelamento da vaga | Inscritos | Motivo e situação |
| Desistência | Candidato e responsável | Confirmação |

### 13.1. Regras

- Mensagens individuais, sem expor destinatários.
- Conteúdo mínimo; detalhes após autenticação.
- Processamento assíncrono.
- Registro de tentativas e falhas.
- Retentativas limitadas e configuráveis.
- Proteção contra duplicação.
- Histórico da aplicação como referência mesmo diante de falha no e-mail.

## 14. Telas

1. Mural de vagas.
2. Detalhe da vaga.
3. Inscrição.
4. Minhas candidaturas.
5. Detalhe da candidatura.
6. Minhas vagas — unidade.
7. Criar/editar anúncio.
8. Candidatos da vaga.
9. Análise individual.
10. Entrevistas.
11. Dúvidas.
12. Administração.

### 14.1. Esboço do anúncio

```text
OPORTUNIDADE PARA ATUAÇÃO NA UNIDADE [NOME]

Unidade: [...]
Localidade: [...]
Oportunidades: [...]
Teletrabalho: Sim/Não — condições [...]
Função comissionada: Sim/Não — FC [...]
Inscrições até: [data, horário e fuso]

ATIVIDADES
[...]
CONHECIMENTOS DESEJÁVEIS
[...]
HABILIDADES DESEJÁVEIS
[...]
EXPERIÊNCIA DESEJÁVEL
[...]
CRITÉRIOS E ETAPAS
[...]

[Inscrever-me] [Enviar dúvida]

A inscrição e a seleção não substituem autorizações
nem atos administrativos aplicáveis.
```

## 15. Requisitos não funcionais

Parâmetros quantitativos são propostas sujeitas à validação de capacidade e ambiente.

| Categoria | Requisito |
|---|---|
| Usabilidade | Poucos passos e ausência de cadastro extenso |
| Responsividade | Computador e navegador móvel |
| Acessibilidade | Teclado, rótulos, contraste e mensagens compreensíveis; critérios de homologação definidos |
| Desempenho | Meta inicial de até 3 segundos em operações comuns, no cenário de carga acordado |
| Segurança | Autorização no servidor em toda operação protegida |
| Sessão | Expiração e encerramento conforme política institucional |
| Comunicação | Conexão protegida |
| Integridade | Persistência consistente de inscrições e desfechos |
| Auditoria | Eventos críticos rastreáveis e protegidos |
| Continuidade | Backup e teste de restauração |
| Observabilidade | Erros, filas e falhas monitorados |
| Manutenção | Parâmetros administrativos configuráveis quando viável |
| Retenção | Prazos definidos antes da produção |

### 15.1. Testes obrigatórios

- Acesso à candidatura alheia.
- Administração de vaga de outra unidade.
- Duplo clique na inscrição.
- Inscrição no limite do prazo.
- Falha de e-mail após confirmação.
- Agendamento concorrente.
- Alteração de vaga com inscritos.
- Cancelamento com entrevistas futuras.
- Preenchimento parcial.
- Troca ou desligamento do responsável.
- Restauração de backup.

## 16. Privacidade, vieses e salvaguardas

| Risco ou viés | Salvaguarda |
|---|---|
| Favorecimento por proximidade | Critérios publicados e fundamento registrado |
| Viés por unidade de origem | Avaliação pelas atividades e critérios |
| Confusão entre desejável e eliminatório | Campos separados |
| Promessa indevida de FC/teletrabalho | Condições e avisos padronizados |
| Exposição da candidatura | Acesso restrito e ausência de lista pública |
| Dados irrelevantes | Formulário mínimo e orientação |
| Mudança de critérios | Histórico, comunicação e retificação |
| Seleção por palavras-chave | Ausência de ranking automático |
| Preenchimento prematuro | Separação entre seleção, formalização e preenchimento |

As salvaguardas não eliminam subjetividade; tornam o processo mais verificável.

### 16.1. Definições prévias à produção

- Finalidade de cada categoria de dado.
- Base legal aplicável.
- Perfis autorizados.
- Prazos de guarda.
- Atendimento aos direitos dos titulares.
- Exportação e compartilhamento.
- Tratamento de logs e backups.
- Responsáveis por incidentes.

## 17. Critérios de conclusão do MVP

1. Unidade autorizada publica vaga.
2. Servidor localiza e se inscreve.
3. Inscrição é única e persistida.
4. Candidato recebe confirmação e acompanha situação.
5. Unidade responde a dúvida.
6. Entrevista pode ser proposta, confirmada e reagendada.
7. Responsável registra resultado e preenchimento.
8. Todos os inscritos recebem desfecho.
9. Permissões bloqueiam acesso indevido.
10. Ações críticas são auditadas.
11. Falhas de e-mail são identificáveis e tratáveis.
12. Aviso de privacidade e retenção estão aprovados.
13. Testes funcionais, de segurança e acessibilidade foram concluídos.

## Referências de apoio mencionadas na minuta original

- Lei Geral de Proteção de Dados Pessoais: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm
- CNJ — Teletrabalho: https://www.cnj.jus.br/transparencia-cnj/gestao-de-pessoas/teletrabalho/
- TRT11 — Teletrabalho: https://portal.trt11.jus.br/index.php/transparencia/informacoes-sobre-pessoal/teletrabalho

Este arquivo corresponde ao PRD. O detalhamento para acompanhar o DOD, apresentado separadamente na resposta original, não integra este arquivo.
