'use strict';

/**
 * orchestration.js — o cliente ÚNICO de LLM do produto (ADR-0011 r.1: todo
 * consumo passa pelo Orchestration do AI Core; nunca endpoint direto de
 * modelo). Molde estrutural: os `reader.js` dos adaptadores de eventos, em
 * `srv/connectors/adapters/` — guardas de entrada que falham alto, `_setHttp`
 * para a suíte, timeout explícito SEMPRE.
 *
 * CONTRATO MEDIDO (probe de 2026-09-02, re-medido na ETAPA 0 do PROMPT):
 *   - deployment de `orchestration` já nasce RUNNING no RG `default` do plano
 *     extended; lookup dinâmico em `GET /v2/lm/deployments?scenarioId=…`
 *     (id NUNCA fixo — o deployment é gerido pela SAP e pode ser recriado);
 *   - `POST {deploymentUrl}/completion` → 200 com
 *     `orchestration_result.choices[0].message.content` e
 *     `orchestration_result.usage.{prompt_tokens,completion_tokens,total_tokens}`;
 *   - o `deploymentUrl` devolvido é ABSOLUTO e do MESMO host da destination:
 *     só o pathname é reaproveitado, e o SDK reinjeta `destination.url` + auth
 *     (mesma técnica do `nextPathOf` do leitor de eventos do Cloud Foundry —
 *     usar o href inteiro
 *     quebraria a autenticação).
 *
 * Decisões do PLAN §3.3 que este arquivo materializa:
 *   - chamadas rodam no deployment do RG `default` do provider POR DECISÃO
 *     explícita (completion é stateless; o RG por tenant existe para artefatos
 *     futuros e BYO) — NÃO há ramo "tenta RG do tenant, cai no default";
 *   - política de modelo SÓ via `model-policy.js` (operação desconhecida
 *     falha alto, sem HTTP);
 *   - gate de teto ANTES de qualquer chamada; metering no FECHO, nunca no
 *     caminho da resposta (falha de contador loga e não derruba);
 *   - as DUAS fases que tocam banco (gate e metering) abrem transação CURTA
 *     PRÓPRIA (`emTxCurta`) — este módulo NÃO recebe mais um `db` emprestado
 *     pelo chamador (PLAN_CTX_IA_CONVERSA §4.2). Invariante: nenhuma transação
 *     aberta atravessa a chamada HTTP ao modelo;
 *   - `@sap-cloud-sdk/http-client` delega ao axios: status >= 400 REJEITA com
 *     `err.response.{status,data}` e `timeout: 0` default significa SEM
 *     timeout — por isso todo request daqui passa `timeout` explícito.
 */

const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const { resolveChannelDestination, readPositiveIntEnv } = require('../destinations');
const { asError, aiCallFailed, aiBudgetExhausted, semSerializar } = require('../errors');
const { policyOf, identidadeDoModelo } = require('./model-policy');
const metering = require('./metering');
const { ensureResourceGroup } = require('./resource-groups');
const { assertCapacidadeLigada } = require('./desligamento');

const cds = require('@sap/cds');
const LOG = cds.log('orchestration');

/** Nome da destination do provider que guarda credencial+endpoint do AI Core. */
const AI_DESTINATION = 'mav-ctx-aicore';
/** RG das CHAMADAS na IA-F0 (PLAN §3.3-2) — por decisão, não por fallback. */
const CALL_RESOURCE_GROUP = 'default';
/** Chamadas de LLM são mais lentas que conectores: teto próprio, env própria. */
const AI_HTTP_TIMEOUT_MS = readPositiveIntEnv('AI_HTTP_TIMEOUT_MS', 60000);

// ── transporte indireto (mesmo motivo e forma do leitor do CF_EVENTS) ──────
let httpOverride = null;
/** Hook de teste: substitui o transporte HTTP. null = volta ao SDK. */
function _setHttp(fn) { httpOverride = typeof fn === 'function' ? fn : null; }
function http(destination, config) {
  // `fetchCsrfToken: false` MEDIDO (http-client.js:364 default true): o AI API
  // é bearer puro — sem a opção, todo POST paga um roundtrip extra de CSRF e
  // loga 2 WARNs por chamada (observado no E2E de 2026-09-02).
  return httpOverride ? httpOverride(destination, config)
    : executeHttpRequest(destination, config, { fetchCsrfToken: false });
}

