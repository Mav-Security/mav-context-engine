'use strict';

/**
 * check.js — verificação de uma BTP Destination de FONTE, em TRÊS camadas,
 * ANTES de a fonte existir (passo Fonte do assistente de onboarding).
 *
 * POR QUE EXISTE: até aqui o wizard listava as destinations do assinante
 * (`listSourceCandidates`) e criava a fonte com a escolhida. Uma destination
 * com segredo errado, URL trocada ou cliente OAuth sem permissão no sistema de
 * origem passa por TODA a validação de contrato e só falha na primeira
 * varredura — quando o cliente já fechou a tela e o único vestígio é
 * `JobRuns.lastError`. A verificação antecipa esse desfecho para o instante em
 * que ele ainda é barato de corrigir: o cliente está com o cockpit aberto.
 *
 * ══ AS TRÊS CAMADAS ══ (o resultado diz em QUAL parou, no campo `stage`)
 *   1. `DESTINATION` — existe na subaccount DO ASSINANTE e traz o contrato
 *      `MAV.*`. Quem responde é `resolveSourceDestination` (ADR-0023, ponto
 *      ÚNICO de resolução do produto) — aqui não há segunda resolução.
 *   2. `CONNECTOR`   — o produto tem leitor para o `connectorType` dela.
 *   3. `CREDENTIAL`  — uma leitura MÍNIMA e REAL contra o sistema de origem.
 *      É a ÚNICA camada que prova a credencial: sem ela a verificação apenas
 *      repetiria o que a listagem do picker já sabia.
 *
 * ══ FALHA DE VERIFICAÇÃO NÃO É EXCEÇÃO ══
 * As camadas devolvem `{ ok: false, stage, code, message }`. Motivo: no wizard
 * isso é ESTADO DE TELA (mostrado inline, com "verificar de novo" ao lado), e
 * lançar erro faria a UI abrir caixa de erro para um desfecho normal do fluxo.
 * Continuam EXCEÇÃO — pelo contrato de `srv/lib/errors.js` — as condições que
 * não são desfecho da verificação: sem contexto de assinante, destination
 * inexistente e defeito de programação. Elas sobem, tipadas, e o handler as
 * rejeita.
 *
 * ══ O REGISTRY DE LEITURAS DE PROVA (`PROBES`) ══
 * Layer 2 pergunta ao `PROBES`, e não a `connectors/index.js`, por uma razão
 * de custo medida: `require('./index')` arrasta o worker inteiro — inclusive
 * `extract/exporter` → `exceljs` — para dentro do `mav-ctx-srv`, que hoje não
 * carrega nada disso. A lista não se duplica assim mesmo: a suíte
 * (`test/lib/test-source-check.js`) exige `Object.keys(PROBES)` idêntico a
 * `IMPLEMENTED_CONNECTOR_TYPES`, nos DOIS sentidos — é o mesmo mecanismo com
 * que o TC-F7-12 mantém o catálogo do ADR-0027 honesto.
 */

const destinations = require('../lib/destinations');
const auditlogClient = require('./auditlog');
const cfEventsClient = require('./cf-events');

const cds = require('@sap/cds');
const LOG = cds.log('check');
const {
  interpolate, destinationMissingContract, connectorNotAvailable,
  sourceCheckReadFailed, sourceCheckTimeout,
} = require('../lib/errors');

/**
 * Teto de tempo da leitura de prova (camada 3).
 *
 * 15 s, e não os 120 s de `CONNECTOR_HTTP_TIMEOUT_MS`, porque este caminho é o
 * de REQUEST: há um humano parado numa tela ocupada, e o teto do worker o
 * deixaria dois minutos sem resposta — tempo em que approuter, proxy e
 * paciência já teriam desistido antes do produto. Pelo outro lado, 15 s é
 * folgado o bastante para não transformar um pico da API de origem em falso
 * negativo (a probe da F4 mediu a Audit Log API em ~1 s no DEV).
 * Env `SOURCE_CHECK_TIMEOUT_MS` para ajuste sem redeploy de código.
 */
const SOURCE_CHECK_TIMEOUT_MS = destinations.readPositiveIntEnv('SOURCE_CHECK_TIMEOUT_MS', 15000);

