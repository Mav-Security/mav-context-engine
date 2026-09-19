'use strict';

/**
 * referential-integrity.js — G4 do PLAN_CTX_GUARDRAILS_CUD.
 *
 * O que este módulo impede: `DELETE` de pai gravável sem action própria
 * (`Systems`, `Sources`, `Rules`, `RuleMatrices`) apagar o pai e deixar as filhas apontando para o
 * nada — hoje, sem ele, o CAP executa o DELETE e o órfão só aparece quando
 * alguém tenta ler o histórico.
 *
 * ══ O PRINCÍPIO (a decisão é por CLASSE, não caso a caso — PLAN §3.3) ══
 *   histórico/auditável  → BLOQUEIA  (409 com contagem; "desative, não exclua")
 *   estado operacional   → LIMPA     (apaga junto; não há trilha a preservar)
 *   diálogo do usuário   → ANULA     (fk := NULL e a LINHA SOBREVIVE — o valor
 *                                     de auditoria dela não depende do pai)
 *   linha terminal de fila → BLOQUEIA_ATIVOS_ANULA_TERMINAIS (bloqueia em voo,
 *                                     anula o terminal; "NULL = legado" é a
 *                                     semântica documentada de Jobs)
 *   Composition existente → mantida  (deep-delete deliberado do ADR-0024)
 * Fila ATIVA (QUEUED/RUNNING) sempre BLOQUEIA: job em voo não perde o alvo.
 *
 * `CHILD_EDGES` é FONTE ÚNICA — consumida pelos handlers de DELETE **e** pelo
 * teste dirigido pelo CSN (`test/lib/test-referential-map.js`), que enumera as
 * arestas do modelo e falha se alguma não estiver classificada aqui. É essa
 * dupla leitura que impede o mapa de defasar quando o schema crescer. Para
 * `AiConversations`, o mapa classifica e o handler de `deleteConversation`
 * executa a árvore: a action é a porta de escrita desse pai `@readonly`.
 *
 * Isolamento (P2 / invariante 8): um container HDI por assinante é a fronteira,
 * então nenhum SELECT daqui acrescenta filtro de tenant — não há discriminador
 * a acrescentar, e inventar um seria falso isolamento.
 */

const cds = require('@sap/cds');

/** Modos de aresta. */
const BLOQUEIA = 'BLOQUEIA';
const LIMPA = 'LIMPA';
const BLOQUEIA_ATIVOS_ANULA_TERMINAIS = 'BLOQUEIA_ATIVOS_ANULA_TERMINAIS';

/**
 * `ANULA` — anular puro: a FK do filho vira nula e a LINHA SOBREVIVE.
 *
 * Modo próprio, e não reuso de `BLOQUEIA_ATIVOS_ANULA_TERMINAIS`: aquele carrega
 * uma checagem de job ativo (`activeWhere`) que não tem sentido para conversa, e
 * reusá-lo obrigaria a inventar um `activeWhere` vazio — mecanismo sem defeito
 * para fechar, que a próxima pessoa leria como bloqueio esquecido.
 *
 * A distinção que importa está em `LIMPA`: lá o filho é EVIDÊNCIA, que sem o pai
 * deixa de significar; aqui o filho é o DIÁLOGO, cujo valor de auditoria — quem
 * perguntou o quê, o que o assistente respondeu, quanto custou — não depende de
 * o cadastro continuar existindo.
 */
const ANULA = 'ANULA';

/** Fila em voo: enquanto o job não é terminal, o alvo dele não pode sumir. */
const JOB_ATIVO = { status: { in: ['QUEUED', 'RUNNING'] } };

/**
 * Pais e arestas vêm de `CHILD_EDGES` (pais = tamanho do array; arestas = soma
 * dos `edges.length`), na ordem em que aparecem na mensagem.
 * A justificativa curta de cada BLOQUEIA é o que impede a próxima pessoa de
 * "simplificar" o mapa sem saber o que está desligando.
 */
