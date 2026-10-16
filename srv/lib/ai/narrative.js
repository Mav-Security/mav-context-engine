'use strict';

/**
 * narrative.js — a NARRATIVA de um recorte de evidência: resumo executivo e,
 * na profundidade completa, seções por tema com o que a base regulatória exige
 * e o que o responsável pode conferir (PLAN_CTX_IA_NARRATIVA §3.4).
 *
 * ── O QUE DISTINGUE ESTA SUPERFÍCIE DAS DUAS ANTERIORES ─────────────────────
 * A explicação de achado tem cache e não tem análise; a conversa tem análise e
 * não tem cache. A narrativa tem as DUAS: o recorte é DECLARADO (escopo mais
 * janela), não deduzido de pergunta livre, então não há planner — e é justamente
 * por o recorte ser declarado que a evidência é reproduzível e o trace pode ser
 * o cache. O spec é fixo, passa pela porta única do planner de qualquer forma
 * (nenhuma consulta nasce fora dela) e o executor é o mesmo da conversa.
 *
 * ── O HASH É DA EVIDÊNCIA, ANCORADO NO DIA ──────────────────────────────────
 * A janela do executor termina no INSTANTE do turno, por decisão medida da
 * IA-F1c (comparar janela em curso com janela fechada torcia todo delta). Para
 * a conversa isso é irrelevante — diálogo não cacheia. Para a narrativa seria
 * fatal: dois pedidos a um minuto de distância teriam janelas diferentes, hash
 * diferente e o cache NUNCA acertaria, com a suíte de dublê verde e o extrato
 * cobrando cada repetição. Por isso o hash não é do contexto cru: é do contexto
 * com as pontas de janela ANCORADAS NO DIA UTC. O instante verdadeiro continua
 * registrado no trace (`asOf` do plano), que é onde a auditoria o procura.
 *
 * ── A ORDEM É O DESENHO ─────────────────────────────────────────────────────
 *   0. capacidade desligada?       → 503 tipado ANTES de tudo, inclusive do cache
 *   1. escopo existe?              → erro tipado ANTES de qualquer geração
 *   2. spec pela porta única + evidência pelo executor   (tx curta, fecha)
 *   3. acervo regulatório: a GARANTIA (o desfecho dela entra na chave)
 *   4. hash da evidência ancorada no dia
 *   5. cache: o trace É o cache                          (tx curta, fecha)
 *   6. redação da evidência
 *   7. a CONSULTA, derivada da evidência REDIGIDA
 *   8. geração                                           (FORA de transação)
 *   9. envelope (ilegível ou cortado → UNREADABLE), conferência das âncoras,
 *      das citações, dos números e dos rótulos
 *  10. trace                                             (tx curta, fecha)
 *
 * O passo 7 vem DEPOIS do 6, e não antes como o esboço do PLAN sugeria, por um
 * motivo medido na revisão da IA-F1c: a consulta é derivada de nomes de regra,
 * que são texto escrito pelo cliente. Montá-la do contexto cru mandaria ao
 * provedor, na mesma chamada, o valor cru E o pseudônimo do mesmo dado —
 * entregando de graça a correlação que a pseudonimização existe para impedir.
 *
 * A GARANTIA do acervo (passo 3), ao contrário da consulta, não toca a evidência
 * — e por isso pode vir antes do hash, que é onde ela precisa estar: o desfecho
 * dela distingue os dois regimes da mesma evidência (ver o passo 3).
 *
 * Nenhuma transação atravessa a chamada HTTP ao modelo (a invariante que fechou
 * a DT do pool preso durante os 2–8 s da geração).
 */

const { validateSpec, DEFAULT_SPEC, SPEC_MAX_DAYS } = require('./analysis-planner');
const {
  buildScopedContext, resolveScopeNames, executedPlan, filtrarAncoras, CITABLE_KEY,
} = require('./context-builder-scoped');
const { hashOf } = require('./context-builder');
const { redigirEvidencia } = require('./evidence-redaction');
const promptRegistry = require('./prompt-registry');
const { extrairJson } = require('./json-response');
const {
  orchestrate, httpAiApi, aiDestination, foiFiltrado, desfechoDaChamada, geracao,
} = require('./orchestration');
const { policyOf, identidadeDoModelo } = require('./model-policy');
const { assertCapacidadeLigada } = require('./desligamento');
const grounding = require('./grounding');
const { readBoolEnv } = require('../destinations');
const { asError, aiScopeNotFound, isUniqueViolation, msg } = require('../errors');
const { conferirFiguras } = require('./figures');
const { ordenarBaldesDeCriticidade, MAX_SECOES } = require('./narrative-form');