// ── cache do deployment (molde do cache de destination, 60 s) ───────────────
const DEPLOYMENT_TTL_MS = 60000;
let deploymentCache = null; // { path, expiresAt }
/** Hook de teste/ops: derruba o cache do deployment. */
function _clearDeploymentCache() { deploymentCache = null; }

function truncate(v, n = 300) {
  try { return JSON.stringify(v).slice(0, n); } catch { return String(v).slice(0, n); }
}

/** A destination do AI Core, resolvida pelo ponto único (ADR-0023). */
function aiDestination() {
  return resolveChannelDestination(AI_DESTINATION);
}

/**
 * Marcadores do bloqueio por content filter — MEDIDOS contra o Orchestration
 * em 2026-09-03: violação responde **HTTP 400** com
 *   "location": "Filtering Module - Input Filter"
 *   "message": "400 - Filtering Module - Input Filter: Filtering module blocked
 *               content: content violated a configured category."
 * Este módulo embrulha isso em `ai_call_failed`, com o corpo truncado em 300
 * caracteres no campo `detail` do erro — fora da mensagem pública desde a
 * DT-CTX-ERRO-5XX-HIGIENIZADO-01 — e os dois marcadores aparecem MUITO antes disso.
 */
const CONTENT_FILTER_MARKERS = Object.freeze(['Filtering Module', 'blocked content']);

/**
 * O erro desta chamada é bloqueio de conteúdo?
 *
 * Mora AQUI, e não em cada superfície, porque é o classificador do erro que ESTE
 * módulo produz: quem sabe como o provedor reporta a recusa é quem fala com ele.
 * Nasceu no handler da explicação de achado e ganhou o segundo consumidor com a
 * narrativa (IA-F2a) — e duas cópias dos marcadores divergiriam no dia em que a
 * plataforma mudasse a mensagem, deixando UMA superfície tratando recusa como
 * falha de sistema. Filtro é desfecho previsto (ADR-0011 r.5), nunca falha.
 */
function foiFiltrado(err) {
  // O corpo do provedor saiu da mensagem pública (ERRO-5XX) e vive em
  // `err.detail`; a mensagem continua sendo lida para o erro montado à mão com o
  // marcador (dublês dos testes de hoje) seguir classificado.
  const m = [err && err.detail, err && err.message].filter(Boolean).join(' ');
  return CONTENT_FILTER_MARKERS.some((marker) => m.includes(marker));
}

/**
 * Desfecho de uma chamada que LANÇOU (ai-capabilities §2.7.1): `FILTERED` quando o
 * filtro de conteúdo recusou, `FAILED` quando a chamada foi tentada e não devolveu
 * resposta utilizável, e `null` quando o erro é PORTÃO — teto do tenant ou
 * capacidade desligada —, que não chama o modelo e não deixa registro.
 *
 * Mora aqui pelo mesmo motivo de `foiFiltrado`: quem conhece os erros que a porta
 * produz é a porta. Os handlers não citam o código do teto (TC-IAC-9).
 */
function desfechoDaChamada(err) {
  const code = err && err.code;
  if (code === 'ai_budget_exhausted' || code === 'ai_capability_disabled') return null;
  return foiFiltrado(err) ? 'FILTERED' : 'FAILED';
}

/**
 * Um item de `AiTraces.generations` (ai-capabilities §2.7.1). `r` é o retorno de
 * `orchestrate`; `erro`, o que ele lançou — com `usage` e `requestId` quando a
 * resposta de erro os trouxe. Contador ausente é ZERO só quando a chamada falhou
 * sem consumo informado: a linha diz a falha, e o metering já mediu o que veio.
 */