const CHILD_EDGES = [
  {
    parent: 'mav.context.Systems',
    edges: [
      // Âncora do wizard: desanexar é ato explícito do admin (PATCH system=null).
      { entity: 'mav.context.Sources', fk: 'system_ID', mode: BLOQUEIA, label: 'Sources' },
      // Escopo de conversa do copiloto (IA-F1c) — ANULA, e a escolha é o
      // oposto da regra do resto do mapa DE PROPÓSITO. Nas outras arestas o
      // filho é evidência que exige o pai vivo para significar alguma coisa;
      // aqui o filho é o DIÁLOGO, cujo valor de auditoria (quem perguntou o
      // quê, o que o assistente respondeu, quanto custou) não depende do
      // cadastro continuar existindo. BLOQUEIA transformaria "conversei sobre
      // este sistema uma vez" em impedimento permanente de excluí-lo — o
      // copiloto viraria uma trava no cadastro. A conversa SOBREVIVE com o
      // escopo nulo e a tela mostra "(recorte removido)", que é o que o
      // db/schema.cds e o PLAN da IA-F1c (R5) sempre prometeram.
      { entity: 'mav.context.AiConversations', fk: 'system_ID', mode: ANULA, label: 'AiConversations' },
    ],
  },
  {
    parent: 'mav.context.Sources',
    edges: [
      // Histórico imutável de ingestão; remediação é `enabled=false`, não excluir.
      { entity: 'mav.context.Events', fk: 'source_ID', mode: BLOQUEIA, label: 'Events' },
      // Registro de auditoria de evidência (quem extraiu o quê, quando).
      { entity: 'mav.context.Extractions', fk: 'source_ID', mode: BLOQUEIA, label: 'Extractions' },
      // Escopo de matriz passa pelo ciclo editorial (draft-flip); limpar por
      // baixo burlaria a publicação.
      { entity: 'mav.context.MatrixSources', fk: 'source_ID', mode: BLOQUEIA, label: 'MatrixSources' },
      { entity: 'mav.context.Jobs', fk: 'source_ID', mode: BLOQUEIA_ATIVOS_ANULA_TERMINAIS, label: 'Jobs', activeWhere: JOB_ATIVO },
      // Lease do estágio (ADR-0036 r.3): otimização de execução, não histórico —
      // bloquear a exclusão de uma fonte porque alguém a está classificando
      // seria transformar uma trava de eficiência em regra de negócio.
      { entity: 'mav.context.ClassifyLeases', fk: 'source_ID', mode: LIMPA, label: 'ClassifyLeases' },
      // F6b — o arquivo de conformidade. Esta aresta NÃO é redundante com
      // `Events`: é justamente o expurgo (que só acontece porque a janela foi
      // arquivada) que zera os `Events` e volta a tornar a fonte excluível.
      // Sem BLOQUEIA aqui, apagar a fonte órfãos os objetos de 365 dias no
      // bucket — e o replay perde a fonte de destino. Vale "desative, não
      // exclua"; objeto de extração não conta (nasce com `source` nulo).
      { entity: 'mav.context.ObjectRegistry', fk: 'source_ID', mode: BLOQUEIA, label: 'ObjectRegistry' },
      // F6b — RAW ainda não arquivado: a ÚNICA cópia do payload cru daquelas
      // linhas. `LIMPA` seria destruição silenciosa do que a frente inteira
      // existe para preservar. Na prática `Events` bloqueia antes (staging tem
      // FK-chave para o evento), e a redundância é deliberada: se um dia o
      // staging passar a viver sem o `Events` dono, esta aresta já está de pé.
      { entity: 'mav.context.RawStaging', fk: 'source_ID', mode: BLOQUEIA, label: 'RawStaging' },
      // Estado operacional puro: a janela se refaz sozinha na próxima varredura.
      { entity: 'mav.context.CooldownStates', fk: 'source_ID', mode: LIMPA, label: 'CooldownStates' },
      // Irmã por atributos (E2): mesmo regime, e pelo mesmo motivo — o que ela
      // guarda é "já avisamos desta combinação de valores", que a próxima
      // detecção refaz. Bloquear a exclusão da fonte por causa de uma janela de
      // supressão seria prender o cadastro a um estado descartável.
      { entity: 'mav.context.SuppressionStates', fk: 'source_ID', mode: LIMPA, label: 'SuppressionStates' },
      // Escopo de conversa (IA-F1c): diálogo sobrevive ao cadastro — ver a
      // justificativa completa na aresta homônima de `Systems`.
      { entity: 'mav.context.AiConversations', fk: 'source_ID', mode: ANULA, label: 'AiConversations' },
    ],
  },
  {
    parent: 'mav.context.Rules',
    edges: [
      // Desvincular primeiro (o guard de conteúdo managed continua na frente).
      { entity: 'mav.context.MatrixRules', fk: 'rule_ID', mode: BLOQUEIA, label: 'MatrixRules' },
      // Achado explicável exige a regra viva: sem ela, o "porquê" morre.
      { entity: 'mav.context.Findings', fk: 'rule_ID', mode: BLOQUEIA, label: 'Findings' },
      { entity: 'mav.context.CooldownStates', fk: 'rule_ID', mode: LIMPA, label: 'CooldownStates' },
      // Idem por atributos (E2): sem a regra, a janela dela não descreve nada.
      { entity: 'mav.context.SuppressionStates', fk: 'rule_ID', mode: LIMPA, label: 'SuppressionStates' },
      // Estado de janela de agregação (ADR-0035): contador não é histórico —
      // sem a regra ele é lixo, e bloquear a exclusão por causa de uma contagem
      // em curso seria "não dá para apagar a regra porque ela está contando".
      { entity: 'mav.context.AggregateStates', fk: 'rule_ID', mode: LIMPA, label: 'AggregateStates' },
      // Livro de contribuições (ADR-0036): acompanha o estado que ele contabiliza
      // — sem a regra não há o que contar, e livro órfão do seu estado só serviria
      // para dizer "já contou" a uma contagem que nunca mais existirá.
      { entity: 'mav.context.AggregateContributions', fk: 'rule_ID', mode: LIMPA, label: 'AggregateContributions' },
    ],
  },
  {
    parent: 'mav.context.RuleMatrices',
    edges: [
      // Invariante de produto que este módulo instala: matriz com histórico
      // não se exclui — desativa-se (setMatrixActive(false)).
      { entity: 'mav.context.Findings', fk: 'matrix_ID', mode: BLOQUEIA, label: 'Findings' },
      { entity: 'mav.context.Notifications', fk: 'matrix_ID', mode: BLOQUEIA, label: 'Notifications' },
      { entity: 'mav.context.Extractions', fk: 'matrix_ID', mode: BLOQUEIA, label: 'Extractions' },
      // Reforço: o guard de composição managed já barra antes, mas um pack
      // apontando para matriz inexistente quebraria o sync seguinte.
      { entity: 'mav.context.ContentPacks', fk: 'matrix_ID', mode: BLOQUEIA, label: 'ContentPacks' },
      // Escopo de conversa (IA-F1c): ANULA a FK mesmo aqui, onde a matriz é a
      // entidade mais protegida do mapa. O motivo é o mesmo — conversa é
      // registro de diálogo, não evidência de classificação — e a matriz já
      // está protegida por `Findings`/`Notifications`/`Extractions`: nenhuma
      // exclusão real passa a depender desta linha.
      { entity: 'mav.context.AiConversations', fk: 'matrix_ID', mode: ANULA, label: 'AiConversations' },
      { entity: 'mav.context.Jobs', fk: 'matrix_ID', mode: BLOQUEIA_ATIVOS_ANULA_TERMINAIS, label: 'Jobs', activeWhere: JOB_ATIVO },
      { entity: 'mav.context.CooldownStates', fk: 'matrix_ID', mode: LIMPA, label: 'CooldownStates' },
      { entity: 'mav.context.SuppressionStates', fk: 'matrix_ID', mode: LIMPA, label: 'SuppressionStates' },
      { entity: 'mav.context.AggregateStates', fk: 'matrix_ID', mode: LIMPA, label: 'AggregateStates' },
      { entity: 'mav.context.AggregateContributions', fk: 'matrix_ID', mode: LIMPA, label: 'AggregateContributions' },
    ],
  },
  {
    // A conversa NÃO é gravável por OData (a projeção é @readonly), mas o
    // produto a APAGA por action (`deleteConversation`) — e as duas filhas não
    // têm cascade nem constraint de banco. Sem esta classificação, a árvore
    // mais perigosa do modelo ficaria fora do mapa exatamente por ser
    // `@readonly`, que é o oposto do que o mapa existe para cobrir.
    parent: 'mav.context.AiConversations',
    edges: [
      // O transcript e a medição do turno morrem com o diálogo: fora dele não
      // significam nada, e mantê-los seria guardar respostas sem as perguntas.
      // Quem executa é o handler da action, na ordem que a retenção usa; esta
      // declaração é o que faz o guard exigir uma decisão para cada uma.
      { entity: 'mav.context.AiMessages', fk: 'conversation_ID', mode: LIMPA, label: 'AiMessages' },
      { entity: 'mav.context.AiTraces', fk: 'conversation_ID', mode: LIMPA, label: 'AiTraces' },
      // A conversa BIFURCADA aponta para a origem (`branchOf`,
      // PLAN_CTX_COPILOT_BIFURCAR_CONVERSA §2). ANULA, pelo mesmo motivo das
      // três arestas de escopo acima: a bifurcada é diálogo com valor próprio, e
      // BLOQUEIA faria "alguém bifurcou daqui" virar impedimento de excluir a
      // origem. O que ela HERDOU fica — `branchContext` é coluna dela, não
      // ponteiro —, então o modelo continua recebendo o contexto e a tela sabe
      // dizer "(conversa de origem excluída)" pela combinação texto presente +
      // ponteiro nulo. LIMPA seria apagar uma conversa por causa de OUTRA.
      { entity: 'mav.context.AiConversations', fk: 'branchOf_ID', mode: ANULA, label: 'AiConversations' },
    ],
  },
];

