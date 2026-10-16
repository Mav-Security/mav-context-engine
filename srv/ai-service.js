'use strict';

/**
 * ai-service.js — handler do `AiAssistService` (IA-F1 `explainFinding` +
 * IA-F1c `chat`/`conversationStats`).
 *
 * ── `explainFinding` — a ordem das etapas é o desenho, não estilo ───────────
 *
 *   1. achado existe?           → 404 tipado antes de qualquer trabalho
 *   2. contexto + contextHash   → determinístico, allowlist do vocabulário
 *   3. CACHE (trace)            → hit devolve o texto sem chamar o modelo
 *   4. redação                  → pseudonimiza DEPOIS do hash (o cache é da
 *                                 evidência, não do salt do tenant)
 *   5. prompt do registry       → system separado do dado de terceiro
 *   6. orchestrate              → gate de teto e metering são da IA-F0
 *   7. classificação do filtro  → vira `outcome: FILTERED` no RESULTADO (com
 *                                 code/message tipados), nunca envelope de erro
 *   8. trace                    → a UNIQUE arbitra dois cliques simultâneos
 *
 * ── `chat` — a ordem é o desenho, e cada posição fecha um defeito ───────────
 *
 *   tx0  FAST-PATH DE IDEMPOTÊNCIA — `clientTurnId` já persistido devolve o
 *        turno pronto (`replayed: true`, custo ZERO). Está ANTES de tudo,
 *        inclusive das validações, por um motivo medível: rodando depois do
 *        planner, o retry de uma resposta HTTP perdida pagaria uma geração de
 *        plano em SILÊNCIO, sob um contrato que promete custo zero. A busca é
 *        POR `clientTurnId`, sem exigir `conversation` — o retry do PRIMEIRO
 *        turno chega sem `conversationId`, porque a resposta que o informaria
 *        foi exatamente a que se perdeu (ADR-0038; PLAN §3.4).
 *   ---  validações tipadas — entrada (`message`/`clientTurnId`/teto) e ESTADO
 *        (conversa existe? é do dono? o escopo existe no tenant?). Todas ANTES
 *        de qualquer chamada paga: recusar depois de gerar cobra o cliente por
 *        uma resposta que ele não vai receber.
 *   ---  redação da pergunta E DOS NOMES DO ESCOPO, guardando o DICIONÁRIO DO
 *        TURNO — é ele, e só ele, que permite des-pseudonimizar valores de
 *        filtro do plano dentro do mesmo turno (§3.5-d); fora dele o HMAC
 *        continua one-way. Os dois textos passam pela MESMA varredura porque os
 *        dois saem no MESMO prompt do planner (ADR-0038 r.6).
 *   ---  planner FORA de transação (chamada HTTP paga); validação do plano em
 *        tx curta PRÓPRIA — é ela que decide a RETENTATIVA única do planner
 *        (ADR-0038 r.6: plano inválido nunca vira consulta), e a nova chamada
 *        HTTP não pode acontecer com transação aberta.
 *   tx1  evidência determinística · janela de histórico. Curta: fecha antes da
 *        geração. A conversa NOVA existe só em memória aqui (id pré-gerado):
 *        ela é gravada junto com o turno que a justifica, nunca antes.
 *   ---  redação da evidência e do histórico, fora de transação.
 *   ---  geração `copilot.chat` FORA de transação — a invariante do PLAN §3.1:
 *        nenhuma transação aberta atravessa a chamada HTTP ao modelo.
 *   ---  parse COM DEGRADAÇÃO + filtro de âncoras contra `CITABLE_IDS`.
 *   tx2  persiste o turno inteiro numa transação atômica: a conversa (quando é
 *        nova) + 2 mensagens + 1 trace + `turns+1` + `lastAt`. Perder o token
 *        otimista LANÇA — é a exceção que reverte o que já foi escrito e faz da
 *        promessa "nada meio-gravado" um fato, não uma intenção.
 *
 * O `plan` que o trace grava e o `ChatResult` devolve é o bloco `analysis` que
 * o EXECUTOR publica — o recorte que virou CQN —, nunca o spec que o planner
 * propôs: tela e auditoria falam do que rodou, e divergir deixa de ser possível.
 *
 * O handler escreve `AiTraces`/`AiConversations`/`AiMessages` para chat e
 * manutenção; `srv/lib/retention.js` expurga esses registros pela janela.
 * As projeções são `@readonly` para o cliente: estado interno e auditoria da
 * geração não são dado editável por PATCH.
 *
 * TRANSAÇÕES CURTAS E DESANEXADAS — sempre `cds.tx({ tenant })`, nunca a
 * transação emprestada do request; o grep que vigia a regra devolve zero, e
 * é essa a prova de que ninguém a reintroduziu num caminho novo. Segurar a
 * transação do request durante os 2–8 s da geração prenderia uma conexão do
 * pool do tenant POR CONVERSA em voo — com N usuários conversando, o
 * `pool.max` esgota e o produto inteiro para por causa da IA. O padrão
 * sequencial-desanexado não trava sob `cds.test`/SQLite (medido em
 * 2026-09-03); quem trava é a transação ANINHADA.
 */

const cds = require('@sap/cds');
const LOG = cds.log('ai-service');

const { buildContext, hashOf } = require('./lib/ai/context-builder');
const {
  buildScopedContext, resolveScopeNames, executedPlan, filtrarAncoras, CITABLE_KEY,
} = require('./lib/ai/context-builder-scoped');
const {
  planAnalysis, validateSpec, makeRefLookup, ANALYSIS_OUTCOMES, PLAN_OPERATION, SPEC_MAX_DAYS,
  // A inversão do dicionário do turno tem UMA sede: o planner, que já a usa
  // para reverter valores de filtro. `reverterPseudonimos` a reusa em vez de
  // reimplementar a mesma regra de colisão de HMAC noutro lugar.
  inverterDicionario,
} = require('./lib/ai/analysis-planner');
const { redact, redigirTextoComDicionario, MASKING_PROFILE } = require('./lib/ai/redactor');
// A redação do contexto de RECORTE saiu deste arquivo quando ganhou o segundo
// consumidor (a narrativa da IA-F2a monta o mesmo contexto pelo mesmo executor):
// duas cópias divergiriam justamente na regra que decide o que sai do perímetro.
const { redigirEvidencia } = require('./lib/ai/evidence-redaction');
const promptRegistry = require('./lib/ai/prompt-registry');
const { extrairJson } = require('./lib/ai/json-response');
const {
  orchestrate, foiFiltrado, CONTENT_FILTER_MARKERS, desfechoDaChamada, geracao,
} = require('./lib/ai/orchestration');
const { composeNarrative, diasDaJanela, PROFUNDIDADES } = require('./lib/ai/narrative');
const { factsheet } = require('./lib/ai/factsheet');
const { policyOf, identidadeDoModelo } = require('./lib/ai/model-policy');
const { capacidadeDesligada } = require('./lib/ai/desligamento');
const { readPositiveIntEnv, readBoolEnv } = require('./lib/destinations');
const { affectedRows } = require('./lib/job-queue');
const { resolveLocale } = require('./lib/i18n-content');
const {
  asError, entityNotFoundById, isUniqueViolation, fieldRequired, msg,
  aiScopeNotFound, aiConversationNotFound, aiConversationForbidden,
  aiConversationBusy, aiClientTurnIdInUse, aiClientTurnIdReused, aiInputTooLong, aiBranchContextTooLong,
  aiNarrativeDepthInvalid, aiNarrativePeriodInvalid, aiCapabilityDisabled,
} = require('./lib/errors');

/** Operação no registry de política (modelo, params e filtro vivem lá). */
const OPERATION = 'finding.explain';
const PROMPT_ID = 'explain-finding';
const PROMPT_VERSION = 'v2';   // S2 — PLAN_CTX_IA_SNAPSHOT_S2 §4.6; o v1 fica na trava

/** Idem para o turno de conversa (IA-F1c) — o plano tem operação PRÓPRIA. */
const CHAT_OPERATION = 'copilot.chat';
const CHAT_PROMPT_ID = 'chat-scoped';
// v2 = v1 + o bloco INHERITED CONTEXT da bifurcação (renderizado vazio na
// conversa comum). O v1 fica no registry, imutável, para quem lê traces
// antigos — versão de prompt é história, não configuração.
const CHAT_PROMPT_VERSION = 'v2';

/**
 * Título da conversa, gerado no 1º turno. Operação PRÓPRIA pelo mesmo motivo do
 * plano: cada `operation` vira uma linha rica própria no metering, e é isso que
 * deixa o custo do título separável do da resposta no extrato.
 */
const TITLE_OPERATION = 'copilot.title';
const TITLE_PROMPT_ID = 'chat-title';
const TITLE_PROMPT_VERSION = 'v1';

/**
 * Resumo herdado da BIFURCAÇÃO (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA). Operação
 * própria pelo mesmo motivo do título: linha rica no metering. É gerada no
 * PREPARO (`prepareBranch`), fora de qualquer turno: tem linha própria no
 * registro de geração, na conversa de origem, e fica fora da estatística da
 * conversa, que conta turnos.
 */
const BRANCH_OPERATION = 'copilot.branch';
const BRANCH_PROMPT_ID = 'chat-branch';
const BRANCH_PROMPT_VERSION = 'v1';

const ENT_TRACES = 'mav.context.AiTraces';
const ENT_CONVERSATIONS = 'mav.context.AiConversations';
const ENT_MESSAGES = 'mav.context.AiMessages';

/** Knobs da conversa (PLAN §4.9; registrados em ENVIRONMENT_PARAMS.md). */
const CHAT_INPUT_MAX_CHARS = readPositiveIntEnv('AI_CHAT_INPUT_MAX_CHARS', 4000);
const CHAT_HISTORY_MAX_TURNS = readPositiveIntEnv('AI_CHAT_HISTORY_MAX_TURNS', 8);

/**
 * Tetos CONGELADOS (não são env): entram na forma do prompt e, por tabela, no
 * que o modelo lê. Virando env, dois ambientes responderiam diferente para a
 * mesma conversa — o mesmo raciocínio que congela as constantes do
 * `context-builder`.
 */
const HISTORY_MSG_MAX_CHARS = 2000;   // por mensagem reapresentada
const TITLE_MAX_CHARS = 120;          // = `AiConversations.title : String(120)`
const FOLLOW_UPS_MAX = 3;             // §3.5-f
const FOLLOW_UP_MAX_CHARS = 80;       // §3.5-f

/**
 * Teto do título GERADO — 60, metade da coluna.
 *
 * `TITLE_MAX_CHARS` (120) é o que o banco aceita e o que o fallback usa (a 1ª
 * pergunta truncada). Este é o que se LÊ de relance na primeira linha do item
 * da lista: acima disso o item vira reticências, e um título que não cabe não
 * cumpre a função que justificou gerá-lo.
 */
const TITLE_MAX_OUT_CHARS = 60;

/**
 * Interruptor de custo do título gerado. Lido por FUNÇÃO, não em constante de
 * módulo: o caso que prova o desligamento (TC-TIT-4) precisa alternar o valor
 * dentro do mesmo processo, e uma constante congelaria o que a suíte leu na
 * carga. O custo de ler `process.env` por conversa nova é irrelevante ao lado
 * de uma chamada HTTP paga.
 */
const tituloGerado = () => readBoolEnv('AI_CHAT_TITLE_GENERATED', true);

/**
 * Knobs da bifurcação. O interruptor é lido por função pelo mesmo motivo do
 * título (o caso que prova o desligamento alterna o valor no mesmo processo).
 * Os tetos de texto são CONGELADOS (entram na forma do que o modelo lê e do que
 * o banco guarda): 2.000 chars é o que cabe num cartão colapsável e custa pouco
 * por turno reapresentado; 400 por mensagem é o que mantém 6 turnos dentro de
 * ~1.200 tokens no prompt do resumo.
 */
const resumoGerado = () => readBoolEnv('AI_CHAT_BRANCH_SUMMARY_GENERATED', true);
const BRANCH_SUMMARY_TURNS = readPositiveIntEnv('AI_CHAT_BRANCH_TURNS', 6);
const BRANCH_CONTEXT_MAX_CHARS = 2000;
const BRANCH_MSG_MAX_CHARS = 400;

/**
 * Papéis de AUDITORIA.
 *
 * Desde 2026-09-08 eles NÃO leem as conversas alheias por este serviço — o
 * copiloto é a tela de quem conversa, e leitura aqui é do dono, sem exceção. O
 * que estes papéis governam neste arquivo é a MANUTENÇÃO (renomear/excluir a
 * conversa de outro), decidida pelo operador para resolver a conversa de quem
 * saiu da empresa e o pedido de titular de dados. Hoje ela não tem entrada em
 * tela nenhuma; o consumidor previsto é o app de auditoria.
 */
const PAPEIS_DE_AUDITORIA = Object.freeze(['Admin', 'TenantAdmin']);

/**
 * Sentinela do `in` vazio na guarda de visibilidade de `AiMessages`.
 *
 * `{ in: [] }` é traduzido de forma diferente por cada dialeto (e em alguns
 * vira predicado sempre-verdadeiro) — um usuário sem nenhuma conversa passaria
 * a enxergar TODAS as mensagens do tenant. Com um UUID que nenhuma linha tem, o
 * predicado é sempre falso nos dois dialetos, por construção.
 */