/**
 * Janela da leitura de prova, em minutos. A MENOR possível: o que se quer da
 * origem é o 200, não os dados. Cinco minutos porque uma janela de segundos
 * seria recusada por arredondamento de relógio em algumas APIs, e uma janela
 * maior só aumentaria a chance de a primeira página vir cheia sem nada provar
 * a mais.
 */
const SOURCE_CHECK_WINDOW_MINUTES = 5;

/** Camada em que a verificação parou. Vocabulário fechado — vai para a API. */
const STAGE = Object.freeze({
  DESTINATION: 'DESTINATION',
  CONNECTOR: 'CONNECTOR',
  CREDENTIAL: 'CREDENTIAL',
});

/** Confirmação do caminho feliz. Interpolada como qualquer outra mensagem. */
const OK_MESSAGE = "Conexão verificada: a destination '{name}' respondeu e o produto sabe ler o tipo '{connectorType}'.";

/**
 * Orçamento local de UMA página.
 *
 * Não é o token bucket da fonte — e não poderia ser: quando esta verificação
 * roda, a `Sources` ainda não existe. É também o teto que garante que uma
 * verificação nunca vire varredura disfarçada.
 */
function oneCallBudget() {
  let used = 0;
  return {
    consume(n = 1) {
      used += n;
      if (used > 1) {
        const e = new Error('verificação pediu mais de uma página — o orçamento da prova é de 1');
        e.code = 'SOURCE_CHECK_BUDGET';
        throw e;
      }
    },
  };
}

/**
 * Leitura mínima por `connectorType`. Chave nova aqui exige conector novo em
 * `connectors/index.js` (e vice-versa) — a suíte cobra os dois lados.
 */
const PROBES = Object.freeze({
  /**
   * AUDITLOG — uma página, janela de minutos, orçamento de 1.
   *
   * ZERO REGISTRO É SUCESSO: o que prova a credencial é a API ter respondido,
   * não ter havido evento nos últimos cinco minutos. Tratar lista vazia como
   * falha reprovaria toda subaccount silenciosa — que é a maioria.
   */
  AUDITLOG: async ({ destination, timeoutMs, now, logger, readWindow }) => {
    const windowTo = now();
    const windowFrom = new Date(windowTo.getTime() - SOURCE_CHECK_WINDOW_MINUTES * 60_000);
    try {
      await readWindow({
        destination,
        windowFrom,
        windowTo,
        budget: oneCallBudget(),
        maxPages: 1,
        timeoutMs,
        logger,
      });
    } catch (e) {
      // Teto de páginas atingido COM handle pendente significa que a origem
      // respondeu 200 e ainda havia página: a credencial FUNCIONA. Para a
      // varredura isso é truncamento (e erro); para a prova é o desfecho
      // ideal. Confundir os dois reprovaria justamente o tenant movimentado.
      if (e && e.code === 'CONNECTOR_MAX_PAGES') return;
      throw e;
    }
  },

  /**
   * S4_EVENTS (porta PUSH, F4b) — **prova sem chamada**.
   *
   * Não há o que sondar: o produto não conecta em lugar nenhum neste regime, é
   * o broker do assinante que entrega no webhook. Chamar o Event Mesh (ou o
   * S/4) daqui para "testar" seria exatamente a requisição de saída que o
   * P12/TC-CTX-23 proíbe — e não provaria nada sobre a entrega, que depende da
   * subscription configurada do lado do cliente.
   *
   * A entrada existe para manter a paridade dos registries (todo tipo
   * implementado tem probe) e para que a camada 2 do `checkSourceDestination`
   * não recuse o tipo como "conector indisponível". A prontidão real de uma
   * fonte push é ter credencial emitida — verificada no próprio webhook, no
   * único momento em que ela pode ser verificada de verdade: a entrega.
   */
  S4_EVENTS: async () => { /* no-op deliberado — ver o comentário acima */ },

  /**
   * CF_EVENTS — uma página, janela de minutos, orçamento de 1.
   *
   * Fecha sobre o PRÓPRIO leitor e IGNORA o `readWindow` injetado: aquele
   * parâmetro é a costura do tempo em que havia um leitor só (`defaultDeps`
   * abaixo aponta para o do AUDITLOG). Custo de mantê-la: nenhum — probe nova
   * não a edita.
   *
   * ZERO REGISTRO É SUCESSO, como no AUDITLOG: o que prova a credencial é a
   * API ter respondido. E há uma consequência honesta, específica do CF: a
   * falha de PERMISSÃO dele é silenciosa — sem o papel `Org Auditor` na org, a
   * API responde **200 com zero eventos** em vez de 403 (MEDIDO em 2026-09-01:
   * o mesmo intervalo devolvia 0 para a credencial da fonte e 696 para um
   * token com o papel). Esta camada não tem como distinguir isso de uma org
   * quieta; quem alarma é o watchdog de silêncio, e quem previne é o `_hint`
   * da receita no catálogo.
   */
  CF_EVENTS: async ({ destination, timeoutMs, now, logger }) => {
    const windowTo = now();
    const windowFrom = new Date(windowTo.getTime() - SOURCE_CHECK_WINDOW_MINUTES * 60_000);
    try {
      await cfEventsClient.readWindow({
        destination,
        windowFrom,
        windowTo,
        budget: oneCallBudget(),
        maxPages: 1,
        timeoutMs,
        logger,
      });
    } catch (e) {
      // Teto de páginas atingido COM página pendente significa que a origem
      // respondeu 200 e ainda havia página: a credencial FUNCIONA.
      if (e && e.code === 'CONNECTOR_MAX_PAGES') return;
      throw e;
    }
  },
});

