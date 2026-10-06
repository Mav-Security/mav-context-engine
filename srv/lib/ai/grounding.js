'use strict';

/**
 * grounding.js — a biblioteca regulatória no grounding gerenciado do
 * Orchestration (ADR-0012 d.1/d.2): o acervo curado do produto vira UMA coleção
 * no vector store do AI Core, e o modelo cita por identificador em vez de
 * parafrasear norma.
 *
 * ── A ÚNICA FONTE DE INGESTÃO ───────────────────────────────────────────────
 * O manifesto gerado de `content/regulatory-library/` — e nada mais. Nenhum
 * caminho daqui lê achado, evento, evidência ou objeto de tenant, e a prova é
 * estrutural: este módulo não requer `@sap/cds`, não requer banco e não requer
 * armazenamento. Não existe código aqui capaz de alcançar dado de tenant, o que
 * é mais forte que uma promessa de revisão. A suíte ainda intercepta o
 * transporte e confere que todo corpo enviado sai do manifesto.
 *
 * ── CONTRATO MEDIDO (2026-09-26 — anexo `probe-grounding.md` §2 e §6) ───────
 * Nada aqui vem de doc. Os fatos que este módulo materializa:
 *   • a coleção nasce com **202 e corpo vazio**, sem `Location`: o id só se
 *     descobre listando as coleções e casando pelo título;
 *   • `embeddingConfig.modelName` é aceito e **ignorado** — a plataforma grava
 *     o modelo dela. Por isso o valor enviado é o medido como efetivo, e o que
 *     este módulo devolve é o **gravado**, lido de volta da lista, nunca o
 *     enviado: a ficha técnica publica o que a plataforma usa;
 *   • a ingestão é `201` e a plataforma acrescenta `matchMode` ao documento e o
 *     idioma detectado a cada trecho — nada disso é enviado por nós;
 *   • o resultado do módulo é UMA STRING com os trechos concatenados por três
 *     crases, em ordem de relevância. É dela que saem os identificadores;
 *   • `data_repositories` recebe o **id** da coleção. `['*']` alcançaria o
 *     repositório embutido da documentação do fornecedor da plataforma, e uma
 *     "citação normativa" poderia vir de lá — por isso o id é sempre explícito.
 *
 * ── POR QUE A GARANTIA NUNCA LANÇA ─────────────────────────────────────────
 * Molde de `ensureResourceGroup` (`resource-groups.js`): memo de sucesso por
 * processo, cooldown depois de falha, teto próprio por chamada. A razão é
 * medida: rotular um resource group para grounding abre uma janela de HORAS em
 * que toda superfície do serviço responde 500 opaco, com o status do grupo
 * dizendo que a habilitação terminou. Nessa janela a narrativa tem de sair sem
 * fundamentação declarada (`grounded: false`), nunca falhar — é o mesmo
 * princípio do planner, que degrada e registra em vez de derrubar o turno.
 *
 * ── DOIS TETOS, NÃO UM ─────────────────────────────────────────────────────
 * A CONSULTA da coleção é o que toda narrativa paga quando a biblioteca já
 * está lá, e ela tem o teto curto de 5 s do molde. A INGESTÃO acontece uma vez
 * por versão da biblioteca e sobe o acervo inteiro numa requisição: com 5 s ela
 * falharia por construção, e a biblioteca nunca entraria. Teto próprio, mais
 * largo, declarado aqui — e, como qualquer falha, degrada para `ready:false`.
 */

const fs = require('node:fs');
const path = require('node:path');
const { readPositiveIntEnv } = require('../destinations');

// ── constantes do contrato externo (todas medidas) ──────────────────────────

/** O manifesto GERADO. Mesmo caminho relativo vale no repo e no pacote. */
const CAMINHO_DO_MANIFESTO = path.join(__dirname, '..', '..', '..', 'content/regulatory-library.v1.json');