/**
 * Compositions cujo deep-delete é DELIBERADO (ADR-0024: rascunho, vínculos,
 * versões e destinatários morrem com a matriz; versões morrem com a regra).
 * Indexadas pelo lado FILHO — que é como `findBlockers` e o teste CSN enxergam
 * a aresta. Sem estas 5 entradas, o teste do mapa acusa aresta não classificada.
 */
const COMPOSITION_KEPT = [
  { entity: 'mav.context.MatrixRules', fk: 'matrix_ID' },
  { entity: 'mav.context.MatrixVersions', fk: 'matrix_ID' },
  { entity: 'mav.context.MatrixSources', fk: 'matrix_ID' },
  { entity: 'mav.context.MatrixNotificationTargets', fk: 'matrix_ID' },
  { entity: 'mav.context.RuleVersions', fk: 'rule_ID' },
];

/** Arestas de um pai, ou [] se ele não é gravável/não tem filhas mapeadas. */
function edgesOf(parent) {
  return CHILD_EDGES.find((e) => e.parent === parent)?.edges ?? [];
}

/**
 * Filhas que IMPEDEM o DELETE — só as com contagem > 0.
 *
 * `Number(row?.c ?? 0)`: driver pode devolver count como string (contrato
 * medido na referência de harvest); comparar string com 0 daria sempre falso e
 * o guard viraria decorativo.
 *
 * @returns {Promise<Array<{label: string, count: number}>>}
 */