function geracao({ operation, promptId, promptVersion, r = null, erro = null, outcome, durationMs }) {
  const usage = r ? r.usage : (erro && erro.usage) || null;
  return {
    operation, promptId, promptVersion,
    model: r ? r.model : identidadeDoModelo(policyOf(operation)),
    outcome,
    promptTokens: usage ? usage.promptTokens : 0,
    completionTokens: usage ? usage.completionTokens : 0,
    totalTokens: usage ? usage.totalTokens : 0,
    durationMs,
    finishReason: r ? r.finishReason : null,
    requestId: r ? r.requestId : (erro && erro.requestId) || null,
  };
}

/**
 * Template de mensagens do Orchestration. `system` é opcional: operações de
 * smoke mandam só a fala do usuário; operações de produto (IA-F1+) trazem o
 * papel do assistente do Prompt Registry, e ele vem SEMPRE como mensagem
 * `system` — nunca concatenado no texto do usuário, que é onde entra conteúdo
 * de terceiro (evento de log): instrução e dado não se misturam.
 *
 * `history` (IA-F1c, PLAN §4.2) são os turnos ANTERIORES da conversa, já
 * pseudonimizados por quem chama (Diretiva 8: o dado cru não atravessa esta
 * camada). Entram ENTRE o `system` e a pergunta atual, que é a ordem que o
 * modelo lê como diálogo — histórico depois da pergunta viraria contexto de
 * rodapé, e histórico no lugar do `system` misturaria instrução com dado.
 *
 * A janela é decidida por quem chama; aqui só se garante a FORMA. As duas
 * guardas abaixo impedem, cada uma, um defeito concreto:
 *   • papel fora de {user, assistant} — uma linha `role: 'system'` vinda do
 *     histórico seria INSTRUÇÃO nova no meio do diálogo, que é o vetor de
 *     injeção que a separação de papéis existe para fechar (PLAN §6-R1);
 *   • `content` que não é string não-vazia — a mensagem `assistant` de um turno
 *     FILTERED tem `content` NULO por desenho (a recusa é história, ADR-0038), e
 *     sem esta guarda ela viajaria como a string "null" e o modelo a leria como
 *     uma resposta que ele mesmo teria dado.
 */
function mensagens(input, system, history = []) {
  const out = [];
  if (system) out.push({ role: 'system', content: String(system) });
  for (const m of Array.isArray(history) ? history : []) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) continue;
    if (typeof m.content !== 'string' || !m.content) continue;
    out.push({ role: m.role, content: m.content });
  }
  out.push({ role: 'user', content: String(input ?? '') });
  return out;
}

/**
 * Usage que veio JUNTO com um erro (o filtro de saída reprova DEPOIS de o
 * modelo gerar, e o Orchestration devolve o consumo no corpo). Sem os 3
 * contadores finitos, devolve null — medir pela metade é pior que não medir.
 */
function usageDeErro(err) {
  const d = err && err.response && err.response.data;
  const u = d && (d.usage
    || (d.module_results && d.module_results.llm && d.module_results.llm.usage)
    || (d.orchestration_result && d.orchestration_result.usage));
  if (!u) return null;
  const usage = {
    promptTokens: Number(u.prompt_tokens),
    completionTokens: Number(u.completion_tokens),
    totalTokens: Number(u.total_tokens),
  };
  return [usage.promptTokens, usage.completionTokens, usage.totalTokens].every(Number.isFinite)
    && usage.totalTokens > 0 ? usage : null;
}

/** Corpo/status de um erro axios → detalhe legível para `ai_call_failed`. */
function detailOf(err) {
  if (err && err.response) return `HTTP ${err.response.status}: ${truncate(err.response.data)}`;
  return String((err && err.message) || err).slice(0, 300);
}

/**
 * A falha de uma chamada — função de MÓDULO: monta o `ai_call_failed`, carrega o
 * que a resposta trouxe (consumo já medido, identificador da requisição), loga com
 * o detalhe — que saiu da mensagem pública e vive em `detail` — e devolve o erro
 * para o `throw`. UM lugar para os SETE pontos de falha deste módulo: o lookup de
 * deployment é o que falha no elo 6 da cadeia do S2, e antes não deixava linha.
 * `logger` padrão é o `LOG` do módulo; `console` como default é reprovado por
 * scripts/check-console-logger.js.
 */