const ROTA_DE_COLECOES = '/v2/lm/document-grounding/vector/collections';
/** RG das chamadas, por decisão da IA-F0 — o mesmo do deployment. */
const RESOURCE_GROUP = 'default';
/** Modelo que a plataforma grava neste landscape; enviá-lo evita divergência gratuita. */
const MODELO_DE_EMBEDDING = 'text-embedding-3-large';
const TIPO_DO_MODULO = 'document_grounding_service';
const TIPO_DE_REPOSITORIO = 'vector';
const PARAMETRO_DE_ENTRADA = 'groundingQuery';
const PARAMETRO_DE_SAIDA = 'groundingOutput';
/** Chave de metadado que amarra a coleção à versão exata do acervo. */
const CHAVE_DO_HASH = 'hash';

/** Quantos trechos a recuperação traz por chamada (knob registrado). */
const MAX_TRECHOS = readPositiveIntEnv('AI_GROUNDING_MAX_CHUNKS', 8);

const TETO_DE_CONSULTA_MS = 5000;
const TETO_DE_INGESTAO_MS = 30000;
const COOLDOWN_MS = 60000;
/** A coleção nasce assíncrona: quantas voltas esperar o id aparecer, e o passo. */
const VOLTAS_ATE_VISIVEL = 3;
const PASSO_ATE_VISIVEL_MS = 1000;

// ── estado de processo (o molde do irmão) ───────────────────────────────────

let acervo = null;            // manifesto lido, em cache
let garantida = null;         // { collectionId, hash, embeddingModel } confirmada
let proximaTentativa = 0;     // instante a partir do qual vale tentar de novo

const dorme = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * O manifesto, lido sob demanda.
 *
 * Leitura por `fs`, e não `require`, de propósito: um manifesto ausente ou
 * ilegível tem de degradar para "sem fundamentação", nunca derrubar a carga do
 * módulo — e `require` no topo faria o serviço inteiro deixar de subir por causa
 * de um arquivo de conteúdo. Devolve `null` quando não dá para ler.
 */
function manifesto() {
  if (acervo) return acervo;
  try {
    const bruto = fs.readFileSync(CAMINHO_DO_MANIFESTO, 'utf8');
    const lido = JSON.parse(bruto);
    if (!lido || !lido.version || !lido.hash || !Array.isArray(lido.documents) || !lido.documents.length) return null;
    acervo = lido;
    return acervo;
  } catch {
    return null;
  }
}

/** Nome da coleção: a versão do acervo é o nome, então versão nova é coleção nova. */
function collectionName(manifest = manifesto()) {
  return manifest ? `ctx-reglib-${manifest.version}` : null;
}

/** O identificador que o modelo cita e o perímetro confere. */
function chunkId(doc, chunk) {
  return `reg:${doc.id}#${chunk.n}`;
}

/** Todos os trechos do acervo, já com o identificador no conteúdo E no metadado. */
function documentosParaIngestao(manifest) {
  return manifest.documents.map((doc) => ({
    metadata: [
      { key: 'docId', value: [String(doc.id)] },
      { key: 'ref', value: [String(doc.ref)] },
      { key: 'lang', value: [String(doc.lang)] },
    ],
    chunks: doc.chunks.map((c) => ({
      // O prefixo viaja NO CONTEÚDO porque é o que chega ao modelo: o metadado
      // não entra no resultado do módulo, e sem o prefixo o modelo não teria
      // como citar nem o perímetro como conferir.
      content: `[${chunkId(doc, c)}] ${c.text}`,
      metadata: [{ key: 'id', value: [chunkId(doc, c)] }],
    })),
  }));
}

function hashDaColecao(colecao) {
  const meta = (colecao && colecao.metadata) || [];
  for (const m of meta) {
    if (m && m.key === CHAVE_DO_HASH && Array.isArray(m.value) && m.value.length) return String(m.value[0]);
  }
  return null;
}

async function listar(chamar) {
  const r = await chamar({ method: 'GET', url: ROTA_DE_COLECOES, timeoutMs: TETO_DE_CONSULTA_MS });
  const corpo = (r && r.data) || {};
  return Array.isArray(corpo.resources) ? corpo.resources : [];
}