const NENHUMA_CONVERSA = '00000000-0000-0000-0000-000000000000';

// O classificador do bloqueio por content filter mora no cliente do
// Orchestration: quem sabe como o provedor reporta a recusa é quem fala com ele,
// e a narrativa da IA-F2a é o segundo consumidor da mesma classificação.

/**
 * Sentinela do turno que PERDEU a disputa do token otimista.
 *
 * É lançada DENTRO da transação de persistência e traduzida em
 * `ai_conversation_busy` FORA dela. A exceção não é estilo: é o único mecanismo
 * que DESFAZ o que a transação já escreveu. O `UPDATE` de `turns` é a última
 * operação do bloco, então uma contagem de linhas afetadas igual a 0 chega com
 * o trace e as DUAS mensagens do turno já inseridos — sinalizar a derrota por
 * valor de retorno commitaria tudo isso e o cliente receberia "nada deste turno
 * foi gravado" com o turno gravado. A promessa publicada no contrato de erro só
 * é verdade porque este caminho reverte.
 */
class TurnoPerdido extends Error {
  constructor(conversationId) {
    super(`turno perdido na disputa do token otimista (conversa ${conversationId})`);
    this.name = 'TurnoPerdido';
    this.conversationId = conversationId;
  }
}

/**
 * Separa o corpo da explicação da linha final `ANCHORS: [...]` que o template
 * pede. Sem a linha (ou com JSON inválido) devolve `[]` e o texto inteiro — a
 * ausência de âncora nunca derruba a resposta.
 */
function separarAncoras(bruto) {
  const texto = String(bruto || '');
  // A linha do protocolo é sempre a ÚLTIMA (`$`) — um "ANCHORS:" citado no
  // meio da explicação não corta o texto. E ela sai do corpo mesmo quando o
  // JSON não parseia (truncagem no teto de saída, formato divergente): o
  // marcador é contrato entre nós e o modelo, nunca texto para o usuário ler.
  const linha = texto.match(/\n?[ \t]*ANCHORS:[^\n]*$/);
  if (!linha) return { content: texto.trim(), anchors: [] };
  const content = texto.slice(0, linha.index).trim();
  const json = linha[0].match(/(\[[\s\S]*\])/);
  let anchors = [];
  if (json) {
    try {
      const parsed = JSON.parse(json[1]);
      if (Array.isArray(parsed)) anchors = parsed.filter((a) => typeof a === 'string');
    } catch { /* âncora malformada é ausência de âncora, não erro */ }
  }
  return { content, anchors };
}

/**
 * Trace → payload da action (a mesma forma vinda do cache ou da geração).
 *
 * Bloqueio do content filter viaja AQUI, no resultado (`outcome: 'FILTERED'`
 * + `code`/`message` tipados), e não como envelope de erro HTTP — mesmo
 * regime das sondas do produto (`SourceCheckResult`/`ArchiveCheckResult`,
 * contrato de erro §"diagnóstico, não rejeição"). Duas razões, e a segunda é
 * a que fecha a questão:
 *   • semântica: a operação COMPLETOU; o desfecho é "não pude explicar" —
 *     recusa prevista pelo ADR-0011 r.5, não falha de sistema;
 *   • integridade: `req.reject` desfaz a transação, e com ela o registro do
 *     bloqueio no Trace Store que o MESMO r.5 exige. Erro e registro seriam
 *     mutuamente exclusivos (medido: com `reject`, TC-IAC-8b via 0 traces).
 */
function respostaDe(trace, { cached }) {
  const filtrado = trace.outcome === 'FILTERED';
  return {
    content: trace.output ?? null,
    anchors: trace.anchors ?? '[]',
    cached,
    traceId: trace.ID,
    model: trace.model,
    outcome: trace.outcome,
    locale: trace.locale,
    durationMs: cached ? 0 : (trace.durationMs ?? 0),
    truncated: !!trace.truncated,
    promptTokens: trace.promptTokens ?? 0,
    completionTokens: trace.completionTokens ?? 0,
    code: filtrado ? 'ai_content_filtered' : null,
    message: filtrado ? msg('ai_content_filtered', { finding: trace.finding_ID }) : null,
  };
}

// ─────────────────────────── conversa: funções puras ────────────────────────

/**
 * Escopo declarado → só as chaves realmente preenchidas.
 *
 * Serve às DUAS origens (o `scope` do request na criação e as FKs da conversa
 * ao continuar), porque o escopo tem de ser a MESMA coisa nos dois caminhos:
 * uma normalização por origem faria a conversa continuada consultar um teto
 * ligeiramente diferente daquele com que ela foi criada.
 */
function escopoNormalizado(bruto) {
  const out = {};
  for (const k of ['system', 'source', 'matrix']) {
    const v = bruto && bruto[k];
    if (v) out[k] = String(v);
  }
  return out;
}

/**
 * Nomes do escopo → nomes SEGUROS para o bloco `SCOPE:` do prompt do planner.
 *
 * `Systems.name`, `Sources.destinationName` e `RuleMatrices.name` são TEXTO
 * ESCRITO PELO CLIENTE — o mesmo regime de `rule.name`/`matrix.name` que o
 * redactor já varre na evidência —, e a revisão adversarial MEDIU o vazamento:
 * um sistema batizado "S4 PRD (resp. joao.silva@cliente.com)" mandava o e-mail
 * inteiro ao provedor de LLM. Pior que o vazamento isolado é a CORRELAÇÃO: o
 * mesmo provedor recebia, no MESMO turno, o valor CRU (planner) e o PSEUDÔNIMO
 * (resposta) — entregando de graça exatamente a ligação que a pseudonimização
 * existe para impedir. ADR-0038 r.6: "o planner é chamada de modelo como
 * qualquer outra: recebe a pergunta já pseudonimizada, nunca o dado cru", e o
 * escopo viaja no mesmo prompt, pela mesma porta.
 *
 * O `id` continua CRU, no mesmo regime da IA-F1 e dos `CITABLE_IDS`: é chave
 * NOSSA, não dado do cliente. Pseudonimizá-lo faria o filtro que o modelo
 * ecoasse voltar como pseudônimo onde o executor espera UUID, e o teto do
 * escopo passaria a comparar coisas diferentes.
 *
 * O dicionário é o DO TURNO, e é isso que fecha o ciclo: um filtro que o modelo
 * escreva a partir do nome pseudonimizado volta des-pseudonimizável em
 * `validateSpec`, que então resolve nome → ID pelo lookup determinístico.
 */
function redigirNomesDoEscopo(nomes, { tenant, dicionario }) {
  if (!tenant) throw new Error('redigirNomesDoEscopo: tenant é obrigatório (a chave do HMAC deriva dele)');
  const out = {};
  for (const dim of ['system', 'source', 'matrix']) {
    const n = nomes && nomes[dim];
    if (!n) { out[dim] = null; continue; }
    // Nome nulo (coluna vazia no cadastro) segue nulo: pseudonimizar string
    // vazia produziria um rótulo que não descreve nada e ainda pareceria dado.
    if (n.name == null) { out[dim] = { id: n.id, name: null }; continue; }
    const cru = String(n.name);
    const { texto } = redigirTextoComDicionario(cru, tenant, dicionario);
    // O NOME INTEIRO entra no dicionário do turno, e não só os trechos que a
    // varredura substituiu. Motivo MEDIDO: a reversão de `validateSpec` é por
    // igualdade EXATA, e o modelo ecoa o nome como um todo — "Matriz do
    // email_49feff1d28". Sem este par, o pseudônimo embutido no meio do rótulo
    // não casa nenhuma chave, o lookup nome → ID não acha nada e um filtro
    // legítimo por matriz/sistema vira nota `filter_ref_not_found`. Só quando o
    // texto MUDOU: nome sem dado pessoal não precisa de volta, e um par
    // identidade só encheria o dicionário.
    if (texto !== cru) dicionario.set(cru, texto);
    out[dim] = { id: n.id, name: texto };
  }
  return out;
}

/**
 * Título da conversa a partir de um texto qualquer: uma linha, ≤ 120.
 *
 * É o FALLBACK do título gerado (`gerarTitulo` abaixo) e a normalização por
 * onde todo título passa — inclusive o do `renameConversation`. O `\s+ → ' '`
 * existe porque a pergunta chega com quebras de linha e a lista de conversas é
 * uma linha só; sem ele o título carregaria `\n` para a UI.
 *
 * NUNCA devolve vazio: cai em `'…'`, de propósito, porque o título que nasce da
 * 1ª pergunta precisa existir mesmo quando a pergunta é só espaço. Quem valida
 * "título vazio" olha o BRUTO, nunca a saída daqui.
 */
function tituloDe(texto) {
  const limpo = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return limpo.slice(0, TITLE_MAX_CHARS) || '…';
}

/**
 * Devolve ao texto os valores que a redação trocou por pseudônimo — DENTRO do
 * perímetro, com o dicionário do turno (ADR-0038 r.3).
 *
 * A inversão do Map é do `analysis-planner` (`inverterDicionario`), que já a
 * usa para reverter valores de filtro do plano: uma sede só para "pseudônimo →
 * bruto". O que esta função acrescenta é a SUBSTITUIÇÃO EM TEXTO LIVRE — o
 * planner reverte por igualdade exata de um valor, e um título é uma frase com
 * o rótulo embutido.
 *
 * Do pseudônimo MAIS LONGO para o mais curto: os rótulos compartilham prefixo
 * (`email_9f3c`, `email_9f3c1a77b2`), e substituir o curto primeiro deixaria o
 * sufixo do longo pendurado no meio da frase.
 */
function reverterPseudonimos(texto, dicionario) {
  const s = String(texto ?? '');
  if (!s || !dicionario) return s;
  const inv = inverterDicionario(dicionario);          // pseudônimo → bruto
  const pares = [...inv.entries()].sort((a, b) => String(b[0]).length - String(a[0]).length);
  let out = s;
  for (const [pseudo, bruto] of pares) {
    if (pseudo) out = out.split(pseudo).join(bruto);
  }
  return out;
}

/**
 * Título da conversa GERADO por IA a partir da 1ª pergunta (§3.2 do PLAN).
 *
 * NUNCA REJEITA. Filtro de conteúdo, transporte, teto mensal, template
 * inexistente — tudo cai no `catch` e vira `null`, e `null` significa "use
 * `tituloDe(pergunta)`". Uma rejeição aqui derrubaria um turno cujo planner e
 * cuja resposta já foram PAGOS, que é a classe da
 * `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`.
 *
 * O que sai para o provedor é a pergunta JÁ PSEUDONIMIZADA e os nomes do escopo
 * já pseudonimizados — os mesmos que o planner recebe. A reversão acontece
 * aqui, depois da resposta, antes de gravar.
 */