/**
 * Status HTTP de uma falha do http-client, percorrendo a cadeia `cause`.
 *
 * CONTRATO MEDIDO (@sap-cloud-sdk 4.8.0, lido do pacote):
 *   - `executeHttpRequest` termina em `axios.request(...)` sem envelopar o
 *     erro (`http-client/dist/http-client.js:323`): resposta não-2xx rejeita
 *     com o AxiosError CRU, que carrega `response.status`;
 *   - a obtenção do token OAuth acontece ANTES, em `buildHeaders`, e falha
 *     como `ErrorWithCause('Failed to build headers.', <erro>)`
 *     (`http-client.js:305-306`) — este é o caminho do SEGREDO ERRADO, e o
 *     status real só aparece em `.cause` (`util/dist/error-with-cause.js`).
 * Daí a travessia: sem ela, o caso mais comum de todos sairia como "falha de
 * rede" genérica.
 */
function httpStatusOf(err) {
  let cur = err;
  for (let depth = 0; cur && depth < 5; depth++) {
    const status = cur.response && cur.response.status;
    if (Number.isInteger(status)) return status;
    cur = cur.cause;
  }
  return null;
}

/** `true` se a falha (ou alguma causa dela) é estouro de tempo. */
function isTimeout(err) {
  // O teto por requisição do axios rejeita com ECONNABORTED, NÃO com ETIMEDOUT
  // (contrato registrado no cabeçalho de auditlog.js); o teto do lookup de
  // destination usa código próprio. Os três entram.
  const codes = new Set(['ECONNABORTED', 'ETIMEDOUT', 'CONNECTOR_DESTINATION_TIMEOUT']);
  let cur = err;
  for (let depth = 0; cur && depth < 5; depth++) {
    if (cur.code && codes.has(String(cur.code))) return true;
    cur = cur.cause;
  }
  return false;
}

/**
 * Detalhe curto da falha de leitura — derivado SÓ de status HTTP e código de
 * rede. O corpo da resposta NUNCA entra: ele pode ecoar o token que o SDK
 * acabou de obter, e este texto vai para a tela do cliente.
 */
function detailOf(err) {
  const status = httpStatusOf(err);
  if (status === 401) return 'HTTP 401 — o sistema de origem recusou a credencial da destination';
  if (status === 403) return 'HTTP 403 — a credencial foi aceita, mas não tem permissão de leitura';
  if (status === 404) return 'HTTP 404 — a URL da destination não expõe a API esperada';
  if (Number.isInteger(status)) return `HTTP ${status}`;
  const code = err && err.code ? String(err.code) : '';
  return code ? `falha de rede (${code})` : 'falha de rede';
}

/** Monta o `SourceCheckResult` — projeção explícita, nunca spread de erro. */
function outcome({ destinationName, ok, stage, connectorType, code, message, checkedAt }) {
  return {
    destinationName,
    ok,
    stage,
    connectorType: connectorType || null,
    code: code || '',
    message,
    checkedAt: checkedAt.toISOString(),
  };
}