/**
 * Garante a coleção do acervo e devolve o id dela. NUNCA lança.
 *
 * @param {object} opts
 *   - destination  destination resolvida do AI Core
 *   - http         transporte `(destination, config) => Promise<{status,data}>`
 *   - timeoutMs    teto do chamador; a consulta usa o menor entre ele e 5 s
 *   - logger       logger do chamador (este módulo não abre logger próprio)
 *   - nowMs        relógio injetável
 * @returns {Promise<{ready: boolean, collectionId?: string, version?: string, hash?: string, embeddingModel?: string, reason?: string}>}
 */
async function ensureRegulatoryLibrary({ destination, http, timeoutMs, logger, nowMs = Date.now() } = {}) {
  if (garantida) return { ready: true, ...garantida };
  if (proximaTentativa > nowMs) return { ready: false, reason: 'cooldown' };

  const manifest = manifesto();
  if (!manifest) {
    // Sem acervo legível não há o que ingerir, e tentar de novo em 60 s não
    // conserta um arquivo ausente — mas o cooldown evita ler o disco por
    // narrativa num pacote mal montado.
    proximaTentativa = nowMs + COOLDOWN_MS;
    logger?.warn?.('[grounding] manifesto do acervo regulatório ausente ou ilegível — narrativa segue sem fundamentação');
    return { ready: false, reason: 'manifest-unavailable' };
  }
  if (typeof http !== 'function' || !destination) {
    return { ready: false, reason: 'transport-unavailable' };
  }

  const teto = Math.min(TETO_DE_CONSULTA_MS, timeoutMs || TETO_DE_CONSULTA_MS);
  const chamar = ({ method, url, data, timeoutMs: t }) => http(destination, {
    method,
    url,
    headers: { 'AI-Resource-Group': RESOURCE_GROUP, 'Content-Type': 'application/json' },
    timeout: t || teto,
    ...(data === undefined ? {} : { data }),
  });

  const nome = collectionName(manifest);
  try {
    const existentes = await listar(chamar);
    const mesmoNome = existentes.filter((c) => c && c.title === nome);
    const casada = mesmoNome.find((c) => hashDaColecao(c) === manifest.hash);
    if (casada) {
      garantida = {
        collectionId: String(casada.id),
        hash: manifest.hash,
        version: manifest.version,
        embeddingModel: (casada.embeddingConfig && casada.embeddingConfig.modelName) || null,
      };
      return { ready: true, ...garantida };
    }

    // Mesmo nome com hash diferente = alguém editou um documento publicado sem
    // subir a versão do acervo. O `--check` da cadeia de lint já barra isso; aqui
    // é o cinto: nasce uma coleção à parte, e as duas convivem sem que a antiga
    // passe a servir texto que não é dela.
    const titulo = mesmoNome.length ? `${nome}-${manifest.hash.slice(0, 12)}` : nome;
    if (mesmoNome.length) {
      logger?.warn?.(`[grounding] coleção ${nome} existe com outro hash — criando ${titulo} em separado`);
    }

    await chamar({
      method: 'POST',
      url: ROTA_DE_COLECOES,
      data: {
        title: titulo,
        embeddingConfig: { modelName: MODELO_DE_EMBEDDING },
        metadata: [{ key: CHAVE_DO_HASH, value: [manifest.hash] }],
      },
    });

    // A criação é 202 sem corpo: o id vem da lista, e ela pode demorar a mostrá-lo.
    let nova = null;
    for (let volta = 0; volta < VOLTAS_ATE_VISIVEL && !nova; volta += 1) {
      await dorme(PASSO_ATE_VISIVEL_MS);
      const agora = await listar(chamar);
      nova = agora.find((c) => c && c.title === titulo && hashDaColecao(c) === manifest.hash) || null;
    }
    if (!nova) {
      proximaTentativa = nowMs + COOLDOWN_MS;
      logger?.warn?.(`[grounding] coleção ${titulo} pedida e ainda não visível — nova tentativa em ${COOLDOWN_MS / 1000}s`);
      return { ready: false, reason: 'collection-not-visible' };
    }

    await chamar({
      method: 'POST',
      url: `${ROTA_DE_COLECOES}/${nova.id}/documents`,
      data: { documents: documentosParaIngestao(manifest) },
      timeoutMs: TETO_DE_INGESTAO_MS,
    });

    garantida = {
      collectionId: String(nova.id),
      hash: manifest.hash,
      version: manifest.version,
      embeddingModel: (nova.embeddingConfig && nova.embeddingConfig.modelName) || null,
    };
    const trechos = manifest.documents.reduce((n, d) => n + d.chunks.length, 0);
    logger?.info?.(`[grounding] acervo ${manifest.version} ingerido em ${titulo} — ${manifest.documents.length} documento(s), ${trechos} trecho(s)`);
    return { ready: true, ...garantida };
  } catch (err) {
    // 409 de nome já usado é sucesso de outra instância, não falha — mas o id
    // ainda não é nosso, então a próxima narrativa o encontra pela lista.
    const status = err && err.response && err.response.status;
    proximaTentativa = nowMs + COOLDOWN_MS;
    logger?.warn?.(`[grounding] acervo não pôde ser garantido (${status ? `HTTP ${status}` : (err && err.message) || err})`
      + ` — narrativa segue sem fundamentação; nova tentativa em ${COOLDOWN_MS / 1000}s`);
    return { ready: false, reason: status ? `http-${status}` : 'transport-error' };
  }
}