const cds = require('@sap/cds');
const LOG = cds.log('ai-narrative');

const ENT_TRACES = 'mav.context.AiTraces';

const PROMPT_ID = 'narrative-compose';
const PROMPT_VERSION = 'v3';   // S3 — PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §4.1; v1 e v2 ficam no diretório e na trava

/** As duas profundidades e a operação de cada uma (tetos de saída no registry). */
const PROFUNDIDADES = Object.freeze({ SUMMARY: 'narrative.summary', FULL: 'narrative.full' });

/**
 * O recorte analítico da narrativa é FIXO: criticidade e regra.
 *
 * São as duas dimensões que compõem tema — "falhas de autenticação em nível
 * alto" —, e é o tema que a base regulatória sabe responder. Congelado aqui, e
 * não vindo de parâmetro, porque ele entra no hash: um recorte por request
 * multiplicaria as chaves de cache sem que ninguém tivesse pedido.
 */
const AGRUPAMENTO = Object.freeze(['criticality', 'rule']);

const DIA_MS = 86400000;

// `MAX_SECOES` — quantas seções o envelope pode trazer; o excedente é cortado e
// contado. Lido UMA vez, em narrative-form.js, onde o esquema do FULL o usa como
// `maxItems` (S3 §4.2): o esquema e o corte do perímetro não têm como divergir.

/**
 * Interruptor da fundamentação. Lido por FUNÇÃO, e não em constante de módulo,
 * pelo mesmo motivo do interruptor do título da conversa: o caso que prova o
 * desligamento alterna o valor dentro do mesmo processo, e uma constante
 * congelaria o que a suíte leu na carga.
 */
const fundamentacaoLigada = () => readBoolEnv('AI_GROUNDING_ENABLED', true);

// ── funções puras ───────────────────────────────────────────────────────────

/** O dia UTC de um instante — a granularidade da chave de cache. */
function diaUtc(iso) {
  return typeof iso === 'string' ? iso.slice(0, 10) : null;
}

/**
 * Janela pedida → dias inteiros, ≥ 1. O executor só sabe "últimos N dias", e é
 * por isso que a nota do passo 2 existe: a janela EXECUTADA termina agora.
 */
function diasDaJanela(period) {
  const de = Date.parse((period && period.windowFrom) || '');
  const ate = Date.parse((period && period.windowTo) || '');
  if (!Number.isFinite(de) || !Number.isFinite(ate) || ate <= de) return null;
  return Math.max(1, Math.ceil((ate - de) / DIA_MS));
}

/**
 * Contexto com as pontas de janela ancoradas no DIA UTC.
 *
 * Só as chaves de janela são tocadas, e por nome: `from`/`to` viram o dia, e os
 * milissegundos saem. Tudo o mais — agregados, exemplos, notas, lista citável —
 * entra no hash como está, porque é ele que tem de mudar quando a evidência
 * muda. Varrer por nome, e não por heurística de formato, é o que impede a
 * função de achatar por acidente um carimbo de dado (`detectedAt`, `occurredAt`).
 */
function ancorarNoDia(valor) {
  if (Array.isArray(valor)) return valor.map(ancorarNoDia);
  if (!valor || typeof valor !== 'object') return valor;
  const out = {};
  for (const [k, v] of Object.entries(valor)) {
    if (k === 'fromMs' || k === 'toMs' || k === 'dayEndMs') continue;
    if ((k === 'from' || k === 'to') && typeof v === 'string') { out[k] = diaUtc(v); continue; }
    out[k] = ancorarNoDia(v);
  }
  return out;
}