async function gerarTitulo({ tenant, perguntaSegura, escopoSeguro, dicionario, locale, usageOut, geracoesOut = null, logger }) {
  if (!tituloGerado()) return null;
  try {
    const tpl = promptRegistry.load(TITLE_PROMPT_ID, TITLE_PROMPT_VERSION);
    const system = promptRegistry.render(tpl.system, { locale });
    // `escopoSeguro` é `{ system, source, matrix }` com NULO em cada eixo não
    // escolhido — as três chaves existem sempre. Por isso o teste é sobre os
    // VALORES: `Object.keys(...).length` seria sempre 3 e nunca diria "ambiente
    // inteiro" (medido na ancoragem desta entrega).
    const eixos = ['system', 'source', 'matrix']
      .map((d) => escopoSeguro && escopoSeguro[d])
      .filter((n) => n && n.name);
    const input = promptRegistry.render(tpl.user, {
      scope: eixos.length ? eixos.map((n) => n.name).join(' · ') : 'whole environment',
      question: perguntaSegura, locale,
    });
    // A chamada entra na lista de gerações do turno — inclusive quando falha ou é
    // filtrada. Portão (teto, capacidade desligada) não chama o modelo e não entra.
    const item = { operation: TITLE_OPERATION, promptId: TITLE_PROMPT_ID, promptVersion: TITLE_PROMPT_VERSION };
    const t0 = Date.now();
    let r;
    try {
      r = await orchestrate({
        tenant, operation: TITLE_OPERATION, input, system, cds, logger,
      });
    } catch (e) {
      const desfecho = desfechoDaChamada(e);
      if (geracoesOut && desfecho) geracoesOut.push(geracao({ ...item, erro: e, outcome: desfecho, durationMs: Date.now() - t0 }));
      throw e;   // o catch abaixo cai no título de fallback, como sempre
    }
    if (geracoesOut) geracoesOut.push(geracao({ ...item, r, outcome: 'OK', durationMs: Date.now() - t0 }));
    usageOut.promptTokens += r.usage.promptTokens;
    usageOut.completionTokens += r.usage.completionTokens;
    // Higiene: o modelo tende a devolver `"Título."`. A regra está no prompt
    // (para não gastar tokens de saída com pontuação descartável) E aqui — o
    // prompt pede, o código garante.
    const limpo = tituloDe(reverterPseudonimos(r.content, dicionario))
      .replace(/^["'“”«»\s]+|["'“”«».\s]+$/g, '')
      .trim();
    // `'-'` é o que o prompt manda devolver quando não há o que nomear, e `'…'`
    // é o que `tituloDe` devolve para vazio: os dois significam "sem título".
    if (!limpo || limpo === '…' || limpo === '-') return null;
    return limpo.slice(0, TITLE_MAX_OUT_CHARS);
  } catch (e) {
    logger.warn?.(`[ai] ${TITLE_OPERATION} falhou — título cai no fallback: ${e && e.message}`);
    return null;
  }
}

/**
 * Resumo herdado DETERMINÍSTICO — o fallback da bifurcação (PLAN §3.1, P8).
 *
 * Últimos turnos, cada mensagem colapsada em espaços e cortada em
 * `BRANCH_MSG_MAX_CHARS`, sob um cabeçalho que nomeia a conversa e o ambiente
 * de origem. Não é síntese, e o cartão da tela diz isso ("trecho literal"):
 * existe para a bifurcação nunca depender do modelo, não para competir com ele.
 * Recebe as linhas CRUAS (é texto para o usuário, como `AiMessages.content`);
 * a pseudonimização acontece a cada turno, com o dicionário do turno.
 */
function resumoDeterministico({ titulo, escopoTexto, linhas, locale }) {
  const en = String(locale || '').toLowerCase().startsWith('en');
  const rotulo = { user: en ? 'You' : 'Você', assistant: en ? 'Copilot' : 'Copiloto' };
  const ambiente = escopoTexto || (en ? 'whole environment' : 'todo o ambiente');
  const cabecalho = `${en ? 'Conversation' : 'Conversa'} «${String(titulo ?? '').replace(/\s+/g, ' ').trim() || '…'}» (${ambiente}).`;
  const partes = [cabecalho];
  for (const l of Array.isArray(linhas) ? linhas : []) {
    if (!l || !rotulo[l.role] || typeof l.content !== 'string' || !l.content.trim()) continue;
    const texto = l.content.replace(/\s+/g, ' ').trim();
    const curto = texto.length > BRANCH_MSG_MAX_CHARS ? `${texto.slice(0, BRANCH_MSG_MAX_CHARS - 1)}…` : texto;
    partes.push(`— ${rotulo[l.role]}: ${curto}`);
  }
  const out = partes.join('\n');
  return out.length > BRANCH_CONTEXT_MAX_CHARS ? `${out.slice(0, BRANCH_CONTEXT_MAX_CHARS - 1)}…` : out;
}

/**
 * Resumo herdado GERADO por IA a partir do transcript da origem (PLAN §3.1).
 *
 * NUNCA REJEITA — o molde é `gerarTitulo`: filtro de conteúdo, transporte, teto
 * mensal, template inexistente, resposta vazia ou `-` viram `null`, e `null`
 * significa `resumoDeterministico`. Uma rejeição aqui derrubaria o preparo da
 * bifurcação por causa do modelo, que é o que a P8 proíbe.
 *
 * O que sai para o provedor é o transcript JÁ PSEUDONIMIZADO e os nomes do
 * escopo já pseudonimizados; a reversão acontece aqui, depois da resposta, com
 * o dicionário do preparo — e o texto revertido é o que a tela mostra.
 */
async function gerarResumoDeBifurcacao({ tenant, transcriptSeguro, escopoSeguro, dicionario, locale, usageOut, geracoesOut = null, logger }) {
  if (!resumoGerado()) return null;
  try {
    const tpl = promptRegistry.load(BRANCH_PROMPT_ID, BRANCH_PROMPT_VERSION);
    const system = promptRegistry.render(tpl.system, { locale });
    const eixos = ['system', 'source', 'matrix']
      .map((d) => escopoSeguro && escopoSeguro[d])
      .filter((n) => n && n.name);
    const input = promptRegistry.render(tpl.user, {
      scope: eixos.length ? eixos.map((n) => n.name).join(' · ') : 'whole environment',
      transcript: transcriptSeguro, locale,
    });
    // No molde do título: a chamada entra na lista de gerações do preparo, inclusive
    // quando falha; portão não chama o modelo e não entra.
    const item = { operation: BRANCH_OPERATION, promptId: BRANCH_PROMPT_ID, promptVersion: BRANCH_PROMPT_VERSION };
    const t0 = Date.now();
    let r;
    try {
      r = await orchestrate({
        tenant, operation: BRANCH_OPERATION, input, system, cds, logger,
      });
    } catch (e) {
      const desfecho = desfechoDaChamada(e);
      if (geracoesOut && desfecho) geracoesOut.push(geracao({ ...item, erro: e, outcome: desfecho, durationMs: Date.now() - t0 }));
      throw e;   // o catch abaixo cai no trecho literal, como sempre
    }
    if (geracoesOut) geracoesOut.push(geracao({ ...item, r, outcome: 'OK', durationMs: Date.now() - t0 }));
    usageOut.promptTokens += r.usage.promptTokens;
    usageOut.completionTokens += r.usage.completionTokens;
    const limpo = reverterPseudonimos(r.content, dicionario)
      .replace(/\s+/g, ' ')
      .replace(/^["'“”«»\s]+|["'“”«»\s]+$/g, '')
      .trim();
    if (!limpo || limpo === '-') return null;
    return limpo.length > BRANCH_CONTEXT_MAX_CHARS ? `${limpo.slice(0, BRANCH_CONTEXT_MAX_CHARS - 1)}…` : limpo;
  } catch (e) {
    logger.warn?.(`[ai] ${BRANCH_OPERATION} falhou — o resumo cai no trecho literal: ${e && e.message}`);
    return null;
  }
}

/**
 * Envelope da resposta do turno → `{answer, anchorIds, followUps}`, COM
 * DEGRADAÇÃO (PLAN §3.5-f).
 *
 * A regra é a mesma lição da linha `ANCHORS` malformada da IA-F1: **a resposta
 * nunca se perde por causa do envelope**. JSON cortado no teto de saída,
 * formato divergente, prosa em volta do objeto — tudo degrada para
 * `answer = texto bruto` com âncoras e sugestões vazias. Bloquear a resposta
 * porque a embalagem quebrou seria trocar um defeito cosmético (sem chips) por
 * um defeito grave (turno perdido, e pago).
 *
 * @returns {{answer: string, anchorIds: string[], followUps: string[], degraded: boolean}}
 */
function parseRespostaChat(bruto) {
  const texto = String(bruto ?? '').trim();
  const degradado = { answer: texto, anchorIds: [], followUps: [], degraded: true };
  if (!texto) return { ...degradado, answer: '' };

  const o = extrairJson(texto);
  if (!o || typeof o !== 'object' || Array.isArray(o) || typeof o.answer !== 'string') return degradado;
  return {
    answer: o.answer,
    anchorIds: Array.isArray(o.anchorIds) ? o.anchorIds.filter((a) => typeof a === 'string') : [],
    followUps: Array.isArray(o.followUps) ? o.followUps.filter((f) => typeof f === 'string') : [],
    degraded: false,
  };
}

// A conferência das âncoras contra a lista citável mora ao lado de quem enumera
// essa lista (`context-builder-scoped`): uma função diz o que pode ser citado, a
// outra recusa o que não foi — duas metades do mesmo contrato, uma sede.

/**
 * Sugestões de próxima pergunta: no máximo `FOLLOW_UPS_MAX`, cada uma com no
 * máximo `FOLLOW_UP_MAX_CHARS` (§3.5-f). O corte é do PERÍMETRO e não do
 * prompt: o teto do prompt é pedido, o daqui é garantia — a UI dimensiona os
 * chips por ele e uma sugestão de 400 chars quebraria o layout.
 */
function caparFollowUps(lista) {
  const out = [];
  for (const f of Array.isArray(lista) ? lista : []) {
    if (typeof f !== 'string') continue;
    const limpo = f.replace(/\s+/g, ' ').trim();
    if (!limpo) continue;
    out.push(limpo.slice(0, FOLLOW_UP_MAX_CHARS));
    if (out.length >= FOLLOW_UPS_MAX) break;
  }
  return out;
}

/**
 * Mensagens da conversa → turnos prontos para o prompt (PLAN §4.4).
 *
 * Duas decisões medidas:
 *   • REDIGE ANTES DE CORTAR. Cortar primeiro pode partir um e-mail ao meio
 *     ("fulano@clien"), e o pedaço não casa mais o padrão do redactor: o
 *     fragmento cru viajaria ao provedor. Cortar um PSEUDÔNIMO ao meio não
 *     vaza nada — a ordem inversa é a única segura.
 *   • `content` nulo é PULADO. A mensagem `assistant` de um turno FILTERED é
 *     persistida com conteúdo nulo (a recusa é história, ADR-0038); reapresentá-la
 *     mandaria a string "null" como se o assistente a tivesse dito.
 */
function historicoParaPrompt(linhas, { tenant, dicionario, maxChars = HISTORY_MSG_MAX_CHARS }) {
  const out = [];
  for (const l of Array.isArray(linhas) ? linhas : []) {
    const role = (l && (l.role === 'user' || l.role === 'assistant')) ? l.role : null;
    if (!role) continue;
    if (typeof l.content !== 'string' || !l.content) continue;
    const { texto } = redigirTextoComDicionario(l.content, tenant, dicionario);
    out.push({ role, content: texto.slice(0, maxChars) });
  }
  return out;
}

/**
 * Turno persistido → `ChatResult`. A MESMA forma serve o turno recém-gravado e
 * o replay do retry — duas montagens divergiriam justamente no caminho que o
 * cliente usa para comparar as duas respostas.
 *
 * `followUps` volta VAZIO no replay porque não há coluna para ele: sugestão de
 * próxima pergunta é afordância da bolha viva, não trilha de auditoria, e a UI
 * de um turno replayed não redesenha a bolha (o turno já está na tela — PLAN
 * §9.4). Persistir sugestão cosmética no trace inflaria a auditoria sem leitor.
 */
function chatResultDe({ conversa, mensagem, trace, followUps = [], replayed = false, title = null }) {
  const t = trace || {};
  const filtrado = t.outcome === 'FILTERED';
  return {
    conversationId: (conversa && conversa.ID) || null,
    // Preenchido SÓ no turno que CRIOU a conversa (e no replay dele): é como a
    // tela mostra o título no cabeçalho sem esperar a lista recarregar. Nulo
    // nos turnos seguintes — e a tela não pode deixar um nulo apagar o título
    // que já está na tela.
    title: title ?? null,
    seq: Number((mensagem && mensagem.seq) ?? 0),
    content: (mensagem && mensagem.content) ?? null,
    anchors: t.anchors ?? '[]',
    plan: t.plan ?? null,
    plannerOutcome: t.plannerOutcome ?? null,
    followUps: JSON.stringify(Array.isArray(followUps) ? followUps : []),
    replayed: !!replayed,
    outcome: t.outcome ?? 'OK',
    code: filtrado ? 'ai_chat_content_filtered' : null,
    message: filtrado ? msg('ai_chat_content_filtered', { conversation: (conversa && conversa.ID) || '' }) : null,
    truncated: !!t.truncated,
    model: t.model ?? null,
    locale: t.locale ?? null,
    // `durationMs` é do TURNO (planner + resposta), medido aqui; no replay é 0
    // porque nada foi executado — cobrar latência de um turno não executado
    // faria a aba Desempenho medir o retry como se fosse trabalho novo.
    durationMs: replayed ? 0 : Number(t.durationMs ?? 0),
    promptTokens: replayed ? 0 : Number(t.promptTokens ?? 0),
    completionTokens: replayed ? 0 : Number(t.completionTokens ?? 0),
  };
}

/**
 * Agregado da conversa para a aba Desempenho.
 *
 * Puro de propósito: quem lê o banco é o handler (com as COLUNAS nomeadas, sem
 * `output`), e a conta fica testável sem CAP.
 */
function estatisticasDe(conversa, traces) {
  const lista = Array.isArray(traces) ? traces : [];
  const soma = (campo) => lista.reduce((s, t) => s + (Number(t[campo]) || 0), 0);
  const duracoes = lista.map((t) => Number(t.durationMs)).filter((n) => Number.isFinite(n));
  return {
    turns: Number((conversa && conversa.turns) ?? 0) || 0,
    promptTokens: soma('promptTokens'),
    completionTokens: soma('completionTokens'),
    avgDurationMs: duracoes.length ? Math.round(duracoes.reduce((s, n) => s + n, 0) / duracoes.length) : 0,
    filtered: lista.filter((t) => t.outcome === 'FILTERED').length,
    truncated: lista.filter((t) => !!t.truncated).length,
  };
}

/**
 * Chave de cache da explicação: a evidência E o modelo que a explicou
 * (ai-capabilities §6.2.4). Troca de modelo é snapshot novo, e o cache nunca serve
 * texto de outro modelo. Pela função canônica de hash da camada
 * (`context-builder.js`), a mesma do `contextHash`.
 */
function chaveDeCache(contextHash, modelo) { return hashOf({ contextHash, model: modelo }); }

/**
 * Internos expostos para teste DIRETO — a classificação do content filter, a
 * separação/validação das âncoras, o parse com degradação, a redação da
 * evidência e a montagem do resultado são regras próprias desta camada, e teste
 * por grep de source prova só que o código existe, nunca que ele decide certo.
 */
const _testables = Object.freeze({
  foiFiltrado, separarAncoras, CONTENT_FILTER_MARKERS, respostaDe,
  tituloDe, CHAT_INPUT_MAX_CHARS, CHAT_HISTORY_MAX_TURNS, FOLLOW_UPS_MAX,
  FOLLOW_UP_MAX_CHARS, BRANCH_CONTEXT_MAX_CHARS, parseRespostaChat, chaveDeCache,
});

module.exports = cds.service.impl(function () {
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;

  /** Identidade do turno — a mesma que grava `createdBy` e a que a guarda compara. */
  const idDe = (req) => (req.user && req.user.id) || 'anonymous';

  /**
   * Grava uma linha que NÃO disputa a chave de cache: `cacheKey` = o próprio ID.
   * É a linha de falha (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.6, regras 1 a 3) e a do
   * preparo de bifurcação. Roda em transação curta PRÓPRIA, depois da chamada ao
   * modelo; se a gravação falhar, loga e quem chamou segue com o próprio desfecho
   * — a linha é registro, e nunca troca o erro que o usuário vai ver.
   */
  const gravarLinhaForaDoCache = async (tenant, linha) => {
    const ID = cds.utils.uuid();
    try {
      await cds.tx({ tenant }, (db) => db.run(INSERT.into(ENT_TRACES).entries({
        ...linha, ID, cacheKey: ID, createdAt: new Date().toISOString(),
      })));
    } catch (e) {
      LOG.warn?.(`[ai] linha de ${linha.operation} (${linha.outcome}) não gravada: ${e && e.message}`);
    }
  };

  /** `Admin`/`TenantAdmin`: MANTÊM a conversa de outro. Ler e continuar são do dono. */
  const podeAuditar = (req) => PAPEIS_DE_AUDITORIA.some(
    (papel) => !!(req.user && typeof req.user.is === 'function' && req.user.is(papel)));

  /**
   * Veredito sobre o `clientTurnId` recebido — UMA leitura, QUATRO desfechos, e
   * cada um tem reação própria. A função existe porque as quatro perguntas
   * ("já usaram esta chave?", "é do dono?", "o turno está completo?") se
   * respondem com as MESMAS linhas: separá-las em consultas independentes leria
   * duas vezes o mesmo estado e abriria janela para os dois degraus (fast-path e
   * colisão da UNIQUE) discordarem entre si.
   *
   *   `novo`   — ninguém usou esta chave, ou a conversa dela já foi expurgada
   *              pela retenção: segue como turno novo.
   *   `replay` — o turno é DESTE dono, é da MESMA pergunta e está completo:
   *              devolve-se o resultado pronto, custo ZERO (o contrato de
   *              idempotência).
   *   `divergente` — a chave é deste dono mas está registrada para uma pergunta
   *              DIFERENTE. Medido em 2026-09-28: sem esta conferência, um
   *              cliente que reusa o id recebe a resposta da pergunta ANTERIOR,
   *              `replayed: true`, `seq` inalterado e custo zero — a pergunta
   *              nova é ignorada em silêncio. Num produto de conformidade isso é
   *              a pior saída possível: resposta plausível para a pergunta errada.
   *              Recusar é a ÚNICA saída correta, porque a UNIQUE global
   *              `[clientTurnId]` do tenant impede gravar um turno novo com a
   *              mesma chave — não existe caminho de "seguir adiante".
   *   `em_voo` — defesa para pergunta persistida sem resposta. Pergunta e
   *              resposta entram na mesma `cds.tx` de persistência; o estado
   *              não é visível num turno íntegro, e só apareceria se a
   *              atomicidade entre os dois INSERTs fosse quebrada.
   *   `alheio` — a chave já pertence à conversa de OUTRA pessoa. Não é replay
   *              (entregaria conversa alheia a quem não pode nem lê-la) e não é
   *              turno novo: é BECO SEM SAÍDA, e por isso tem erro próprio —
   *              seguir adiante poderia pagar até quatro gerações no primeiro
   *              turno ou três nos seguintes para morrer na mesma
   *              UNIQUE, a cada tentativa, para sempre.
   */
  async function arbitrarClientTurnId(db, { clientTurnId, dono, pergunta }) {
    const daUi = await db.run(SELECT.one.from(ENT_MESSAGES).where({ clientTurnId }));
    if (!daUi) return { estado: 'novo' };
    const conversa = await db.run(SELECT.one.from(ENT_CONVERSATIONS).where({ ID: daUi.conversation_ID }));
    if (!conversa) return { estado: 'novo' };
    if (conversa.createdBy !== dono) return { estado: 'alheio' };
    // A chave é do dono — mas é da MESMA pergunta? A pergunta é persistida CRUA
    // (ver o INSERT do turno), então a comparação é exata. Aparada nas pontas
    // por tolerância deliberada: um reenvio manda o mesmo corpo, e espaço em
    // branco na borda nunca distingue duas perguntas — mas distinguiria um retry
    // legítimo de um cliente que normalize a entrada.
    if (typeof pergunta === 'string' && String(daUi.content ?? '').trim() !== pergunta.trim()) {
      return { estado: 'divergente' };
    }
    const resposta = await db.run(SELECT.one.from(ENT_MESSAGES)
      .where({ conversation_ID: daUi.conversation_ID, seq: Number(daUi.seq) + 1 }));
    if (!resposta) return { estado: 'em_voo' };
    const trace = resposta.trace_ID
      ? await db.run(SELECT.one.from(ENT_TRACES).where({ ID: resposta.trace_ID })) : null;
    return {
      estado: 'replay',
      resultado: chatResultDe({
        conversa, mensagem: resposta, trace, replayed: true,
        // O REPLAY DO 1º TURNO devolve o título, como o turno original fez: um
        // retry de rede tem de entregar o MESMO `ChatResult`, senão a tela que
        // reenviou fica sem o título que a tela que não reenviou recebeu.
        // `seqDaPergunta = turnsEsperado * 2 + 1` ⇒ a pergunta do 1º turno é a
        // de `seq` 1; nos turnos seguintes é 3, 5, … e o título já está na tela.
        title: Number(daUi.seq) === 1 ? (conversa.title ?? null) : null,
      }),
    };
  }

  // ══ VISIBILIDADE POR DONO — SEM EXCEÇÃO NESTE SERVIÇO ══════════════════════
  //
  // GUARDA: sem estes três handlers, qualquer usuário com `AI.Read` leria as
  // conversas, as mensagens e os traces de TODOS os colegas do tenant — texto
  // livre que pode citar pessoas, incidentes e nomes. A UI esconder não conta:
  // a projeção é OData e responde a qualquer `$filter` que o cliente montar.
  //
  // Leitura é do DONO para todo papel, inclusive `Admin`/`TenantAdmin`: este
  // serviço é o do copiloto. Auditoria de conversas alheias é outra porta —
  // projeção própria, papel próprio, sem este filtro — e nasce com o app que a
  // consome (contrato em docs/api/07_IA_Copiloto.md §4). O call site irmão vive
  // no handler de `chat`, que recusa continuar conversa de outro dono com
  // `ai_conversation_forbidden`: ler e continuar são duas portas, e fechar só
  // uma deixa a outra aberta.

  this.before('READ', 'AiConversations', (req) => {
    req.query.where({ createdBy: idDe(req) });
  });

  this.before('READ', 'AiTraces', (req) => {
    req.query.where({ createdBy: idDe(req) });
  });

  this.before('READ', 'AiMessages', async (req) => {
    // `AiMessages` não tem `createdBy`: o dono da mensagem é o dono da CONVERSA
    // (uma coluna repetida divergiria no dia em que alguém gravasse só uma das
    // duas). E a associação `conversation` está EXCLUÍDA da projeção — de
    // propósito, para o serviço de IA não virar porta de navegação —, então o
    // predicado não pode ser um caminho: é a lista dos ids visíveis.
    // tx-fronteira-ok -- leitura curta no `before`, ANTES de qualquer geração: a
    // regra existe para não segurar conexão do pool durante os 2–8 s da chamada
    // ao modelo, e aqui não há chamada ao modelo nenhuma.
    const minhas = await SELECT.from(ENT_CONVERSATIONS).columns('ID').where({ createdBy: idDe(req) });
    const ids = (minhas || []).map((c) => c.ID);
    req.query.where({ conversationId: { in: ids.length ? ids : [NENHUMA_CONVERSA] } });
  });

  // ══ explainFinding (IA-F1) ════════════════════════════════════════════════

  this.on('explainFinding', async (req) => {
    // Desligada, a capacidade não serve nem o cache: o ato existe para parar o que
    // ela mostra (ai-capabilities §8.4). Antes de qualquer leitura.
    if (capacidadeDesligada('EXPLICAR_ACHADO')) return req.reject(asError(aiCapabilityDisabled('EXPLICAR_ACHADO')));
    const findingId = req.data.finding;
    const tenant = req.tenant;
    const locale = resolveLocale(req.locale);

    // 1+2. achado + contexto + cache, numa tx CURTA e DESANEXADA que FECHA
    // antes da geração (o achado é do tenant do request — a tx é tenant-scoped).
    const { montado, chave, emCache } = await cds.tx({ tenant }, async (db) => {
      const encontrado = await buildContext(db, cds, { findingId });
      if (!encontrado) return {};
      // 2. cache: o trace É o cache (ADR-0011 r.6)
      //
      // A chave leva o MODELO: `cacheKey` é o hash da evidência com a identidade
      // `modelo@versão` (ai-capabilities §6.2.4), e entra na consulta. Troca de
      // modelo é snapshot novo, e o cache nunca serve texto de outro modelo. Linha
      // gravada sem ele — `cacheKey` igual ao `contextHash`, ou nulo, antes da
      // coluna — é miss UMA vez, por desenho: a explicação regenera sob demanda
      // e passa a valer a chave nova (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.6, regra 5).
      const chave = {
        finding_ID: findingId, promptId: PROMPT_ID, promptVersion: PROMPT_VERSION,
        contextHash: encontrado.contextHash,
        cacheKey: chaveDeCache(encontrado.contextHash, identidadeDoModelo(policyOf(OPERATION))),
        locale,
      };
      // O cache serve QUALQUER desfecho persistido, não só o feliz. Aceitar só
      // `OK` parecia conservador e era o oposto: a linha FILTERED já ocupa a
      // chave única, então cada clique seguinte pagava uma geração inteira ao
      // modelo, colidia na UNIQUE e devolvia a recusa velha — descartando o
      // texto recém-gerado e reportando `cached: true, 0 tokens` para uma
      // chamada que custou (achado CRÍTICO da revisão adversarial, reproduzido).
      // Servir a recusa do cache é correto E barato: o bloqueio de ENTRADA é
      // determinístico (mesmo contexto ⇒ mesmo veredito), e o caminho de volta
      // para uma explicação é mudar a evidência ou publicar o prompt `v2` —
      // ambos mudam a chave.
      const emCache = await db.run(SELECT.one.from(ENT_TRACES).where(chave));
      return { montado: encontrado, chave, emCache };
    });
    if (!montado) return req.reject(asError(entityNotFoundById('Finding', String(findingId))));
    if (emCache) return respostaDe(emCache, { cached: true });
    const { context, contextHash } = montado;

    // 3. redação (DEPOIS do hash) + prompt versionado
    const { context: seguro, maskingProfile } = redact(context, { tenant });
    const tpl = promptRegistry.load(PROMPT_ID, PROMPT_VERSION);
    const system = promptRegistry.render(tpl.system, { locale });
    // `locale` vai TAMBÉM no bloco do usuário. Medido em 2026-09-28 na superfície
    // irmã da narrativa: a instrução de língua só no `# system` perdia para a
    // inércia do inglês em 4–5 de 5 amostras, e aqui é PIOR — entre a regra e o
    // ponto em que o modelo escreve entram até 16 mensagens de histórico, que
    // reapresentam as respostas anteriores VERBATIM: a primeira resposta em inglês
    // vira exemplo em inglês colado antes de cada pergunta nova, e a deriva deixa
    // de ser aleatória para virar estado da conversa.
    const input = promptRegistry.render(tpl.user, { context: JSON.stringify(seguro, null, 1), locale });

    // 4. geração FORA de transação — teto, metering e RG são da IA-F0, e cada
    // um deles abre a própria tx curta lá dentro (PLAN §4.2).
    const t0 = Date.now();
    const doPrompt = { operation: OPERATION, promptId: PROMPT_ID, promptVersion: PROMPT_VERSION };
    let r;
    let erro = null;
    let outcome = 'OK';
    try {
      r = await orchestrate({ tenant, operation: OPERATION, input, system, cds, logger: LOG });
    } catch (e) {
      // FALHA deixa linha (ai-capabilities §2.7.1): chamada tentada que não
      // devolveu resposta utilizável. Fora do cache (`cacheKey` = ID), então o
      // clique seguinte gera de novo em vez de servir a falha. O erro sobe igual.
      if (desfechoDaChamada(e) === 'FAILED') {
        const item = geracao({ ...doPrompt, erro: e, outcome: 'FAILED', durationMs: Date.now() - t0 });
        await gravarLinhaForaDoCache(tenant, {
          finding_ID: findingId, ...doPrompt, model: item.model,
          contextHash, maskingProfile, locale, outcome: 'FAILED',
          output: null, anchors: '[]',
          promptTokens: item.promptTokens, completionTokens: item.completionTokens,
          durationMs: item.durationMs, truncated: false, createdBy: idDe(req),
          generations: JSON.stringify([item]),
        });
      }
      if (!foiFiltrado(e)) throw e;   // budget/transporte sobem intactos
      outcome = 'FILTERED';
      erro = e;
    }
    const durationMs = Date.now() - t0;

    const { content, anchors } = outcome === 'OK' ? separarAncoras(r.content) : { content: null, anchors: [] };
    const trace = {
      finding_ID: findingId, operation: OPERATION,
      promptId: PROMPT_ID, promptVersion: PROMPT_VERSION,
      model: outcome === 'OK' ? r.model : identidadeDoModelo(policyOf(OPERATION)),
      // `cacheKey` = o hash da evidência com a identidade do modelo — a MESMA da
      // consulta acima. Dois cliques simultâneos no mesmo achado chegam à UNIQUE
      // com a mesma tupla, e o perdedor relê o vencedor logo abaixo. (O chat grava
      // aqui o ID do próprio trace e por isso nunca disputa a chave; o porquê
      // inteiro está em `db/schema.cds`, no campo.)
      contextHash, cacheKey: chave.cacheKey, maskingProfile, locale, outcome,
      output: content,
      anchors: JSON.stringify(anchors),
      promptTokens: outcome === 'OK' ? r.usage.promptTokens : 0,
      completionTokens: outcome === 'OK' ? r.usage.completionTokens : 0,
      durationMs,
      truncated: outcome === 'OK' ? !!r.truncated : false,
      createdBy: idDe(req),
      createdAt: new Date().toISOString(),
      generations: JSON.stringify([geracao({ ...doPrompt, r: outcome === 'OK' ? r : null, erro, outcome, durationMs })]),
    };

    // 5. persistência do trace em tx CURTA própria — inclusive no bloqueio.
    // Dois cliques simultâneos no mesmo achado colidem na UNIQUE: o perdedor
    // RELÊ e devolve a resposta do vencedor — as duas respostas idênticas, um
    // trace só.
    let gravado;
    try {
      gravado = await cds.tx({ tenant }, async (db) => {
        const res = await db.run(INSERT.into(ENT_TRACES).entries(trace));
        const comId = { ...trace, ID: (res && res.ID) || (Array.isArray(res) && res[0] && res[0].ID) || undefined };
        if (comId.ID) return comId;
        return await db.run(SELECT.one.from(ENT_TRACES).where(chave)) || comId;
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      const vencedor = await cds.tx({ tenant }, (db) => db.run(SELECT.one.from(ENT_TRACES).where(chave)));
      if (vencedor) return respostaDe(vencedor, { cached: true });
      throw e;
    }
    return respostaDe(gravado, { cached: false });
  });

  // ══ chat (IA-F1c) ═════════════════════════════════════════════════════════

  this.on('chat', async (req) => {
    // Antes até do replay de turno: desligada, a conversa não devolve nem o que já gerou.
    if (capacidadeDesligada('CONVERSA_DE_RECORTE')) return req.reject(asError(aiCapabilityDisabled('CONVERSA_DE_RECORTE')));
    const tenant = req.tenant;
    const locale = resolveLocale(req.locale);
    const dono = idDe(req);
    const clientTurnId = req.data.clientTurnId;
    const pergunta = req.data.message;
    const conversationId = req.data.conversation || null;

    // ── tx0 · FAST-PATH DE IDEMPOTÊNCIA (antes de QUALQUER chamada paga) ────
    // GUARDA: impede que o reenvio de um turno cuja resposta HTTP se perdeu
    // vire uma segunda geração paga e um turno duplicado. Rodando depois do
    // planner, o retry pagaria o plano em silêncio sob um contrato de custo zero.
    if (clientTurnId) {
      const veredito = await cds.tx({ tenant }, (db) => arbitrarClientTurnId(db, { clientTurnId, dono, pergunta }));
      if (veredito.estado === 'replay') return veredito.resultado;
      // GUARDA: a chave é deste dono mas de OUTRA pergunta. Sem ela, o replay
      // devolveria a resposta anterior para a pergunta nova, em silêncio.
      if (veredito.estado === 'divergente') {
        return req.reject(asError(aiClientTurnIdReused(String(clientTurnId))));
      }
      // GUARDA: a chave já é de OUTRO dono — recusa TERMINAL, e aqui, antes de
      // gastar. Deixar seguir poderia custar até quatro gerações no primeiro
      // turno ou três nos seguintes e terminaria em `ai_conversation_busy`, que a UI
      // traduz como "aguarde e tente de novo" — instrução que transforma um
      // beco sem saída em reenvio infinito. O erro próprio diz a única coisa
      // que resolve: gerar um id de turno novo.
      if (veredito.estado === 'alheio') {
        return req.reject(asError(aiClientTurnIdInUse(String(clientTurnId))));
      }
    }

    // ── validações de ENTRADA ───────────────────────────────────────────────
    if (typeof pergunta !== 'string' || !pergunta.trim()) return req.reject(asError(fieldRequired('message')));
    // `clientTurnId` é OBRIGATÓRIO, e não opcional-com-default: gerá-lo aqui
    // daria um id novo a cada reenvio e a idempotência inteira viraria decorativa.
    if (!clientTurnId) return req.reject(asError(fieldRequired('clientTurnId')));
    if (pergunta.length > CHAT_INPUT_MAX_CHARS) {
      return req.reject(asError(aiInputTooLong(pergunta.length, CHAT_INPUT_MAX_CHARS)));
    }

    // ── BIFURCAÇÃO: só no 1º turno; numa continuação os dois são IGNORADOS,
    // como o `scope` — a conversa já nasceu, com ou sem herança. O texto é
    // entrada do usuário e tem teto, pelo mesmo motivo da pergunta.
    const branchOf = !conversationId && req.data.branchOf ? String(req.data.branchOf) : null;
    const branchContext = !conversationId && req.data.branchContext != null
      ? String(req.data.branchContext) : null;
    if (conversationId && (req.data.branchOf || req.data.branchContext)) {
      LOG.info(`[ai] chat: branchOf/branchContext ignorados numa continuação (${conversationId})`);
    }
    if (branchContext && branchContext.length > BRANCH_CONTEXT_MAX_CHARS) {
      return req.reject(asError(aiBranchContextTooLong(branchContext.length, BRANCH_CONTEXT_MAX_CHARS)));
    }

    // ── validações de ESTADO (tx curta) — tudo ANTES de qualquer geração ────
    const estado = await cds.tx({ tenant }, async (db) => {
      let conversa = null;
      if (conversationId) {
        conversa = await db.run(SELECT.one.from(ENT_CONVERSATIONS).where({ ID: conversationId }));
        if (!conversa) return { erro: aiConversationNotFound(String(conversationId)) };
        // CALL SITE da visibilidade (§3.6): ler é do dono e dos auditores;
        // CONTINUAR é só do dono — nem Admin escreve na conversa de outro.
        if (conversa.createdBy !== dono) return { erro: aiConversationForbidden(String(conversationId)) };
      }
      // O escopo CONGELA na criação (ADR-0038 r.1): ao continuar, o `scope` do
      // request é ignorado e o teto vem das FKs gravadas — aceitar o do request
      // deixaria um turno novo enxergar fora do recorte que a conversa declara.
      const escopo = conversa
        ? escopoNormalizado({ system: conversa.system_ID, source: conversa.source_ID, matrix: conversa.matrix_ID })
        : escopoNormalizado(req.data.scope);
      const { names, missing } = await resolveScopeNames(db, cds, escopo);
      // A PRIMEIRA dimensão ausente, e o id DELA: `{dimension}` e `{id}` têm de
      // descrever a mesma coisa. Listar as três e mostrar um id só produziria
      // uma frase que manda o usuário procurar o id errado no seletor errado.
      if (missing.length) {
        const dim = missing[0];
        return { erro: aiScopeNotFound(dim, String(escopo[dim])) };
      }
      // A ORIGEM da bifurcação é validada como a continuação valida a conversa:
      // existe e é do dono. Sem origem válida nada é herdado — nem gravado.
      let origem = null;
      if (branchOf) {
        origem = await db.run(SELECT.one.from(ENT_CONVERSATIONS).columns('ID', 'createdBy').where({ ID: branchOf }));
        if (!origem) return { erro: aiConversationNotFound(branchOf) };
        if (origem.createdBy !== dono) return { erro: aiConversationForbidden(branchOf) };
      }
      return { conversa, escopo, scopeNames: names, origem };
    });
    if (estado.erro) return req.reject(asError(estado.erro));

    // ── redação da pergunta, guardando o DICIONÁRIO DO TURNO ───────────────
    // P7: texto livre do usuário é DADO e passa pela MESMA varredura do
    // grounding — é o que faz a pergunta que cita um e-mail e a evidência que
    // contém o e-mail convergirem no mesmo pseudônimo.
    const dicionario = new Map();
    const { texto: perguntaSegura } = redigirTextoComDicionario(pergunta, tenant, dicionario);
    // O ESCOPO passa pela mesma varredura, e pelo MESMO dicionário: nome de
    // sistema/conector/matriz é texto do cliente e pode carregar pessoa
    // ("S4 PRD (resp. joao.silva@cliente.com)"). Redigir a pergunta e mandar o
    // escopo cru no mesmo prompt não é meia proteção — é nenhuma: os dois textos
    // se correlacionam no provedor.
    const escopoSeguro = redigirNomesDoEscopo(estado.scopeNames, { tenant, dicionario });

    // O relógio começa aqui: `durationMs` do turno inclui o planner, porque é
    // isso que o usuário espera olhando a tela (PLAN §6-R8 mede o custo do
    // plano por este número).
    const t0 = Date.now();

    // ── TÍTULO da conversa: geração PARALELA, fora do caminho crítico ──────
    //
    // Disparada AQUI, antes do planner, e aguardada só na hora de gravar. Ela
    // corre junto com o planner (que pode retentar) e a resposta (40
    // tokens de saída contra 300 e 700), reduzindo a latência do 1º turno
    // por ela — que era exatamente o custo que a decisão original de
    // `tituloDe` recusava.
    //
    // NÃO MOVER O `await` PARA CÁ. Aguardar aqui serializa a chamada e devolve
    // a latência: o teste que protege isso é o elo 7 da cadeia (durationMs com
    // o knob ligado × desligado).
    //
    // Só no 1º turno: a conversa já existente tem título, e regerá-lo cobraria
    // o cliente por conversa em vez de por criação.
    // As GERAÇÕES do turno, uma por chamada ao modelo — planos, título e resposta
    // —, que a linha do turno lista em `generations` (ai-capabilities §2.7.1). O
    // título e o planejador empurram as suas; a resposta entra na hora de gravar.
    const geracoesDoTurno = [];
    const usoDoTitulo = { promptTokens: 0, completionTokens: 0 };
    const pTitulo = estado.conversa ? Promise.resolve(null) : gerarTitulo({
      tenant, perguntaSegura, escopoSeguro, dicionario, locale, usageOut: usoDoTitulo,
      geracoesOut: geracoesDoTurno, logger: LOG,
    });

    // ── planner FORA de transação (chamada HTTP paga) ──────────────────────
    // Nunca propaga exceção nem bloqueia a resposta: plano imprestável degrada
    // para o retrato padrão com `plannerOutcome: 'FALLBACK'` (PLAN §3.5-b).
    // O turno paga DUAS gerações (plano + resposta) e a régua não pode esconder
    // isso: `usoDoPlano` traz o consumo do planner para somar no trace e no
    // `ChatResult` (contrato publicado: "totais do turno"). Medir só a resposta
    // deixaria o custo do plano invisível exatamente na tela criada para
    // vigiá-lo (PLAN §6-R8) — o metering por operação segue separando as duas.
    const usoDoPlano = { promptTokens: 0, completionTokens: 0 };
    const planejar = async () => {
      const uso = { promptTokens: 0, completionTokens: 0 };
      const bruto = await planAnalysis({
        tenant, question: perguntaSegura, scopeNames: escopoSeguro, cds, usageOut: uso,
        geracoesOut: geracoesDoTurno, logger: LOG,
      });
      usoDoPlano.promptTokens += uso.promptTokens;
      usoDoPlano.completionTokens += uso.completionTokens;
      // Validação em tx curta PRÓPRIA (o lookup nome→ID lê o banco), separada
      // da tx1 de propósito: é o veredito dela que decide a retentativa, e a
      // nova chamada HTTP do planner não pode acontecer com transação aberta.
      return cds.tx({ tenant }, (db) => validateSpec(bruto, {
        scope: estado.escopo, turnDict: dicionario, lookupRef: makeRefLookup(db, cds),
      }));
    };
    let plano = await planejar();
    if (plano.outcome === ANALYSIS_OUTCOMES.FALLBACK) {
      // UMA única retentativa (ADR-0038 r.6). Plano inválido nunca vira
      // consulta — e responder "compare as janelas" com o retrato padrão SEM
      // dizer isso seria responder a outra pergunta com convicção. Persistindo
      // inválido, a degradação segue adiante DECLARADA: o marcador
      // `analysisFallback` entra no contexto e a regra de prompt obriga a
      // resposta a abrir avisando. O custo da retentativa soma nos totais do
      // turno como qualquer geração (usoDoPlano acumula as duas).
      plano = await planejar();
    }
    const { applied, outcome: plannerOutcome } = plano;

    // ── identidade da conversa: id PRÉ-GERADO, gravação só na tx2 ──────────
    //
    // A conversa nova nasce em MEMÓRIA e só vira linha na transação que
    // persiste o turno inteiro — a conversa e o seu primeiro turno são gravados
    // JUNTOS ou não são gravados. O id não precisa do banco para existir, e é
    // ele que dá identidade ao trace, às duas mensagens e ao `conversationId`
    // devolvido; o 1º turno responde este id.
    //
    // GUARDA: um INSERT antecipado deixaria uma conversa `turns = 0` sem
    // mensagem nenhuma a cada turno que MORRESSE depois dele — teto mensal de
    // tokens esgotado, falha de transporte, recusa por concorrência. E o retry
    // com o MESMO `clientTurnId` não replayaria (nada teria sido persistido):
    // criaria mais uma. Com o teto esgotado, cada clique depositaria lixo novo
    // na lista do usuário, indefinidamente.
    const conversaNova = !estado.conversa;
    const conversa = estado.conversa || {
      ID: cds.utils.uuid(),
      title: tituloDe(pergunta),
      system_ID: estado.escopo.system || null,
      source_ID: estado.escopo.source || null,
      matrix_ID: estado.escopo.matrix || null,
      turns: 0,
      // Bifurcação: gravados JUNTO com o 1º turno, na tx2 (`...conversa`). Só
      // com origem validada — e o texto herdado só com origem, porque contexto
      // sem "de onde" não é auditável.
      branchOf_ID: estado.origem ? estado.origem.ID : null,
      branchContext: estado.origem && branchContext ? branchContext : null,
    };

    // ── CONTEXTO HERDADO — em TODO turno da conversa bifurcada ─────────────
    // Redigido com o dicionário DESTE turno, como a pergunta e o histórico: o
    // texto é legível no banco e pseudonimizado no provedor (P6). Na
    // continuação ele vem da linha lida na tx de estado (`SELECT *`). Vazio na
    // conversa comum: o bloco existe no prompt v2, e vazio é o estado normal.
    const heranca = conversa.branchContext
      ? redigirTextoComDicionario(String(conversa.branchContext), tenant, dicionario).texto
      : '';

    // ── tx1 · evidência + histórico ────────────────────────────────────────
    const preparo = await cds.tx({ tenant }, async (db) => {
      // `validateSpec` (já resolvido acima, em tx própria) é a ÚNICA porta
      // pela qual um plano do modelo vira consulta; aqui o spec APLICADO só é
      // executado. `nowMs: t0` ancora as janelas no MESMO instante que o
      // `asOf` persistido no trace — dois relógios contariam duas histórias.
      const { context, contextHash } = await buildScopedContext(db, cds, {
        scope: estado.escopo, spec: applied, nowMs: t0,
        analysisFallback: plannerOutcome === ANALYSIS_OUTCOMES.FALLBACK,
      });
      // Janela de histórico: os últimos N TURNOS = 2N mensagens. Lidas em ordem
      // decrescente (é o fim da conversa que importa) e reinvertidas para o
      // prompt, que precisa delas em ordem cronológica. Conversa que ainda não
      // existe no banco não tem histórico a consultar — a consulta é pulada, e
      // não "feita e vazia", porque perguntar por linhas de uma conversa que
      // nasce nesta requisição é gastar ida ao banco para confirmar o óbvio.
      const recentes = conversaNova ? [] : await db.run(SELECT.from(ENT_MESSAGES)
        .columns('seq', 'role', 'content')
        .where({ conversation_ID: conversa.ID })
        .orderBy('seq desc').limit(CHAT_HISTORY_MAX_TURNS * 2));
      return { context, contextHash, historico: (recentes || []).slice().reverse() };
    });

    // ── redação da evidência e do histórico, FORA de transação ─────────────
    const { context: evidencia, maskingProfile } = redigirEvidencia(preparo.context, { tenant });
    const historicoSeguro = historicoParaPrompt(preparo.historico, { tenant, dicionario });

    // ── geração FORA de transação ─────────────────────────────────────────
    const tpl = promptRegistry.load(CHAT_PROMPT_ID, CHAT_PROMPT_VERSION);
    const system = promptRegistry.render(tpl.system, { locale });
    // `locale` vai TAMBÉM no bloco do usuário. Medido em 2026-09-28 na superfície
    // irmã da narrativa: a instrução de língua só no `# system` perdia para a
    // inércia do inglês em 4–5 de 5 amostras, e aqui é PIOR — entre a regra e o
    // ponto em que o modelo escreve entram até 16 mensagens de histórico, que
    // reapresentam as respostas anteriores VERBATIM: a primeira resposta em inglês
    // vira exemplo em inglês colado antes de cada pergunta nova, e a deriva deixa
    // de ser aleatória para virar estado da conversa.
    const input = promptRegistry.render(tpl.user, {
      context: JSON.stringify(evidencia, null, 1), inherited: heranca, question: perguntaSegura, locale,
    });

    // O QUE FOI ANALISADO É O QUE O EXECUTOR RODOU. `context.analysis` é o
    // bloco que o `buildScopedContext` publica descrevendo o recorte que DE FATO
    // virou CQN: a janela já resolvida em `from`/`to`, os filtros que
    // sobreviveram à allowlist do executor, as dimensões realmente agregáveis, o
    // limite de exemplos que valeu. O spec do planner descreve o que foi PEDIDO
    // — e as duas coisas divergem por construção, porque o executor descarta o
    // que não sabe executar.
    //
    // Persistir o pedido fazia a trilha de auditoria E os chips da tela (que
    // leem este mesmo objeto pelo `ChatResult.plan`) AFIRMAREM um recorte que
    // nunca virou consulta — responder com convicção a uma pergunta diferente da
    // que foi feita, que é o defeito que este produto inteiro existe para
    // evitar. ADR-0038 r.6: "a auditoria mostra o que FOI analisado, não o que o
    // modelo quis". Tela e trace passam a falar do mesmo objeto: divergir deixa
    // de ser possível.
    // Pela FRONTEIRA NOMEADA (A135). Espalhar `context.analysis` por conta
    // própria deixava `analysisFallback` de fora: a resposta que veio de um
    // plano DEGRADADO ficava indistinguível da que veio do plano completo,
    // tanto no `AiTraces.plan` quanto no `ChatResult.plan`. O builder já
    // publica o marcador; o que faltava era alguém lê-lo por onde ele sai.
    //
    // Montado AQUI, antes da resposta, porque é o mesmo `plan` na linha do turno
    // e na linha de falha da resposta — ele só depende do que o executor rodou.
    const analiseExecutada = executedPlan(preparo.context);
    const planGravado = JSON.stringify({
      // Sem o bloco do executor não há recorte a afirmar, e o que se grava é
      // só a reprodutibilidade — NUNCA o spec do planner de volta: um plano
      // que ninguém executou é pior que plano nenhum, porque parece uma
      // medição.
      ...(analiseExecutada && typeof analiseExecutada === 'object' ? analiseExecutada : {}),
      // Plano persistido sozinho não reproduz análise nenhuma (os dados
      // evoluem entre turnos): o trio plano + instante + `contextHash` (a
      // impressão digital da evidência RESULTANTE) é o que a auditoria precisa
      // (ADR-0038, consequências). `asOf` é o MESMO `t0` que ancorou as
      // janelas — dois relógios contariam duas histórias.
      asOf: new Date(t0).toISOString(),
      plannerModel: policyOf(PLAN_OPERATION).model_name,
    });

    const daResposta = { operation: CHAT_OPERATION, promptId: CHAT_PROMPT_ID, promptVersion: CHAT_PROMPT_VERSION };
    const tResposta = Date.now();
    let r;
    let erroDaResposta = null;
    let outcome = 'OK';
    try {
      r = await orchestrate({
        tenant, operation: CHAT_OPERATION, input, system, history: historicoSeguro, cds, logger: LOG,
      });
    } catch (e) {
      // FALHA da resposta deixa a linha do turno (ai-capabilities §2.7.1): o plano
      // e o título já foram pagos, e a linha diz isso. Fora do cache (`cacheKey` =
      // ID); conversa só quando ela já existe — a nova nasce na tx2, que não chega
      // a rodar. Nenhuma mensagem é gravada, e o erro sobe igual.
      if (desfechoDaChamada(e) === 'FAILED') {
        // A duração do item é a da chamada que falhou, medida antes de esperar o
        // título, que corre em paralelo e entra na lista da linha.
        const duracaoDaFalha = Date.now() - tResposta;
        await pTitulo;   // nunca rejeita
        const item = geracao({ ...daResposta, erro: e, outcome: 'FAILED', durationMs: duracaoDaFalha });
        await gravarLinhaForaDoCache(tenant, {
          conversation_ID: conversaNova ? null : conversa.ID,
          ...daResposta, model: item.model,
          contextHash: preparo.contextHash, maskingProfile, locale, outcome: 'FAILED',
          output: null, anchors: '[]', plan: planGravado, plannerOutcome,
          promptTokens: usoDoPlano.promptTokens + usoDoTitulo.promptTokens + item.promptTokens,
          completionTokens: usoDoPlano.completionTokens + usoDoTitulo.completionTokens + item.completionTokens,
          durationMs: Date.now() - t0, truncated: false, createdBy: dono,
          generations: JSON.stringify([...geracoesDoTurno, item]),
        });
      }
      // Mesmo regime da IA-F1: budget/transporte sobem intactos; filtro é
      // DESFECHO e viaja no resultado. Cobre também o bloqueio que tenha
      // ocorrido no planner: `planAnalysis` nunca propaga, mas a mesma pergunta
      // reprovada lá reprova aqui, e é aqui que o desfecho vira `FILTERED`.
      if (!foiFiltrado(e)) throw e;
      outcome = 'FILTERED';
      erroDaResposta = e;
    }
    const duracaoDaResposta = Date.now() - tResposta;
    const durationMs = Date.now() - t0;

    // ── parse com degradação + conferência das âncoras ────────────────────
    const bruta = outcome === 'OK'
      ? parseRespostaChat(r.content)
      : { answer: null, anchorIds: [], followUps: [], degraded: false };
    if (bruta.degraded) {
      LOG.warn?.(`[ai] ${CHAT_OPERATION} devolveu envelope não-JSON — resposta entregue como texto bruto`);
    }
    // Confere contra os ids que o MODELO VIU (o contexto redigido): é essa a
    // lista de onde ele podia copiar. Ela é idêntica à do contexto cru porque
    // `CITABLE_IDS` está fora da varredura de redação — e é por isso que está.
    const ancoras = filtrarAncoras(bruta.anchorIds, evidencia[CITABLE_KEY]);
    const followUps = caparFollowUps(bruta.followUps);

    // ── tx2 · persistência ATÔMICA do turno ───────────────────────────────
    const agora = new Date().toISOString();
    const traceId = cds.utils.uuid();

    // O TÍTULO É COLHIDO AQUI, e não antes: a promessa foi disparada lá em cima
    // e a esta altura já resolveu (40 tokens de saída contra os 700 da resposta
    // que acabou de voltar). `null` — geração desligada, falha ou título
    // imprestável — cai no comportamento de sempre.
    const tituloGeradoDoTurno = await pTitulo;
    const titulo = tituloGeradoDoTurno || tituloDe(pergunta);
    if (conversaNova) conversa.title = titulo;

    const traceDoTurno = {
      ID: traceId,
      conversation_ID: conversa.ID,
      operation: CHAT_OPERATION,
      promptId: CHAT_PROMPT_ID, promptVersion: CHAT_PROMPT_VERSION,
      model: outcome === 'OK' ? r.model : identidadeDoModelo(policyOf(CHAT_OPERATION)),
      contextHash: preparo.contextHash,
      // A IDENTIDADE DA PRÓPRIA LINHA como chave de cache = "não disputo a chave".
      // Diálogo não cacheia (a janela de histórico muda a cada turno), e a vista
      // `inventory` não tem `period`: o `contextHash` dela é determinístico e
      // permanente. Sem esta coluna, o 2º turno da mesma pergunta chegaria à
      // UNIQUE com a MESMA tupla do 1º — o nulo de `finding` PARTICIPA da chave no
      // HANA, medição em `db/schema.cds` — e derrubaria a transação inteira do
      // turno, devolvendo 409 sobre plano e resposta JÁ PAGOS. `contextHash`
      // continua gravado igual: é a impressão digital da evidência, nunca a chave.
      cacheKey: traceId,
      maskingProfile, locale, outcome,
      output: outcome === 'OK' ? bruta.answer : null,
      anchors: JSON.stringify(ancoras),
      plan: planGravado,
      plannerOutcome,
      // TOTAIS DO TURNO: planner (inclusive retentativa) + resposta + título.
      // `durationMs` já mede o turno inteiro
      // desde `t0`; medir tokens só da resposta deixaria as duas réguas do mesmo
      // trace falando de janelas diferentes, e o custo do planner ficaria fora
      // do extrato por conversa que a aba Desempenho publica.
      // Até QUATRO gerações no 1º turno (até dois planos, resposta e título),
      // até três nos seguintes. O título segue o molde do planner: não tem trace próprio
      // — o trace é do TURNO (ADR-0038 r.4) —, e o que separa o custo dele no
      // extrato é a `operation` própria, que vira linha rica no metering.
      // `usoDoTitulo` fica zerado quando não houve geração, então a soma é a
      // mesma expressão nos dois casos. FILTERED zera somente o uso da resposta
      // nesta linha de trace; o planner e o título mantêm seu uso. Se o erro
      // do Orchestration trouxe usage, `orchestrate` o mede no caminho de erro.
      promptTokens: (outcome === 'OK' ? r.usage.promptTokens : 0)
        + usoDoPlano.promptTokens + usoDoTitulo.promptTokens,
      completionTokens: (outcome === 'OK' ? r.usage.completionTokens : 0)
        + usoDoPlano.completionTokens + usoDoTitulo.completionTokens,
      durationMs,
      truncated: outcome === 'OK' ? !!r.truncated : false,
      createdBy: dono, createdAt: agora,
      // Como cada parte do turno foi produzida: o par de prompt, a identidade do
      // modelo, o consumo e o desfecho de CADA chamada — é o que a versão do prompt
      // do plano e do título precisava para ficar registrada (ai-capabilities §2.7.1).
      generations: JSON.stringify([...geracoesDoTurno, geracao({
        ...daResposta, r: outcome === 'OK' ? r : null, erro: erroDaResposta, outcome, durationMs: duracaoDaResposta,
      })]),
    };

    const turnsEsperado = Number(conversa.turns) || 0;
    const seqDaPergunta = turnsEsperado * 2 + 1;
    const mensagemDoAssistente = {
      ID: cds.utils.uuid(), conversation_ID: conversa.ID,
      seq: seqDaPergunta + 1, role: 'assistant',
      // FILTERED persiste com `content` NULO: a recusa é parte da história da
      // conversa e sumiria se a linha não fosse gravada (ADR-0038).
      content: outcome === 'OK' ? bruta.answer : null,
      trace_ID: traceId, createdAt: agora,
    };

    // Sem inicializador: todo caminho abaixo ou ATRIBUI, ou LANÇA — nenhum
    // chega à leitura sem ter decidido. Um `false` inicial só esconderia o dia
    // em que um caminho novo esquecesse de atribuir, e o turno perdido passaria
    // por gravado.
    let ocupada;
    try {
      await cds.tx({ tenant }, async (db) => {
        if (conversaNova) {
          // RE-CONFERÊNCIA DA ORIGEM, aqui e não na tx de estado (A79). A
          // origem foi lida lá e só vira ponteiro agora; entre as duas
          // transações cabe a exclusão dela, e a aresta é ANULA — não há FK no
          // banco que impeça o ponteiro pendurado. Origem sumida ⇒ ponteiro
          // NULO com `branchContext` preservado: é o estado que a tela sabe
          // ler ("conversa de origem excluída"), e o texto herdado continua
          // sendo o que o usuário viu ao bifurcar.
          if (conversa.branchOf_ID) {
            const origemViva = await db.run(SELECT.one.from(ENT_CONVERSATIONS)
              .columns('ID').where({ ID: conversa.branchOf_ID }));
            if (!origemViva) conversa.branchOf_ID = null;
          }
          // A conversa e o seu primeiro turno entram na MESMA transação: ou os
          // dois existem, ou nenhum. `turns` já nasce 1 — a linha e o turno que
          // a justifica são gravados juntos, então não há instante em que ela
          // exista vazia.
          await db.run(INSERT.into(ENT_CONVERSATIONS).entries({
            ...conversa, turns: 1, lastAt: agora, createdBy: dono, createdAt: agora,
          }));
        } else {
          // Token otimista: outro turno concluiu entre as fases? Então a posição
          // de sequência deste já não é a que foi calculada.
          const atual = await db.run(SELECT.one.from(ENT_CONVERSATIONS)
            .columns('ID', 'turns').where({ ID: conversa.ID }));
          if (!atual || Number(atual.turns) !== turnsEsperado) throw new TurnoPerdido(conversa.ID);
        }
        await db.run(INSERT.into(ENT_TRACES).entries(traceDoTurno));
        await db.run(INSERT.into(ENT_MESSAGES).entries({
          ID: cds.utils.uuid(), conversation_ID: conversa.ID,
          seq: seqDaPergunta, role: 'user',
          // A pergunta é persistida CRUA: o transcript é o dado do cliente, no
          // banco do cliente. A pseudonimização protege o que SAI para o
          // provedor de LLM — gravar o pseudônimo faria o usuário reler a
          // própria pergunta desfigurada.
          content: pergunta, clientTurnId, createdAt: agora,
        }));
        await db.run(INSERT.into(ENT_MESSAGES).entries(mensagemDoAssistente));
        if (conversaNova) return;
        const res = await db.run(UPDATE(ENT_CONVERSATIONS)
          .set({ turns: turnsEsperado + 1, lastAt: agora })
          .where({ ID: conversa.ID, turns: turnsEsperado }));
        // Janela residual entre o re-check e este UPDATE: quem perde aqui já
        // tem o trace e as DUAS mensagens inseridos nesta transação, e só a
        // exceção os desfaz — devolver "não gravei" com eles no banco tornaria
        // falsa a promessa que a própria recusa publica.
        if (affectedRows(res, LOG) !== 1) throw new TurnoPerdido(conversa.ID);
      });
      ocupada = false;
    } catch (e) {
      // DIAGNÓSTICO DO DRIVER, montado uma vez: é ele que nomeia a constraint /
      // o índice que colidiu — e, no HANA, traz até o valor da chave. Sem isto
      // no log, uma colisão que este bloco não sabe classificar chega ao suporte
      // como um 409 genérico e não sobra pista nenhuma de qual chave caiu — e
      // uma colisão da UNIQUE `cache` de `AiTraces` é indistinguível de
      // concorrência sem o nome do índice. O `message` do driver NÃO vai ao
      // cliente (fica no log do servidor) e não carrega texto do usuário — só
      // nomes de índice, ids de prompt e hash.
      const diagnostico = {
        code: e && e.code,
        errcode: e && e.errcode,
        sqlState: e && e.sqlState,
        driverMessage: String((e && e.message) || ''),
        conversation: conversa.ID,
        seq: seqDaPergunta,
        conversaNova,
      };
      if (e instanceof TurnoPerdido) {
        // A transação reverteu: nada deste turno ficou no banco, que é
        // exatamente o que `ai_conversation_busy` afirma ao cliente.
        ocupada = true;
      } else if (isUniqueViolation(e)) {
        // O banco diz que ALGUMA chave colidiu — nunca QUAL. Classificar pelo
        // texto do erro quebraria num dos dialetos (o nome da constraint difere
        // entre SQLite e HANA), então cada caso é PROVADO relendo o estado real,
        // e o que não se prova não se afirma. As chaves MODELADAS são duas:
        //   • UNIQUE `turno` [clientTurnId], MESMO dono, turno completo → é um
        //     retry do MESMO turno, que venceu a corrida: devolve-se o turno
        //     dele (`replay`);
        //   • UNIQUE `turno`, dono DIFERENTE → a chave é de outra pessoa: recusa
        //     terminal com erro próprio, porque repetir o envio nunca vai gravar
        //     e cada volta pode custar até quatro gerações no primeiro turno ou
        //     três nos seguintes (`alheio`);
        //   • UNIQUE `turno` do próprio dono com o turno ainda em produção
        //     (`em_voo`) e UNIQUE `ordem` [conversation, seq] são, para o
        //     cliente, a mesma situação: outro turno ocupou o lugar deste e nada
        //     ficou gravado (a tx é atômica) — `ai_conversation_busy`. A `ordem`
        //     só é AFIRMADA depois de reler a posição e encontrá-la tomada.
        //
        // QUALQUER OUTRA colisão é desconhecida e sobe como erro inesperado, com
        // o diagnóstico do driver no log. Vestir de `ai_conversation_busy` o que
        // não foi provado foi o defeito que este bloco já teve: a UNIQUE `cache`
        // de `AiTraces` colidia entre dois turnos com a mesma evidência (o nulo
        // de `finding` PARTICIPA da chave no HANA — medição em `db/schema.cds`) e
        // o usuário lia "a conversa avançou: tente de novo", instrução que paga
        // plano + resposta a cada volta e nunca grava. Erro inesperado é 500,
        // aparece no monitoramento e chega com o índice do driver junto; "busy" é
        // 409 com convite ao reenvio. Errar essa classificação custa dinheiro por
        // clique e apaga a única pista do diagnóstico.
        const veredito = await cds.tx({ tenant }, (db) => arbitrarClientTurnId(db, { clientTurnId, dono, pergunta }));
        if (veredito.estado === 'replay') return veredito.resultado;
        if (veredito.estado === 'alheio') {
          return req.reject(asError(aiClientTurnIdInUse(String(clientTurnId))));
        }
        if (veredito.estado === 'divergente') {
          return req.reject(asError(aiClientTurnIdReused(String(clientTurnId))));
        }
        // `em_voo` já é prova da chave `turno` (a releitura ACHOU a mensagem
        // deste `clientTurnId`). Com `novo`, a chave `turno` está livre: sobra a
        // `ordem`, e ela se prova achando a posição de sequência já ocupada por
        // outro turno. Uma leitura, e ela só acontece no caminho raro da colisão.
        const posicaoTomada = veredito.estado === 'em_voo' ? true : !!(await cds.tx({ tenant }, (db) => db.run(
          SELECT.one.from(ENT_MESSAGES).columns('ID')
            .where({ conversation_ID: conversa.ID, seq: seqDaPergunta }))));
        if (!posicaoTomada) {
          LOG.error?.('[ai] colisão de UNIQUE NÃO MODELADA na persistência do turno '
            + '— nem `turno` [clientTurnId] nem `ordem` [conversation, seq] estão tomadas; '
            + 'não é corrida e o cliente NÃO deve reenviar', diagnostico);
          throw e;
        }
        ocupada = true;
      } else {
        throw e;
      }
      // INVARIANTE BARATA: `ocupada` afirma que OUTRO turno tomou o lugar deste.
      // Com `conversaNova`, a conversa nasceu neste request, com id gerado aqui
      // e ainda não publicado a ninguém: não havia o que disputar, e o caminho
      // novo sequer lê o token otimista (não relê `turns` nem faz o UPDATE).
      // Então "ocupada" com conversa nova não é corrida — é defeito nosso, e
      // devolver 409 mandaria o usuário repetir para sempre um turno que nunca
      // vai gravar, pagando plano e resposta a cada volta.
      if (ocupada && conversaNova) {
        LOG.error?.('[ai] INVARIANTE VIOLADA: turno recusado por "conversa ocupada" numa conversa '
          + 'criada neste próprio request — ninguém podia estar disputando-a', diagnostico);
        throw e;
      }
    }
    if (ocupada) return req.reject(asError(aiConversationBusy(String(conversa.ID))));

    return chatResultDe({
      conversa, mensagem: mensagemDoAssistente,
      trace: traceDoTurno, followUps, replayed: false,
      // Só o turno que criou a conversa devolve título — nos seguintes ele já
      // existe, e reenviá-lo faria a tela reescrever o cabeçalho a cada turno
      // (inclusive por cima de um rename feito no meio da conversa).
      title: conversaNova ? titulo : null,
    });
  });

  // ══ composeNarrative (IA-F2a) ═════════════════════════════════════════════
  //
  // Handler FINO de propósito: valida a entrada, normaliza o recorte e delega.
  // O módulo é o mesmo que o executor de relatório da IA-F2b vai chamar, e um
  // handler gordo faria a narrativa da tela e a do relatório divergirem — as
  // duas têm de sair do mesmo lugar para o relatório poder reaproveitar o cache.
  //
  // As duas recusas acontecem ANTES de qualquer geração porque as duas decidem
  // CUSTO: a profundidade escolhe o teto de saída, e a janela escolhe quanta
  // evidência entra no prompt.

  this.on('composeNarrative', async (req) => {
    if (capacidadeDesligada('NARRATIVA_DE_EVIDENCIA')) return req.reject(asError(aiCapabilityDisabled('NARRATIVA_DE_EVIDENCIA')));
    const bruto = req.data.depth;
    const depth = String(bruto ?? '').trim().toUpperCase();
    if (!Object.prototype.hasOwnProperty.call(PROFUNDIDADES, depth)) {
      return req.reject(asError(aiNarrativeDepthInvalid(String(bruto ?? ''))));
    }
    const period = req.data.period || {};
    // A MESMA função que o módulo usa para derivar a janela: validar aqui com
    // outra aritmética deixaria passar um par que o módulo depois recusaria, ou
    // recusaria um que ele aceita.
    const dias = diasDaJanela(period);
    if (dias == null || dias > SPEC_MAX_DAYS) {
      return req.reject(asError(aiNarrativePeriodInvalid(
        period.windowFrom ?? null, period.windowTo ?? null, SPEC_MAX_DAYS,
      )));
    }
    return composeNarrative({
      tenant: req.tenant,
      scope: escopoNormalizado(req.data.scope),
      period: { windowFrom: period.windowFrom, windowTo: period.windowTo },
      depth,
      locale: resolveLocale(req.locale),
      userId: idDe(req),
      cds,
      logger: LOG,
    });
  });

  // ══ aiFactsheet (IA-F2a) ══════════════════════════════════════════════════
  //
  // Leitura de configuração, não inferência: sem chamada ao modelo, sem trace e
  // sem metering. A MESMA projeção que gera o documento publicado — é isso que
  // permite conferir um contra o outro, e é o gerador com `--check` que impede a
  // ficha servida e a ficha publicada de divergirem.

  this.on('aiFactsheet', () => JSON.stringify(factsheet()));

  // ══ conversationStats (IA-F1c) ════════════════════════════════════════════

  this.on('conversationStats', async (req) => {
    const conversationId = req.data.conversation;
    if (!conversationId) return req.reject(asError(fieldRequired('conversation')));
    const tenant = req.tenant;
    const dono = idDe(req);

    const lido = await cds.tx({ tenant }, async (db) => {
      const conversa = await db.run(SELECT.one.from(ENT_CONVERSATIONS)
        .columns('ID', 'turns', 'createdBy').where({ ID: conversationId }));
      if (!conversa) return { erro: aiConversationNotFound(String(conversationId)) };
      // Dono, e só. A exceção de auditoria saiu daqui junto com a dos três
      // `before('READ')`: os números de uma conversa são leitura dela, e leitura
      // neste serviço é do dono. A tela de auditoria terá a porta própria.
      if (conversa.createdBy !== dono) {
        return { erro: aiConversationForbidden(String(conversationId)) };
      }
      // COLUNAS NOMEADAS, nunca `*`: `output` é LargeString e somar tokens não
      // pode arrastar o texto de cada turno para o cliente — a aba Desempenho é
      // agregado, não lista. Só TURNOS CONCLUÍDOS: a linha de falha da resposta e
      // a do preparo de bifurcação também levam a conversa, e não são turnos.
      const traces = await db.run(SELECT.from(ENT_TRACES)
        .columns('promptTokens', 'completionTokens', 'durationMs', 'outcome', 'truncated')
        .where({ conversation_ID: conversationId, operation: CHAT_OPERATION, outcome: { in: ['OK', 'FILTERED'] } }));
      return { conversa, traces: traces || [] };
    });
    if (lido.erro) return req.reject(asError(lido.erro));
    return estatisticasDe(lido.conversa, lido.traces);
  });

  // ══ Manutenção da conversa (PLAN §3.2 e §3.3) ════════════════════════════

  /**
   * Resolve a conversa e decide se ESTE usuário pode mantê-la.
   *
   * Manter (renomear/excluir) é do dono OU do auditor — extensão deliberada da
   * assimetria (PLAN P2). CONTINUAR segue sendo só do dono, e essa guarda é
   * outra, no handler `chat`: as duas não se confundem porque respondem perguntas
   * diferentes sobre a mesma linha.
   */
  const resolverParaManutencao = async (db, req, conversationId) => {
    const conversa = await db.run(SELECT.one.from(ENT_CONVERSATIONS)
      .columns('ID', 'title', 'createdBy').where({ ID: conversationId }));
    if (!conversa) return { erro: aiConversationNotFound(String(conversationId)) };
    if (conversa.createdBy !== idDe(req) && !podeAuditar(req)) {
      return { erro: aiConversationForbidden(String(conversationId)) };
    }
    return { conversa };
  };

  // ══ prepareBranch — o resumo que a conversa bifurcada herdará ═══════════════

  /**
   * Prepara a BIFURCAÇÃO (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA §3.2): lê a
   * conversa de origem (dono apenas, como continuar), pseudonimiza os últimos
   * turnos com um dicionário PRÓPRIO do preparo, pede o resumo ao modelo e o
   * devolve revertido — é o texto que a tela exibe e que o primeiro `chat` da
   * conversa nova recebe de volta em `branchContext`.
   *
   * Falha do modelo, flag desligada ou transcript vazio caem no trecho literal
   * (`generated: false`). Quando o preparo CHAMOU o modelo, grava a linha
   * `copilot.branch` do registro de geração (ai-capabilities §2.7.1) — com a
   * conversa de origem, fora do cache, sem conversa nova e sem mensagem; flag
   * desligada ou transcript vazio não chamam e não gravam. O custo entra também
   * no metering pela operação `copilot.branch`.
   */
  this.on('prepareBranch', async (req) => {
    if (capacidadeDesligada('CONVERSA_DE_RECORTE')) return req.reject(asError(aiCapabilityDisabled('CONVERSA_DE_RECORTE')));
    const tenant = req.tenant;
    const locale = resolveLocale(req.locale);
    const dono = idDe(req);
    const conversationId = req.data.conversation;
    if (!conversationId) return req.reject(asError(fieldRequired('conversation')));

    const estado = await cds.tx({ tenant }, async (db) => {
      const conversa = await db.run(SELECT.one.from(ENT_CONVERSATIONS).where({ ID: conversationId }));
      if (!conversa) return { erro: aiConversationNotFound(String(conversationId)) };
      if (conversa.createdBy !== dono) return { erro: aiConversationForbidden(String(conversationId)) };
      const escopo = escopoNormalizado({
        system: conversa.system_ID, source: conversa.source_ID, matrix: conversa.matrix_ID,
      });
      // Eixo excluído depois da conversa fica sem nome — o preview segue com o
      // id (a tela já sabe dizer "ambiente excluído"); não é motivo para recusar.
      const { names } = await resolveScopeNames(db, cds, escopo);
      const recentes = await db.run(SELECT.from(ENT_MESSAGES)
        .columns('seq', 'role', 'content')
        .where({ conversation_ID: conversa.ID })
        .orderBy('seq desc').limit(BRANCH_SUMMARY_TURNS * 2));
      return { conversa, escopo, names, linhas: (recentes || []).slice().reverse() };
    });
    if (estado.erro) return req.reject(asError(estado.erro));

    // Dicionário do PREPARO: o transcript e os nomes do escopo saem
    // pseudonimizados pelo mesmo mapa, e o resumo volta revertido por ele.
    const dicionario = new Map();
    const historico = historicoParaPrompt(estado.linhas, { tenant, dicionario, maxChars: BRANCH_MSG_MAX_CHARS });
    const transcriptSeguro = historico
      .map((m) => `${m.role === 'user' ? 'User' : 'Copilot'}: ${m.content}`)
      .join('\n');
    const escopoSeguro = redigirNomesDoEscopo(estado.names, { tenant, dicionario });
    const uso = { promptTokens: 0, completionTokens: 0 };
    const geracoesDoPreparo = [];
    const gerado = transcriptSeguro
      ? await gerarResumoDeBifurcacao({
        tenant, transcriptSeguro, escopoSeguro, dicionario, locale, usageOut: uso,
        geracoesOut: geracoesDoPreparo, logger: LOG,
      })
      : null;
    if (geracoesDoPreparo.length) {
      const [item] = geracoesDoPreparo;
      await gravarLinhaForaDoCache(tenant, {
        conversation_ID: estado.conversa.ID,
        operation: BRANCH_OPERATION, promptId: BRANCH_PROMPT_ID, promptVersion: BRANCH_PROMPT_VERSION,
        model: item.model,
        contextHash: hashOf({ linhas: estado.linhas, escopo: estado.escopo }),
        maskingProfile: MASKING_PROFILE, locale, outcome: item.outcome,
        output: gerado, anchors: '[]',
        promptTokens: item.promptTokens, completionTokens: item.completionTokens,
        durationMs: item.durationMs, truncated: item.finishReason === 'length', createdBy: dono,
        generations: JSON.stringify(geracoesDoPreparo),
      });
    }

    const nomesReais = ['system', 'source', 'matrix']
      .map((d) => estado.names && estado.names[d] && estado.names[d].name)
      .filter(Boolean);
    const summary = gerado ?? resumoDeterministico({
      titulo: estado.conversa.title, escopoTexto: nomesReais.join(' · '), linhas: estado.linhas, locale,
    });
    return {
      summary,
      sourceTitle: estado.conversa.title,
      scope: {
        system: estado.escopo.system || null,
        source: estado.escopo.source || null,
        matrix: estado.escopo.matrix || null,
      },
      generated: gerado !== null,
    };
  });

  /**
   * `renameConversation` — escreve a coluna `title` e NENHUMA outra.
   *
   * Não é zelo de estilo. `lastAt` é a chave temporal do expurgo, e o mapa de
   * retenção explica que a conversa envelhece PELO USO: um `set({ title, lastAt:
   * agora })` — a forma que sai por reflexo — rejuvenesceria por um ato que não
   * é uso, adiando o expurgo por `RETENTION_FINDINGS_DAYS` de uma conversa parada, com a
   * suíte verde, a lista reordenando e ninguém ligando uma coisa à outra.
   *
   * Acima de 120 não é recusa: `tituloDe` trunca, como faz no título que nasce
   * da primeira pergunta. Recusar o que a coluna aceita truncado seria inventar
   * uma regra que o produto não tem.
   */
  this.on('renameConversation', async (req) => {
    const conversationId = req.data.conversation;
    if (!conversationId) return req.reject(asError(fieldRequired('conversation')));

    // A recusa olha o BRUTO, não o normalizado: `tituloDe` nunca devolve vazio
    // — ele cai em `'…'` de propósito, porque o título que nasce da primeira
    // pergunta precisa existir mesmo quando a pergunta é só espaço. Validar o
    // retorno dele aqui seria uma guarda que nunca dispara, e o usuário salvaria
    // um título `'…'` achando que renomeou.
    if (!String(req.data.title ?? '').trim()) return req.reject(asError(fieldRequired('title')));
    const titulo = tituloDe(req.data.title);

    const feito = await cds.tx({ tenant: req.tenant }, async (db) => {
      const { conversa, erro } = await resolverParaManutencao(db, req, conversationId);
      if (erro) return { erro };
      await db.run(UPDATE(ENT_CONVERSATIONS).set({ title: titulo }).where({ ID: conversa.ID }));
      return {};
    });
    if (feito.erro) return req.reject(asError(feito.erro));
    return undefined;
  });

  /**
   * `deleteConversation` — apaga a ÁRVORE, numa transação que reverte inteira.
   *
   * A ordem é a mesma que o expurgo usa, e pelo mesmo motivo: cada `DELETE`
   * encontra vazio o conjunto que o referenciava.
   *
   *   AiMessages (conversation_ID) → AiTraces (conversation_ID) → AiConversations (ID)
   *
   * NADA no sistema avisa se um passo faltar. As duas arestas são `Association`,
   * não `Composition` — o CAP não faz deep-delete —, e o produto não gera
   * constraint de integridade: apagar a conversa apaga UMA linha e o banco fica
   * calado com as filhas penduradas.
   *
   * Por que a atomicidade não é zelo: numa exclusão parcial a mensagem órfã
   * continua ocupando o `clientTurnId` da UNIQUE **global** do tenant. Um
   * reenvio com aquele id passa pelo fast-path como turno novo, PAGA planner e
   * resposta, colide na UNIQUE no INSERT e devolve 500. "Apagou a conversa mas
   * as mensagens ficaram" não é estado degradado tolerável — é armadilha que
   * detona longe, podendo cobrar até quatro gerações no primeiro turno ou
   * três nos seguintes para devolver erro.
   */
  const apagarArvoreDaConversa = async (db, conversationId) => {
    const mensagens = await db.run(DELETE.from(ENT_MESSAGES).where({ conversation_ID: conversationId }));
    const traces = await db.run(DELETE.from(ENT_TRACES).where({ conversation_ID: conversationId }));
    // A aresta `branchOf` é ANULA (mapa de integridade): quem bifurcou daqui
    // perde o ponteiro, nunca o texto herdado nem a própria conversa. Antes do
    // DELETE, para a árvore nunca ter um instante com ponteiro pendurado.
    const bifurcadas = await db.run(UPDATE(ENT_CONVERSATIONS)
      .set({ branchOf_ID: null }).where({ branchOf_ID: conversationId }));
    const conversa = await db.run(DELETE.from(ENT_CONVERSATIONS).where({ ID: conversationId }));
    return {
      mensagens: affectedRows(mensagens, LOG),
      traces: affectedRows(traces, LOG),
      bifurcadas: affectedRows(bifurcadas, LOG),
      conversa: affectedRows(conversa, LOG),
    };
  };

  this.on('deleteConversation', async (req) => {
    const conversationId = req.data.conversation;
    if (!conversationId) return req.reject(asError(fieldRequired('conversation')));

    const feito = await cds.tx({ tenant: req.tenant }, async (db) => {
      const { conversa, erro } = await resolverParaManutencao(db, req, conversationId);
      if (erro) return { erro };
      const apagado = await apagarArvoreDaConversa(db, conversa.ID);
      // A conversa existia — foi lida duas linhas acima. Sumir aqui significa
      // que outro caminho a apagou no meio da transação; a exceção reverte tudo
      // e o cliente recebe erro, em vez de um "excluído" que não excluiu.
      if (apagado.conversa !== 1) {
        throw new Error(`deleteConversation: a conversa ${conversationId} não foi apagada (${apagado.conversa} linha(s))`);
      }
      return { apagado };
    });
    if (feito.erro) return req.reject(asError(feito.erro));
    return undefined;
  });
});

module.exports._testables = _testables;