/**
 * Consulta DERIVADA da evidência — nunca da entrada do usuário.
 *
 * Os temas do recorte são o que o acervo tem de responder: os nomes das regras
 * que dispararam e os valores das dimensões agrupadas. Determinístico (ordenado,
 * sem repetição) porque o resultado da recuperação participa do texto que o
 * cache serve.
 *
 * **Recebe o contexto REDIGIDO.** Nome de regra é texto escrito pelo cliente, e
 * a revisão da IA-F1c mediu o vazamento exato que isso produz: uma regra
 * batizada com o e-mail do responsável mandaria o e-mail ao provedor no mesmo
 * instante em que a evidência ia pseudonimizada, entregando de graça a
 * correlação que a pseudonimização existe para impedir. Derivar daqui custa
 * nada e fecha a porta.
 */
function groundingQueryFor(context, locale) {
  const termos = new Set();
  const ags = (context && context.aggregates) || {};
  for (const item of (ags.topRules && ags.topRules.items) || []) {
    if (item && item.name) termos.add(String(item.name));
  }
  for (const dim of ags.byDimension || []) {
    if (!dim || dim.dimension === 'day') continue;
    for (const b of dim.buckets || []) {
      const t = (b && (b.label || b.key));
      if (t != null && String(t) !== '') termos.add(String(t));
    }
  }
  const lista = [...termos].sort().join('; ');
  const rotulo = String(locale || '').toLowerCase().startsWith('pt')
    ? 'Obrigações regulatórias aplicáveis a'
    : 'Regulatory obligations applicable to';
  return lista ? `${rotulo}: ${lista}` : rotulo;
}

/**
 * Configuração do módulo para a `orchestration_config`.
 *
 * Recebe o **id** da coleção, e não o manifesto: o esboço do PLAN passava o
 * nome, e o medido é que o filtro resolve por id — nome devolve
 * "collection not found" com 400. O id vem da garantia acima.
 */
function groundingModuleConfig(collectionId) {
  return {
    type: TIPO_DO_MODULO,
    config: {
      filters: [{
        id: 'reglib',
        data_repositories: [String(collectionId)],
        data_repository_type: TIPO_DE_REPOSITORIO,
        search_config: { max_chunk_count: MAX_TRECHOS },
      }],
      input_params: [PARAMETRO_DE_ENTRADA],
      output_param: PARAMETRO_DE_SAIDA,
    },
  };
}