function falhaDaChamada(operation, detalhe, { modelo = null, ms = null, usage = null, requestId = null, logger = LOG } = {}) {
  const falha = asError(aiCallFailed(operation, detalhe));
  falha.usage = usage;
  falha.requestId = requestId;
  // Consumo e identificador da requisição são da linha de falha e do log, não do
  // cliente: com a marca de mensagem pública, o adaptador do CAP serializaria em
  // produção toda propriedade enumerável do erro (ver `semSerializar`).
  semSerializar(falha, 'usage', 'requestId');
  logger.warn?.(`[ai] operation=${operation} model=${modelo} request=${requestId} ms=${ms} ERRO ${falha.message} detalhe=${falha.detail}`);
  return falha;
}

/**
 * Path (relativo à destination) do deployment de orchestration RUNNING no RG
 * das chamadas. Nenhum RUNNING → falha alta (não existe modo degradado sem
 * deployment). Cacheado por 60 s.
 */
async function resolveDeploymentPath(destination, { operation, timeoutMs, logger = LOG }) {
  const nowMs = Date.now();
  if (deploymentCache && deploymentCache.expiresAt > nowMs) return deploymentCache.path;

  let resp;
  try {
    resp = await http(destination, {
      method: 'GET',
      url: '/v2/lm/deployments?scenarioId=orchestration',
      headers: { 'AI-Resource-Group': CALL_RESOURCE_GROUP },
      timeout: timeoutMs,
    });
  } catch (err) {
    throw falhaDaChamada(operation, `lookup de deployment falhou — ${detailOf(err)}`, { logger });
  }
  const running = (((resp || {}).data || {}).resources || [])
    .find((d) => d && d.status === 'RUNNING' && d.deploymentUrl);
  if (!running) {
    throw falhaDaChamada(operation, 'nenhum deployment de orchestration RUNNING no RG default', { logger });
  }
  let path;
  try {
    path = new URL(running.deploymentUrl).pathname;
  } catch {
    throw falhaDaChamada(operation, `deploymentUrl imparseável: ${String(running.deploymentUrl).slice(0, 120)}`, { logger });
  }
  deploymentCache = { path, expiresAt: nowMs + DEPLOYMENT_TTL_MS };
  return path;
}

/**
 * Executa `fn` numa transação CURTA e PRÓPRIA do tenant.
 *
 * É o coração do PLAN §3.1/§4.2: NENHUMA transação aberta atravessa a chamada
 * HTTP ao modelo. Emprestar a `cds.tx(req)` a deixaria presa os 2–8 s da
 * geração — com N usuários conversando ao mesmo tempo, o `pool.max` do tenant
 * esgota e o produto INTEIRO para por causa da IA. Aqui cada fase abre a sua,
 * faz uma consulta curta e fecha; entre elas o pool fica livre.
 *
 * Desanexada de propósito (`cds.tx({tenant})`, nunca `cds.tx(req)`): o padrão
 * sequencial-desanexado foi MEDIDO sob `cds.test`/SQLite em 2026-09-03 e NÃO
 * trava (1 ciclo + 2 concorrentes verdes) — o deadlock que a IA-F1 mediu era
 * exclusivo de transação ANINHADA, que é o que este helper nunca faz.
 */
function emTxCurta(cds, tenant, fn) {
  return cds.tx({ tenant }, (tx) => fn(tx));
}