async function findBlockers(tx, parent, ids) {
  const alvo = Array.isArray(ids) ? ids : [ids];
  if (!alvo.length) return [];

  const bloqueadores = [];
  for (const edge of edgesOf(parent)) {
    if (edge.mode === LIMPA) continue;                 // some junto; não bloqueia
    const where = { [edge.fk]: { in: alvo } };
    if (edge.mode === BLOQUEIA_ATIVOS_ANULA_TERMINAIS) Object.assign(where, edge.activeWhere);

    const row = await tx.run(
      cds.ql.SELECT.one.from(edge.entity).columns('count(*) as c').where(where)
    );
    const count = Number(row?.c ?? 0);
    if (count > 0) bloqueadores.push({ label: edge.label, count });
  }
  return bloqueadores;
}

/** "2 Sources, 12 Events" — o texto que entra no placeholder {children}. */
function formatBlockers(list) {
  return list.map((b) => `${b.count} ${b.label}`).join(', ');
}

/** Soma dos dependentes — placeholder {count}. */
function totalBlockers(list) {
  return list.reduce((soma, b) => soma + b.count, 0);
}

/**
 * Executa LIMPA (delete) e ANULA (fk := NULL) das arestas operacionais.
 *
 * Só é chamado DEPOIS de `findBlockers` devolver vazio, e na MESMA transação do
 * request (`cds.tx(req)` do handler): se o DELETE do pai falhar depois, o
 * rollback leva a limpeza junto. Limpar fora da tx deixaria estado destruído
 * para uma operação que não aconteceu — é o que o TC-GRD-8b prova.
 */
async function cleanupOperationalRows(tx, parent, ids) {
  const alvo = Array.isArray(ids) ? ids : [ids];
  if (!alvo.length) return;

  for (const edge of edgesOf(parent)) {
    if (edge.mode === LIMPA) {
      await tx.run(cds.ql.DELETE.from(edge.entity).where({ [edge.fk]: { in: alvo } }));
      continue;
    }
    if (edge.mode === ANULA) {
      // Anular puro: a linha SOBREVIVE sem o pai. Nenhuma checagem antes —
      // diferente do modo abaixo, não há estado "em voo" que impeça soltar o
      // vínculo de um diálogo já ocorrido.
      await tx.run(
        cds.ql.UPDATE(edge.entity).set({ [edge.fk]: null }).where({ [edge.fk]: { in: alvo } })
      );
      continue;
    }
    if (edge.mode === BLOQUEIA_ATIVOS_ANULA_TERMINAIS) {
      // Chega aqui só se não há job ATIVO (findBlockers já barrou) — logo todo
      // job restante é terminal e vira "legado" com a fk nula.
      await tx.run(
        cds.ql.UPDATE(edge.entity).set({ [edge.fk]: null }).where({ [edge.fk]: { in: alvo } })
      );
    }
  }
}

module.exports = {
  CHILD_EDGES,
  COMPOSITION_KEPT,
  BLOQUEIA,
  LIMPA,
  ANULA,
  BLOQUEIA_ATIVOS_ANULA_TERMINAIS,
  findBlockers,
  formatBlockers,
  totalBlockers,
  cleanupOperationalRows,
};