/**
 * O marcador que a Orchestration preenche com o resultado da recuperação, e o
 * texto que ocupa o lugar dele quando não há módulo.
 *
 * MEDIDO em 2026-09-28, no vivo: um template que carrega `{{?groundingOutput}}`
 * **sem** `grounding_module_config` no payload volta `400 - Input Parameters:
 * Error validating parameters. Unused parameters: ['groundingOutput']`, e a
 * narrativa inteira cai em `502 ai_call_failed`. Ou seja: o mesmo prompt não
 * serve aos dois caminhos por si — sem esta substituição, o interruptor
 * `AI_GROUNDING_ENABLED=false` e TODA indisponibilidade do acervo (transporte,
 * cooldown, janela de habilitação) derrubariam a narrativa em vez de degradá-la,
 * que é o contrato inverso do declarado.
 *
 * O substituto é curto e em inglês como o resto do esqueleto do `# user`, e casa
 * com a regra do prompt: "If the REGULATORY BASIS block is empty or absent,
 * write no regulatory citation at all".
 */
const MARCADOR_DA_FUNDAMENTACAO = `{{?${PARAMETRO_DE_SAIDA}}}`;
const SEM_FUNDAMENTACAO = '(not available)';

/** O `input` renderizado, pronto para viajar SEM módulo de fundamentação. */
function semFundamentacao(input) {
  return String(input).split(MARCADOR_DA_FUNDAMENTACAO).join(SEM_FUNDAMENTACAO);
}

/**
 * O que o módulo de grounding trouxe, pelo caminho medido da resposta.
 * `null` quando a resposta não traz resultado de módulo — e é esse `null` que
 * faz a narrativa declarar `citationsVerified: false` em vez de afirmar
 * conferência que não houve.
 */
function groundingOutputOf(moduleResults) {
  const g = moduleResults && moduleResults.grounding;
  const texto = g && g.data && g.data.grounding_result;
  return typeof texto === 'string' ? texto : null;
}

/** Identificadores presentes no que voltou; `null` quando nada voltou. */
function citationIdsIn(groundingOutput) {
  if (groundingOutput == null) return null;
  return [...new Set(String(groundingOutput).match(/reg:[a-z0-9-]+#\d+/g) || [])].sort();
}

/**
 * A citação, montada do MANIFESTO pelo identificador (P7).
 *
 * O texto exibido ao usuário é o do acervo, nunca a paráfrase do modelo: o
 * modelo escolhe QUAL dispositivo citar, e o perímetro entrega o texto dele.
 */
function citationOf(id, manifest = manifesto()) {
  if (!manifest || typeof id !== 'string') return null;
  const m = /^reg:([a-z0-9-]+)#(\d+)$/.exec(id);
  if (!m) return null;
  const [, docId, n] = m;
  const doc = manifest.documents.find((d) => d.id === docId);
  if (!doc) return null;
  const chunk = doc.chunks.find((c) => String(c.n) === n);
  if (!chunk) return null;
  return {
    id,
    ref: doc.ref,
    excerpt: chunk.text,
    sourceUrl: doc.sourceUrl,
    translation: doc.translation,
    lang: doc.lang,
  };
}

/**
 * Hook de teste: esquece o acervo lido, a garantia e o cooldown.
 *
 * O argumento opcional INJETA um acervo em vez de ler o disco. Existe por um
 * caso específico e necessário: a versão do acervo entra na chave do cache, e
 * provar que uma versão nova invalida o cache exige um acervo diferente — sem
 * este seam, o caso precisaria escrever um arquivo no repositório para medir uma
 * regra de memória.
 */
function _resetForTests(acervoInjetado = null) {
  acervo = acervoInjetado;
  garantida = null;
  proximaTentativa = 0;
}

module.exports = {
  manifesto,
  collectionName,
  chunkId,
  documentosParaIngestao,
  ensureRegulatoryLibrary,
  groundingQueryFor,
  groundingModuleConfig,
  groundingOutputOf,
  citationIdsIn,
  citationOf,
  // O marcador sai exportado para o caso que prova a substituição: procurá-lo
  // por literal no teste deixaria o nome do parâmetro escrito em dois lugares.
  MARCADOR_DA_FUNDAMENTACAO,
  semFundamentacao,
  _resetForTests,
};