/**
 * Chamada ponta a ponta via Orchestration.
 *
 * @param {object} opts
 *   - tenant     tenant do turno (metering + RG; obrigatório)
 *   - operation  chave do registry de política (obrigatória; desconhecida falha alto)
 *   - input      texto do usuário/consumidor — vira a mensagem `user`
 *   - system     (opcional) papel do assistente, do Prompt Registry — vira a
 *                mensagem `system`, separada do dado de terceiro que vai no input
 *   - history    (opcional) turnos anteriores JÁ pseudonimizados — ver `mensagens`
 *   - cds        handle do CONTAINER DO TENANT. Note que NÃO existe mais um
 *                parâmetro `db`: gate de teto e metering abrem as PRÓPRIAS
 *                transações curtas (PLAN §4.2), justamente para que nenhuma
 *                fique aberta durante o POST de completion
 *   - timeoutMs  teto POR REQUISIÇÃO (default AI_HTTP_TIMEOUT_MS)
 *   - logger
 *   - grounding  (opcional) fundamentação documental: `{ moduleConfig, query }`.
 *                AUSENTE, o corpo enviado é byte a byte o de antes desta
 *                entrega — é o que mantém a explicação de achado e o turno de
 *                conversa sem uma linha de mudança (caso TC-IAN-8, payload
 *                comparado com fixture congelada). Quem decide se há
 *                fundamentação é quem chama: a garantia da coleção é paga pela
 *                narrativa, e a conversa não a paga.
 * @returns {Promise<{content: string, usage: {promptTokens, completionTokens, totalTokens},
 *   model: string, finishReason: string|null, truncated: boolean, moduleResults: object|null,
 *   requestId: string|null}>} — `model` é a identidade `modelo@versão` do registry;
 *   `requestId`, o `request_id` que o provedor devolve (nulo quando não vem).
 */