/**
 * Ids de citação ∩ o que o módulo devolveu — ou ∩ o acervo, quando não devolveu.
 *
 * `grounded: false` é um TERCEIRO caso, e não o segundo: sem fundamentação não
 * houve bloco nenhum, então não existe citação legítima e o conjunto autorizado é
 * VAZIO. Sem essa distinção, o caminho degradado aceitava qualquer id que
 * existisse no manifesto — isto é, o modelo citando de memória, que é exatamente
 * o que o prompt proíbe —, e a promessa publicada na §12 do contrato ("acervo
 * indisponível ⇒ nenhuma citação") ficava falsa.
 *
 * O segundo caso continua sendo o da resposta SEM resultado de módulo com o
 * acervo pronto: ali a conferência cai para "existe no acervo" e o envelope
 * declara `citationsVerified: false` — mais fraca, e declarada.
 */
function filtrarCitacoes(ids, devolvidos, grounded = true) {
  if (!grounded) return [];
  const out = [];
  for (const c of Array.isArray(ids) ? ids : []) {
    if (typeof c !== 'string' || out.includes(c)) continue;
    const valido = devolvidos ? devolvidos.includes(c) : grounding.citationOf(c) !== null;
    if (valido) out.push(c);
  }
  return out;
}

function texto(v) {
  return typeof v === 'string' ? v : (v == null ? null : String(v));
}

/**
 * Trace → payload da action. A MESMA forma vinda do cache ou da geração, como no
 * regime cacheável da explicação de achado: o cliente não distingue as origens,
 * e é isso que torna o `cached: true` uma informação de custo, não de formato.
 *
 * As citações são remontadas do acervo pelos ids gravados — nunca lidas do
 * trace: o texto exibido é sempre o do acervo na versão que a chave do cache
 * amarra.
 */
function resultadoDe(trace, { cached }) {
  let saida;
  try { saida = JSON.parse(trace.output || '{}') || {}; } catch { saida = {}; }
  let marcas;
  try { marcas = JSON.parse(trace.anchors || '{}') || {}; } catch { marcas = {}; }
  const citationIds = Array.isArray(marcas.citationIds) ? marcas.citationIds : [];
  const filtrado = trace.outcome === 'FILTERED';
  const ilegivel = trace.outcome === 'UNREADABLE';
  // Os dois desfechos sem texto viajam com `code` e `message` próprios da
  // narrativa — a frase do filtro da explicação fala de um achado, e a narrativa
  // não tem achado. `message` é a frase do bundle no idioma da linha, nunca a chave.
  const codigo = filtrado ? 'ai_narrative_content_filtered' : ilegivel ? 'ai_narrative_unreadable' : null;
  return {
    summary: codigo ? null : (saida.summary ?? null),
    sections: JSON.stringify(Array.isArray(saida.sections) ? saida.sections : []),
    anchors: JSON.stringify(marcas),
    citations: JSON.stringify(citationIds.map((id) => grounding.citationOf(id)).filter(Boolean)),
    grounded: !!marcas.grounded,
    citationsVerified: !!marcas.citationsVerified,
    figuresVerified: marcas.figuresVerified ?? null,
    plan: trace.plan ?? null,
    cached,
    traceId: trace.ID,
    outcome: trace.outcome,
    code: codigo,
    message: codigo ? msg(codigo, {}, trace.locale) : null,
    truncated: !!trace.truncated,
    locale: trace.locale,
    model: trace.model,
    libraryVersion: marcas.libraryVersion ?? null,
    durationMs: cached ? 0 : (trace.durationMs ?? 0),
    promptTokens: cached ? 0 : (trace.promptTokens ?? 0),
    completionTokens: cached ? 0 : (trace.completionTokens ?? 0),
  };
}

/**
 * A frase que declara a falta do acervo, no idioma da narrativa — do bundle, pelo
 * mesmo helper dos fragmentos de erro (errors.js `msg`). Fica no PRODUTO porque
 * a regra de prompt que a pedia foi cumprida pelo modelo em 0 de 2 amostras no S1.
 * Sem bundle legível, `msg` devolve a chave crua — e aqui ela iria para o
 * `output` cacheado e serviria o dia inteiro; por isso o texto embutido em
 * inglês é a rede, nunca a chave.
 */
const AVISO_ACERVO_EMBUTIDO = 'The regulatory library was not available for this narrative; it carries no regulatory citation.';
function avisoDeAcervoIndisponivel(locale) {
  const texto = msg('ai_narrative_notice_library_unavailable', {}, locale);
  return texto === 'ai_narrative_notice_library_unavailable' ? AVISO_ACERVO_EMBUTIDO : texto;
}