// Dependências injetáveis, no mesmo formato do `scan.js`: a suíte troca
// resolvedor e leitor sem tocar em rede; produção usa os defaults.
const defaultDeps = {
  resolve: (name, type, ctx) => destinations.resolveSourceDestination(name, type, ctx),
  readWindow: (opts) => auditlogClient.readWindow(opts),
  probes: PROBES,
};

/**
 * Verifica a destination e devolve o resultado das três camadas.
 *
 * @param {string} destinationName  nome da destination na subaccount do assinante
 * @param {object} opts
 *   - subdomain  subdomínio do ASSINANTE (do token da requisição — ADR-0023)
 *   - deps       substituição parcial de `defaultDeps` (suíte)
 *   - now        relógio injetável
 *   - logger
 * @returns {Promise<{destinationName: string, ok: boolean, stage: string,
 *   connectorType: string|null, code: string, message: string, checkedAt: string}>}
 * @throws Error tipada quando a condição NÃO é desfecho da verificação:
 *   `destination_tenant_context_required` (sem contexto do assinante) e
 *   `destination_not_found` (a destination não existe na subaccount).
 */
async function checkSourceDestination(destinationName, { subdomain, deps, now = () => new Date(), logger = LOG } = {}) {
  const d = deps ? { ...defaultDeps, ...deps } : defaultDeps;
  const checkedAt = now();
  const base = { destinationName, checkedAt };

  // ── Camada 1 — a destination existe e cumpre o contrato MAV.* ──────
  // `expectedType` vai NULO de propósito: aqui não se exige um tipo, se
  // DESCOBRE qual é. Exigir 'AUDITLOG' faria a verificação recusar como
  // "conector errado" a destination de um tipo que o produto ainda não lê —
  // que é o caso da camada 2, com diagnóstico próprio.
  let resolved;
  try {
    resolved = await d.resolve(destinationName, null, { subdomain });
  } catch (e) {
    if (e && e.code === 'destination_missing_contract') {
      const env = destinationMissingContract(destinationName);
      return outcome({ ...base, ok: false, stage: STAGE.DESTINATION, connectorType: null, code: env.code, message: env.message });
    }
    if (isTimeout(e)) {
      // O lookup pendurado é indisponibilidade, não cadastro errado: vira
      // resultado (com "verificar de novo" na tela), não exceção.
      const env = sourceCheckTimeout(destinationName, destinations.CONNECTOR_DESTINATION_TIMEOUT_MS);
      return outcome({ ...base, ok: false, stage: STAGE.DESTINATION, connectorType: null, code: env.code, message: env.message });
    }
    throw e;   // sem contexto de assinante, destination inexistente, defeito
  }

  const connectorType = resolved.connectorType;

  // ── Camada 2 — existe leitor para o tipo dela ──────────────────────
  const probe = d.probes[connectorType];
  if (!probe) {
    const env = connectorNotAvailable(connectorType);
    return outcome({ ...base, ok: false, stage: STAGE.CONNECTOR, connectorType, code: env.code, message: env.message });
  }

  // ── Camada 3 — a credencial funciona de verdade ────────────────────
  // Chamada REAL ao sistema do cliente, sob teto de tempo e orçamento de 1.
  try {
    await probe({
      destination: resolved.destination,
      timeoutMs: SOURCE_CHECK_TIMEOUT_MS,
      now,
      logger,
      readWindow: d.readWindow,
    });
  } catch (e) {
    const env = isTimeout(e)
      ? sourceCheckTimeout(destinationName, SOURCE_CHECK_TIMEOUT_MS)
      : sourceCheckReadFailed(destinationName, detailOf(e));
    return outcome({ ...base, ok: false, stage: STAGE.CREDENTIAL, connectorType, code: env.code, message: env.message });
  }

  return outcome({
    ...base,
    ok: true,
    stage: STAGE.CREDENTIAL,
    connectorType,
    code: '',
    message: interpolate(OK_MESSAGE, { name: destinationName, connectorType }),
  });
}

// Superfície pública mínima: o handler consome `checkSourceDestination`; a
// suíte consome `PROBES` (invariante estrutural contra `connectors/index.js`)
// e as duas constantes de coleira, que ela confere no que chega ao leitor.
// `STAGE` e os classificadores de erro ficam internos — exportá-los seria
// símbolo público sem consumidor (invariante 11).
module.exports = {
  checkSourceDestination,
  PROBES,
  SOURCE_CHECK_TIMEOUT_MS,
  SOURCE_CHECK_WINDOW_MINUTES,
};