async function orchestrate({ tenant, operation, input, system, history, cds, timeoutMs = AI_HTTP_TIMEOUT_MS, logger = LOG, grounding }) {
  if (!tenant) throw new Error('orchestrate: tenant é obrigatório');
  // `cds.tx` explicitamente na guarda: sem ele o gate de teto e o metering não
  // teriam onde rodar, e a chamada seguiria SEM teto — falha alta é o único
  // desfecho aceitável (um handle incompleto viraria consumo não medido).
  if (!cds || typeof cds.tx !== 'function') {
    throw new Error('orchestrate: cds do container do tenant é obrigatório (gate + metering em txs próprias)');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    // `timeout: 0` em axios significa SEM TIMEOUT — o socket pendurado que o
    // cabeçalho deste módulo existe para evitar.
    throw new Error(`orchestrate: timeoutMs inválido (${timeoutMs})`);
  }

  // 1. política — NUNCA HTTP para operação fora do registry
  const policy = policyOf(operation);
  if (!policy) throw falhaDaChamada(operation, 'operação fora do registry de política (model-policy.js)', { logger });
  // 1b. desligamento da capacidade — ANTES do teto e de qualquer HTTP: o ato de
  // emergência vale para todo call site, inclusive os que ainda vão nascer.
  assertCapacidadeLigada(policy.capability);

  // 2. gate de teto — ANTES de qualquer chamada (M-IAF-2 vigia a ordem), em tx
  // curta PRÓPRIA que FECHA aqui: a leitura do teto não pode segurar conexão
  // durante os 2–8 s do POST logo abaixo.
  const budget = await emTxCurta(cds, tenant, (tx) => metering.checkBudget(tx, cds, { tenant, logger }));
  if (budget.exhausted) {
    throw asError(aiBudgetExhausted(policy.group, budget.cap, budget.used));
  }

  // 3. destination — ponto único (ADR-0023)
  const destination = await resolveChannelDestination(AI_DESTINATION);

  // 3b. RG do tenant: best-effort, 1× por processo (a garantia de existência
  // para artefatos futuros/BYO — a chamada abaixo NÃO depende dele).
  await ensureResourceGroup({ destination, tenant, http, timeoutMs, logger });

  // 4. deployment RUNNING no RG default (cacheado)
  const deploymentPath = await resolveDeploymentPath(destination, { operation, timeoutMs, logger });

  // 5. completion — shape MEDIDO (cabeçalho). A partir daqui NENHUMA transação
  // está aberta (§3.1): as duas fases que tocam banco (gate acima, metering
  // abaixo) abriram e fecharam as suas.
  //
  // Cada chamada deixa UMA linha de log com o identificador da requisição no
  // provedor e a latência do POST — é o que liga um relato de usuário a uma
  // chamada (ai-capabilities §2.7, item 3); a que falha também.
  const modelo = identidadeDoModelo(policy);
  const tPost = Date.now();
  let resp;
  try {
    resp = await http(destination, {
      method: 'POST',
      url: `${deploymentPath}/completion`,
      headers: { 'AI-Resource-Group': CALL_RESOURCE_GROUP },
      timeout: timeoutMs,
      data: {
        orchestration_config: {
          module_configurations: {
            llm_module_config: { model_name: policy.model_name, model_version: policy.model_version, model_params: policy.model_params },
            templating_module_config: { template: mensagens(input, system, history) },
            // Content filtering é MÓDULO OPT-IN do Orchestration (medido
            // 2026-09-03) e a política de quais categorias filtrar é POR
            // OPERAÇÃO — vem do registry, nunca daqui (ADR-0011 r.1).
            ...(policy.filtering ? { filtering_module_config: policy.filtering } : {}),
            // A fundamentação documental entra AO LADO dos outros módulos, e só
            // quando quem chama a pediu. O shape foi medido em 2026-09-26 e é
            // validado pelo próprio serviço (falta de campo obrigatório volta
            // como 400 citando o caminho da propriedade).
            ...(grounding ? { grounding_module_config: grounding.moduleConfig } : {}),
          },
        },
        // A consulta viaja FORA da `orchestration_config`, no nível do corpo: é
        // o módulo que a lê pelo nome declarado na configuração dele.
        ...(grounding ? { input_params: { groundingQuery: grounding.query } } : {}),
      },
    });
  } catch (err) {
    // Chamada REPROVADA ainda pode ter CUSTADO: o filtro de SAÍDA roda depois
    // da geração, e o corpo do erro traz o usage do que já foi consumido. Sem
    // medir isto, tokens pagos ficam fora do teto e fora do extrato — o gate
    // do tenant vira cego para exatamente o caminho que mais se repete quando
    // algo está errado (achado da revisão adversarial da IA-F1).
    const gasto = usageDeErro(err);
    if (gasto) {
      try {
        // Tx curta PRÓPRIA também aqui: o caminho de erro é o que mais se
        // repete quando algo está errado, e medi-lo dentro da transação do
        // chamador é o que prendia o pool no pior momento possível.
        await emTxCurta(cds, tenant, (tx) => metering.record(tx, cds, {
          tenant, operation, group: policy.group, model: identidadeDoModelo(policy), usage: gasto, logger,
        }));
        logger.warn?.(`[ai] operation=${operation} FALHOU consumindo ${gasto.totalTokens} token(s) — medido mesmo assim`);
      } catch (e) {
        logger.warn?.(`[ai] metering da chamada falha não registrado (${e.message})`);
      }
    }
    // O erro leva o que a resposta trouxe: o consumo já medido e o identificador
    // da requisição — é o que a linha de falha da superfície grava (PLAN
    // CTX_IA_ADOCAO_GOLDEN_PATH §3.6, regra 4).
    throw falhaDaChamada(operation, detailOf(err), {
      modelo, ms: Date.now() - tPost, usage: gasto,
      requestId: (err && err.response && err.response.data && err.response.data.request_id) || null, logger,
    });
  }
  const ms = Date.now() - tPost;

  // 6. extração — shape ausente é falha alta, nunca undefined silencioso
  const result = resp && resp.data && resp.data.orchestration_result;
  const content = result && result.choices && result.choices[0]
    && result.choices[0].message && result.choices[0].message.content;
  const rawUsage = result && result.usage;
  const requestIdDaResposta = (resp && resp.data && resp.data.request_id) || null;
  if (typeof content !== 'string' || !rawUsage) {
    throw falhaDaChamada(operation, `resposta sem o shape esperado: ${truncate(resp && resp.data)}`,
      { modelo, ms, requestId: requestIdDaResposta, logger });
  }
  const usage = {
    promptTokens: Number(rawUsage.prompt_tokens),
    completionTokens: Number(rawUsage.completion_tokens),
    totalTokens: Number(rawUsage.total_tokens),
  };
  if (![usage.promptTokens, usage.completionTokens, usage.totalTokens].every(Number.isFinite)) {
    // Achado da revisão adversarial (2026-09-02): `|| 0` aqui deixava um usage
    // PARCIAL do provider virar totalTokens=0 em silêncio — gate nunca sobe,
    // espelho nunca é somado, e a chamada paga é faturada como zero. Shape
    // ausente é falha alta VALE PARA CADA CAMPO, não só para o objeto.
    throw falhaDaChamada(operation, `usage sem os 3 contadores: ${truncate(rawUsage)}`,
      { modelo, ms, requestId: requestIdDaResposta, logger });
  }

  // 7. metering no FECHO — falha loga e NÃO derruba a resposta (M-IAF-4 vigia),
  // em tx curta própria: a chamada HTTP já terminou, o pool voltou a ficar
  // livre, e é só agora que o banco é tocado de novo.
  try {
    await emTxCurta(cds, tenant, (tx) => metering.record(tx, cds, {
      tenant, operation, group: policy.group, model: identidadeDoModelo(policy), usage, logger,
    }));
  } catch (e) {
    logger.warn?.(`[ai] metering falhou para ${operation} (${e.message}) — resposta entregue mesmo assim`);
  }

  // `finish_reason` distingue resposta COMPLETA de resposta CORTADA no teto de
  // saída. Sem lê-lo, uma explicação truncada no meio da frase é gravada como
  // boa e servida do cache para sempre — indistinguível de uma completa
  // (achado da revisão adversarial). Quem chama decide o que fazer; aqui o
  // fato é registrado e devolvido.
  const finishReason = (result.choices[0] && result.choices[0].finish_reason) || null;
  const truncated = finishReason === 'length';
  if (truncated) {
    logger.warn?.(`[ai] operation=${operation} resposta TRUNCADA no teto de saída `
      + `(max_tokens=${policy.model_params && policy.model_params.max_tokens}) — texto incompleto`);
  }

  // Resultado POR MÓDULO da execução. É chave de TOPO da resposta, irmã de
  // `orchestration_result` — medido em 2026-09-26, e a confusão custaria a
  // conferência inteira: quem procurasse dentro do resultado acharia sempre
  // `undefined` e concluiria que a plataforma não devolve os trechos. Ausente,
  // o valor é `null`, e é esse `null` que faz a narrativa declarar que não
  // conferiu as citações em vez de afirmar conferência que não houve.
  const moduleResults = (resp.data && resp.data.module_results) || null;

  const requestId = requestIdDaResposta;
  logger.info?.(`[ai] operation=${operation} model=${modelo} request=${requestId} tokens=${usage.totalTokens} ms=${ms}${truncated ? ' TRUNCADA' : ''}`);
  return { content, usage, model: modelo, finishReason, truncated, moduleResults, requestId };
}