// ── a narrativa ─────────────────────────────────────────────────────────────

/**
 * Narra um recorte. Um caminho, dois consumidores previstos: a action de `/ai` e
 * o executor de relatório da IA-F2b, que embute a profundidade completa.
 *
 * @param {object} opts
 *   - tenant   obrigatório (metering, HMAC da redação, tx)
 *   - scope    `{system?, source?, matrix?}` já normalizado por quem chama
 *   - period   `{windowFrom, windowTo}` ISO — a janela PEDIDA
 *   - depth    `SUMMARY` | `FULL` (validado por quem chama)
 *   - locale   língua da sessão; entra na chave do cache
 *   - userId   dono do trace
 *   - cds      handle do container do tenant (as fases de banco abrem tx próprias)
 *   - nowMs    instante lógico do pedido — a janela e o `asOf` derivam dele
 * @returns {Promise<object>} `NarrativeResult`
 */
async function composeNarrative({
  tenant, scope, period, depth, locale, userId, cds: cdsDoTenant, nowMs = Date.now(), logger = LOG,
}) {
  if (!tenant) throw new Error('composeNarrative: tenant é obrigatório');
  if (!cdsDoTenant || typeof cdsDoTenant.tx !== 'function') {
    throw new Error('composeNarrative: cds do container do tenant é obrigatório (as fases de banco abrem tx próprias)');
  }
  const { SELECT, INSERT } = cdsDoTenant.ql;
  const operation = PROFUNDIDADES[depth] || PROFUNDIDADES.SUMMARY;
  // Desligada, a capacidade não serve nem o cache — também para quem chama este
  // módulo sem passar pelo handler, como o executor de relatório previsto acima.
  // A porta de modelo só alcança o miss.
  assertCapacidadeLigada(policyOf(operation).capability);
  const dias = diasDaJanela(period);
  const asOf = new Date(nowMs).toISOString();
  const recorte = scope || {};

  // 1+2. escopo, spec e evidência numa tx CURTA que FECHA antes da geração.
  const preparo = await cdsDoTenant.tx({ tenant }, async (db) => {
    // `cdsDoTenant`, e não o `cds` do módulo: em produção são o mesmo objeto (o
    // handler passa o global — `composeNarrative` em `srv/ai-service.js`), porque a tx do tenant vive
    // no `db`, não no `cds`. Em bancada são DIFERENTES, e usar o do módulo fazia
    // o construtor de contexto escapar do dublê: toda consulta de agregado ia
    // para o `cds.ql` real, o db falso não a reconhecia e devolvia lista vazia.
    // Resultado: a bateria inteira media um contexto VAZIO e nada que dependesse
    // de agregado — a consulta de fundamentação inclusive — podia ser medido.
    const { missing } = await resolveScopeNames(db, cdsDoTenant, recorte);
    if (missing.length) return { ausente: missing[0] };
    // A janela ANTERIOR entra no spec (S2, §3.3): o prompt compara "o que mudou"
    // só a partir de `total.previous`/`delta`, e sem esta chave eles saíam nulos
    // em toda narrativa — toda tendência do S1 era inventada por construção.
    // `true`, e não `{}`: `pediuComparacao` (analysis-planner.js:439-443) descarta
    // objeto vazio, e a chave não chegaria a `applied`.
    const { applied } = await validateSpec(
      { ...DEFAULT_SPEC, period: { days: dias }, groupBy: [...AGRUPAMENTO], comparisonPeriod: true },
      { scope: recorte, maxDays: SPEC_MAX_DAYS },
    );
    // A janela EXECUTADA termina agora; a pedida podia terminar no passado. A
    // nota vai ao modelo pela mesma lista que o executor usa, e a regra do prompt
    // obriga a declarar a lacuna antes de qualquer número — em vez de narrar uma
    // janela diferente da que foi pedida com a mesma cara de certeza.
    // `requestedTo` ancorado no dia: com o ISO inteiro, dois pedidos da mesma
    // janela a um minuto de distância tinham hashes diferentes (`ancorarNoDia` só
    // achata `from`/`to`), e o cache nunca acertava para janela que termina no passado.
    const fimPedido = Date.parse((period && period.windowTo) || '');
    if (Number.isFinite(fimPedido) && nowMs - fimPedido > DIA_MS) {
      applied.notes.push({ code: 'narrative_window_anchored_now', requestedTo: diaUtc(period.windowTo), appliedDays: dias });
    }
    // A criticidade por regra entra no contexto — e no hash: é evidência (S3 §3.3).
    // Só a narrativa a pede; a conversa monta o mesmo contexto sem ela.
    const montado = await buildScopedContext(db, cdsDoTenant, { scope: recorte, spec: applied, nowMs, criticidadePorRegra: true });
    return { contexto: montado.context };
  });
  if (preparo.ausente) {
    throw asError(aiScopeNotFound(preparo.ausente, String(recorte[preparo.ausente])));
  }
  const contexto = preparo.contexto;

  // 3. acervo regulatório: a GARANTIA vem antes do hash porque o DESFECHO dela
  // entra na chave. Sem isso, uma narrativa gerada durante uma indisponibilidade
  // do acervo (a janela de habilitação do serviço dura HORAS — medido) ficaria
  // cacheada como não fundamentada e seria servida assim depois de o acervo
  // subir, com `grounded:false` e nenhuma citação, sem nada para invalidá-la.
  //
  // Preço aceito e explícito: um HIT de cache passa a pagar a garantia. Ela é
  // memoizada por processo depois do primeiro sucesso (grátis) e tem cooldown de
  // 60 s após falha, então o custo real é ≤ 5 s uma vez por processo no caminho
  // degradado. A alternativa era uma chave que não distingue os dois regimes.
  //
  // A CONSULTA continua depois da redação (passo 7): é ela, não a garantia, que
  // toca a evidência — e é dela que vem a invariante de privacidade.
  let acervoPronto = { ready: false, reason: 'disabled' };
  if (fundamentacaoLigada()) {
    try {
      acervoPronto = await grounding.ensureRegulatoryLibrary({
        destination: await aiDestination(), http: httpAiApi, logger, nowMs,
      });
    } catch (e) {
      // Nem a resolução da destination derruba a narrativa: sem acervo ela sai
      // sem base regulatória e diz isso.
      logger.warn?.(`[narrative] acervo indisponível (${(e && e.message) || e}) — segue sem base regulatória`);
      acervoPronto = { ready: false, reason: 'destination-unavailable' };
    }
  }
  const grounded = !!acervoPronto.ready;

  // 4. hash da evidência ancorada no dia (ver o cabeçalho).
  //
  // `libraryHash`, e não só `libraryVersion`: a `version` é literal do gerador
  // (`const VERSAO`) e não sobe sozinha, então editar um documento trocava o hash
  // do manifesto — e a coleção no vector store — sem trocar a chave. A narrativa
  // antiga voltava do cache com os excertos REMONTADOS do acervo novo, e como a
  // citação casa por ordinal de seção, uma seção acrescentada ou repartida fazia
  // o id gravado resolver para OUTRO dispositivo, com o mesmo `ref`.
  const acervo = grounding.manifesto();
  const libraryVersion = (acervo && acervo.version) || null;
  const hash = hashOf({
    scope: recorte,
    period: { from: diaUtc(period && period.windowFrom), to: diaUtc(period && period.windowTo) },
    depth: operation,
    locale,
    // O modelo entra ao lado do acervo (ai-capabilities §6.2.4): troca de modelo é
    // snapshot novo, e a narrativa de outro modelo nunca volta do cache.
    model: identidadeDoModelo(policyOf(operation)),
    libraryVersion,
    libraryHash: (acervo && acervo.hash) || null,
    grounded,
    context: ancorarNoDia(contexto),
  });

  // 5. cache — o trace É o cache. `finding` e `conversation` nulos: a narrativa
  // não pertence a nenhum dos dois, e no HANA o nulo PARTICIPA da chave única,
  // que é exatamente o desejado aqui.
  const chave = {
    finding_ID: null, promptId: PROMPT_ID, promptVersion: PROMPT_VERSION,
    contextHash: hash, cacheKey: hash, locale,
  };
  const emCache = await cdsDoTenant.tx({ tenant }, (db) => db.run(SELECT.one.from(ENT_TRACES).where(chave)));
  if (emCache) return resultadoDe(emCache, { cached: true });

  // 6. redação da evidência (DEPOIS do hash: o cache é da evidência, não do salt).
  const { context: evidencia, maskingProfile } = redigirEvidencia(contexto, { tenant });
  const citaveis = contexto[CITABLE_KEY];

  // 7. a consulta, derivada da evidência REDIGIDA — nunca do contexto cru. Montá-la
  // antes da redação mandaria ao provedor, na mesma chamada, o valor cru E o
  // pseudônimo do mesmo dado, entregando de graça a correlação que a
  // pseudonimização existe para impedir.
  //
  // A ordem é redação → consulta → forma dos baldes → render (S3 §3.3): a consulta
  // vem da evidência como o construtor a monta (os rótulos de hoje: CRITICAL,
  // HIGH…), e SÓ o que o modelo lê recebe os baldes de criticidade do mais ao
  // menos grave, com o rótulo no idioma do pedido — transformação pura, depois da
  // consulta e antes do render (a sonda de pré-aprovação rodou exatamente assim).
  const consulta = grounding.groundingQueryFor(evidencia, locale);
  const paraOModelo = ordenarBaldesDeCriticidade(evidencia, locale);

  // 8. geração FORA de transação.
  const tpl = promptRegistry.load(PROMPT_ID, PROMPT_VERSION);
  const system = promptRegistry.render(tpl.system, { locale, maxSections: MAX_SECOES });
  // O marcador da fundamentação só pode viajar quando o MÓDULO viaja junto: sem
  // ele no payload, a Orchestration recusa o template inteiro com 400 e a
  // narrativa cai em 502 em vez de sair sem base regulatória (medido no vivo,
  // ver `semFundamentacao`). A degradação é o contrato — é este `if` que a honra.
  // `locale` vai TAMBÉM no bloco do usuário: medido em 2026-09-28, a instrução de
  // língua só no `# system` perdia para a inércia do inglês em 4–5 de 5 amostras.
  const renderizado = promptRegistry.render(tpl.user, { context: JSON.stringify(paraOModelo, null, 1), depth, locale });
  const input = grounded ? renderizado : grounding.semFundamentacao(renderizado);
  const t0 = Date.now();
  const doPrompt = { operation, promptId: PROMPT_ID, promptVersion: PROMPT_VERSION };
  let r;
  let erro = null;
  let outcome = 'OK';
  try {
    r = await orchestrate({
      tenant, operation, input, system, cds: cdsDoTenant, logger,
      ...(grounded
        ? { grounding: { moduleConfig: grounding.groundingModuleConfig(acervoPronto.collectionId), query: consulta } }
        : {}),
    });
  } catch (e) {
    // FALHA deixa linha (ai-capabilities §2.7.1), fora do cache — `cacheKey` é o
    // ID da própria linha, e o pedido seguinte gera de novo. Transação curta
    // própria, depois da chamada; se a gravação falhar, loga e o erro sobe igual.
    if (desfechoDaChamada(e) === 'FAILED') {
      const item = geracao({ ...doPrompt, erro: e, outcome: 'FAILED', durationMs: Date.now() - t0 });
      const ID = cds.utils.uuid();
      try {
        await cdsDoTenant.tx({ tenant }, (db) => db.run(INSERT.into(ENT_TRACES).entries({
          ID, finding_ID: null, conversation_ID: null, ...doPrompt, model: item.model,
          contextHash: hash, cacheKey: ID, maskingProfile, locale, outcome: 'FAILED',
          output: null,
          anchors: JSON.stringify({
            anchorIds: [], citationIds: [], dropped: { anchors: 0, citations: 0, sections: 0 },
            grounded, citationsVerified: false, libraryVersion, retrievedChunks: null,
          }),
          plan: JSON.stringify({ ...(executedPlan(contexto) || {}), asOf, contextHash: hash }),
          promptTokens: item.promptTokens, completionTokens: item.completionTokens,
          durationMs: item.durationMs, truncated: false, createdBy: userId,
          createdAt: new Date().toISOString(), generations: JSON.stringify([item]),
        })));
      } catch (ge) {
        logger.warn?.(`[narrative] linha de falha não gravada: ${ge && ge.message}`);
      }
    }
    if (!foiFiltrado(e)) throw e;   // teto e transporte sobem intactos
    outcome = 'FILTERED';
    erro = e;
  }
  const durationMs = Date.now() - t0;

  // 9. envelope e CONFERÊNCIA. Envelope que não se deixa ler, ou resposta cortada
  // no teto, é desfecho UNREADABLE (P7): o texto bruto do modelo nunca vira resumo
  // — no S1, sete de 79 narrativas chegaram ao usuário como `{"summary": "…`
  // cortado, com `outcome: OK`, e ficaram no cache. A linha fica FORA do cache
  // (`cacheKey` = ID), como a FAILED: o pedido seguinte gera de novo.
  const devolvidos = outcome === 'OK' ? grounding.citationIdsIn(grounding.groundingOutputOf(r.moduleResults)) : null;
  const citationsVerified = devolvidos !== null;
  const dropped = { anchors: 0, citations: 0, sections: 0 };
  let summary = null;
  const sections = [];
  const anchorIds = [];
  const citationIds = [];

  let figures = { verified: null, unknown: [] };
  if (outcome === 'OK') {
    const env = extrairJson(r.content);
    if (!env || r.truncated) {
      outcome = 'UNREADABLE';
    } else {
      summary = texto(env.summary);
      // No SUMMARY o contrato promete `sections` vazio (§12.1) e o teto é curto:
      // as seções que vierem são DESCARTADAS e contadas, nunca servidas.
      const brutas = Array.isArray(env.sections) ? env.sections : [];
      const permitidas = operation === PROFUNDIDADES.SUMMARY ? 0 : MAX_SECOES;
      if (brutas.length > permitidas) dropped.sections = brutas.length - permitidas;
      const junta = (de, para) => { for (const x of de) if (!para.includes(x)) para.push(x); };
      // O envelope pode trazer as listas na raiz (é o que a profundidade de
      // resumo produz, sem seções) e dentro de cada seção. As duas passam pela
      // MESMA conferência: o que vale é a lista do turno, não a posição no JSON.
      const aRaiz = filtrarAncoras(env.anchorIds, citaveis);
      dropped.anchors += quantos(env.anchorIds) - aRaiz.length;
      junta(aRaiz, anchorIds);
      const cRaiz = filtrarCitacoes(env.citationIds, devolvidos, grounded);
      dropped.citations += quantos(env.citationIds) - cRaiz.length;
      junta(cRaiz, citationIds);
      for (const s of brutas.slice(0, permitidas)) {
        const a = filtrarAncoras(s && s.anchorIds, citaveis);
        dropped.anchors += quantos(s && s.anchorIds) - a.length;
        const c = filtrarCitacoes(s && s.citationIds, devolvidos, grounded);
        dropped.citations += quantos(s && s.citationIds) - c.length;
        sections.push({ title: texto(s && s.title), text: texto(s && s.text), anchorIds: a, citationIds: c });
        junta(a, anchorIds);
        junta(c, citationIds);
      }
      // A falta do acervo é declarada pelo PRODUTO (G-08 caiu nas duas rodadas do
      // S1 confiando no modelo). `grounded` já entra no hash: o aviso é coerente
      // com o cache.
      if (!grounded) summary = `${avisoDeAcervoIndisponivel(locale)} ${summary || ''}`.trim();
      // Os números do texto: pertencimento aos agregados E ligação número–regra–nível
      // (S3 §3.4), bloco a bloco — o título da seção resolve a anáfora das orações
      // dela. Sinalizados, nunca reescritos; cada número conta uma vez. Sobre o contexto
      // ENVIADO (`paraOModelo`), não o cru: o modelo escreve o nome de regra que leu, e o
      // nome com dado pessoal chega a ele pseudonimizado — conferido contra o cru, "5
      // críticas sob a regra <pseudônimo>" escapava da ligação (revisão do S3, F34).
      figures = conferirFiguras([{ titulo: null, texto: summary }, ...sections.map((s) => ({ titulo: s.title, texto: s.text }))], paraOModelo);
      dropped.figures = figures.total;
    }
  }

  // `retrievedChunks` — quantos identificadores vieram no bloco recuperado.
  //
  // Sem ele, três situações de aparência IDÊNTICA ficam indistinguíveis no
  // trace, e foi exatamente o que custou o diagnóstico de 2026-09-28 (narrativa
  // com `grounded: true` e zero citação): (a) o bloco veio VAZIO, (b) o bloco
  // veio cheio e o modelo não citou, (c) o modelo citou e o perímetro
  // descartou. `dropped.citations` em zero só separa a (c) — e se confunde com
  // "não havia o que citar". O número resolve as três de uma vez, e é o dado
  // que a auditoria procura quando a citação falta. `null` quando não houve
  // conferência (resposta sem resultado de módulo), que é diferente de zero.
  const retrievedChunks = devolvidos === null ? null : devolvidos.length;
  const marcas = {
    anchorIds, citationIds, dropped, grounded, citationsVerified, libraryVersion, retrievedChunks,
    figuresVerified: figures.verified,        // null fora de OK
  };
  // UNREADABLE fica FORA do cache pelo mesmo mecanismo da FAILED (passo 8): o ID
  // nasce aqui e vira o `cacheKey`, então a chave única nunca casa com um pedido
  // novo e o próximo pedido gera de novo. A chamada foi PAGA e respondida: o
  // consumo, o modelo e a geração são os de `r`, não os zeros da FILTERED — por
  // isso os ternários perguntam "há resposta?" (`r`), não "é OK?".
  const idForaDoCache = outcome === 'UNREADABLE' ? cds.utils.uuid() : null;
  const trace = {
    ...(idForaDoCache ? { ID: idForaDoCache } : {}),
    finding_ID: null, conversation_ID: null, operation,
    promptId: PROMPT_ID, promptVersion: PROMPT_VERSION,
    model: r ? r.model : identidadeDoModelo(policyOf(operation)),
    contextHash: hash, cacheKey: idForaDoCache || hash, maskingProfile, locale, outcome,
    output: outcome === 'OK' ? JSON.stringify({ summary, sections }) : null,
    anchors: JSON.stringify(marcas),
    plan: JSON.stringify({ ...(executedPlan(contexto) || {}), asOf, contextHash: hash }),
    promptTokens: r ? r.usage.promptTokens : 0,
    completionTokens: r ? r.usage.completionTokens : 0,
    durationMs,
    truncated: r ? !!r.truncated : false,
    createdBy: userId,
    createdAt: asOf,
    generations: JSON.stringify([geracao({ ...doPrompt, r, erro, outcome, durationMs })]),
  };

  // 10. trace em tx CURTA. Dois pedidos simultâneos do mesmo recorte colidem na
  // chave única e o perdedor RELÊ o vencedor — duas respostas idênticas, um
  // trace, um custo.
  let gravado;
  try {
    gravado = await cdsDoTenant.tx({ tenant }, async (db) => {
      const res = await db.run(INSERT.into(ENT_TRACES).entries(trace));
      // O ID pré-gerado da UNREADABLE tem precedência: o `InsertResult` do CAP não o
      // devolve materializado, e o SELECT pela `chave` (cacheKey = hash) não acharia
      // a linha gravada com cacheKey = ID.
      const comId = { ...trace, ID: trace.ID || (res && res.ID) || (Array.isArray(res) && res[0] && res[0].ID) || undefined };
      if (comId.ID) return comId;
      return await db.run(SELECT.one.from(ENT_TRACES).where(chave)) || comId;
    });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const vencedor = await cdsDoTenant.tx({ tenant }, (db) => db.run(SELECT.one.from(ENT_TRACES).where(chave)));
    if (vencedor) return resultadoDe(vencedor, { cached: true });
    throw e;
  }
  return resultadoDe(gravado, { cached: false });
}

/** Quantos ids o modelo propôs — para contar o descarte sem repetir o `Array.isArray`. */
function quantos(lista) {
  return Array.isArray(lista) ? lista.length : 0;
}

module.exports = {
  composeNarrative,
  // Puras, exportadas porque a bancada as mede DIRETAMENTE: grep de source prova
  // que o código existe, nunca que ele faz a coisa certa.
  diasDaJanela, ancorarNoDia, filtrarCitacoes, PROFUNDIDADES,
  // `resultadoDe` decide `code`/`message` dos desfechos sem texto — e a paridade
  // dessas chaves com a §6 do contrato de erro é medida por TC-GC-3 sobre ELE,
  // não sobre o texto do fonte (molde: `_testables` de srv/ai-service.js).
  _testables: Object.freeze({ resultadoDe }),
};