module.exports = {
  orchestrate,
  // Exportadas para teste DIRETO: grep de source prova que o código existe,
  // nunca que ele faz a coisa certa (A39). `mensagens` decide a ordem do
  // diálogo (system → histórico → pergunta); `usageDeErro` decide se o
  // consumo de uma chamada REPROVADA entra no teto — e é o consumo que o
  // provedor já cobrou, então ficar cego para ele é cobrar do cliente um teto
  // que não bate com a fatura.
  mensagens, usageDeErro,
  // O TRANSPORTE e a DESTINATION da AI API, para quem precisa falar com ela
  // fora da inferência — hoje o perímetro de grounding, que administra a coleção
  // do acervo. Exportar o mesmo transporte, em vez de cada consumidor montar o
  // seu, mantém UM só ponto de dublagem (`_setHttp`): a suíte que intercepta a
  // ingestão do acervo é a mesma que intercepta a completion, e uma segunda via
  // deixaria metade do tráfego fora do alcance do teste que prova que nenhum
  // dado de tenant sobe. `fetchCsrfToken: false` também tem uma sede só.
  httpAiApi: http, aiDestination,
  // Classificador do bloqueio de conteúdo — dois consumidores (a explicação de
  // achado e a narrativa), um lugar. Os MARCADORES saem junto porque a bancada
  // da IA-F1 os expõe nos seus internos de teste: mover a classificação sem
  // mover o que ela lê deixaria a suíte medindo uma constante ausente.
  foiFiltrado, CONTENT_FILTER_MARKERS,
  // O desfecho de uma chamada que lançou e o item de `generations` — os quatro
  // registros de geração (explicação, turno, narrativa, preparo) e o planejador
  // os usam, e a classificação fica onde o erro nasce.
  desfechoDaChamada, geracao,
  _setHttp,
  _clearDeploymentCache,
};
