'use strict';

/**
 * factsheet.js — a FICHA TÉCNICA da camada de IA: como esta IA funciona, para
 * quem compra e para quem audita (PLAN_CTX_IA_NARRATIVA §3.5).
 *
 * ── DERIVADA, NUNCA REDIGIDA ────────────────────────────────────────────────
 * Cada afirmação da ficha é uma PROJEÇÃO de um registry que já existe: a política
 * de modelo por operação, o diretório de prompts versionados, o perfil de
 * pseudonimização, o manifesto do acervo regulatório, os tetos de contexto. Uma
 * ficha redigida à mão seria verdadeira no dia em que alguém a escreveu e mentira
 * na primeira operação nova — e mentira sobre modelo, retenção e dado pessoal é
 * exatamente a classe de afirmação que um cliente enterprise vai auditar. Aqui o
 * `--check` do gerador reprova quando o documento publicado divergir da projeção.
 *
 * ── DETERMINISMO, E POR QUE OS LIMITES SÃO DEFAULTS ─────────────────────────
 * Listas ordenadas, nenhum carimbo de tempo no corpo: duas execuções produzem o
 * mesmo objeto, que é o que permite comparar byte a byte.
 *
 * Os limites publicados são os DEFAULTS declarados do produto, não os valores em
 * vigor no processo. A diferença importa: lendo `process.env`, a ficha gerada na
 * máquina de quem desenvolve divergiria da gerada no CI, e o `--check` viraria
 * ruído — e, pior, a ficha SERVIDA pelo droplet divergiria do documento publicado
 * sempre que uma env estivesse ajustada, quebrando a própria comparação que ela
 * existe para permitir. Ficha técnica descreve o PRODUTO; o que este ambiente
 * está rodando é pergunta de operação, respondida por `cf env`. O gerador confere
 * cada default aqui contra o registro central de parâmetros, então o número
 * também não tem segunda sede.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { _registry: POLICY } = require('./model-policy');
const { MASKING_PROFILE, chavesPessoais, PADROES_LIVRES } = require('./redactor');
const { CONTEXT_MAX_ATTRIBUTES, HISTORY_DAYS, canonical } = require('./context-builder');
const { CONTEXT_MAX_FINDINGS, FINDING_ATTRS } = require('./context-builder-scoped');
const grounding = require('./grounding');

const DIR_DE_PROMPTS = path.join(__dirname, '..', '..', 'ai', 'prompts');

/** Texto fixo da decisão de hospedagem (ADR-0011 r.2) — não é derivável de registry. */
const HOSPEDAGEM = 'SAP AI Core (plano extended) na conta do fornecedor do produto, '
  + 'com toda inferência passando pelo Orchestration — nunca por endpoint direto de modelo. '
  + 'AI Core na conta do cliente (BYO) é exceção contratada por jurisdição de processamento, '
  + 'e a diferença fica em destination e resource group, nunca em código.';

/** Fronteira de ação (ADR-0010) — geração; agência sob Change Gate nas fases seguintes. */
const FRONTEIRA_DE_ACAO = 'Geração apenas: explicar, conversar e narrar sobre a evidência do tenant, '
  + 'sem nenhum efeito de estado sobre a configuração do produto. A IA não age em nenhuma hipótese '
  + 'sobre os sistemas conectados, e o acesso a eles é somente leitura no nível da conexão, '
  + 'para toda a aplicação. Agência dentro do próprio produto existe no desenho e nasce atrás de '
  + 'um Change Gate, nas fases seguintes do trilho.';

const RASTRO = {
  what: 'Uma linha por superfície que gera — explicação, turno de conversa, narrativa e preparo de '
    + 'bifurcação —, inclusive quando a chamada ao modelo falha: operação, prompt e versão, modelo com '
    + 'a versão pinada, hash do contexto, regime de cache, perfil de pseudonimização, idioma, desfecho, '
    + 'texto produzido, identificadores citados, recorte executado, tokens de entrada e de saída, '
    + 'latência e autor — e a lista das chamadas ao modelo que a linha pagou, cada uma com o par de '
    + 'prompt, o desfecho, os tokens e o identificador da requisição no provedor.',
  retention: 'A janela de retenção dos achados do tenant (RETENTION_FINDINGS_DAYS). O expurgo remove '
    + 'mensagem antes do trace e trace antes do achado que ele explica: nenhum acessório sobrevive ao que descreve.',
};

/**
 * Os knobs que governam a camada, com o DEFAULT declarado.
 *
 * O gerador confere cada linha desta tabela contra `docs/runtime/ENVIRONMENT_PARAMS.md`
 * — é o que impede este mapa de virar uma segunda sede que envelhece sozinha.
 */
const KNOBS = Object.freeze([
  { name: 'AI_HTTP_TIMEOUT_MS', default: '60000', governs: 'teto por requisição da chamada ao modelo' },
  { name: 'CONTEXT_MAX_ATTRIBUTES', default: '40', governs: 'atributos do evento no contexto de um achado' },
  { name: 'AI_CHAT_HISTORY_MAX_TURNS', default: '8', governs: 'turnos anteriores reapresentados por geração' },
  { name: 'AI_CHAT_CONTEXT_MAX_FINDINGS', default: '10', governs: 'linhas de exemplo na evidência de um recorte' },
  { name: 'AI_CHAT_FINDING_ATTRS', default: '8', governs: 'atributos por linha de exemplo' },
  { name: 'AI_CHAT_INPUT_MAX_CHARS', default: '4000', governs: 'tamanho da pergunta de um turno' },
  { name: 'AI_CHAT_SPEC_MAX_DAYS', default: '90', governs: 'janela máxima de análise' },
  { name: 'AI_CHAT_SPEC_MAX_ROWS', default: '50', governs: 'linhas por consulta do recorte' },
  { name: 'AI_GROUNDING_ENABLED', default: 'true', governs: 'fundamentação documental da narrativa' },
  { name: 'AI_GROUNDING_MAX_CHUNKS', default: '8', governs: 'trechos do acervo por narrativa' },
  { name: 'AI_NARRATIVE_MAX_SECTIONS', default: '6', governs: 'seções da narrativa completa' },
  { name: 'AI_DISABLED_CAPABILITIES', default: '', governs: 'capacidades de IA desligadas por ato de emergência — IDs de ficha, ou * para todas; vazio, nenhuma' },
]);

const sha256 = (texto) => crypto.createHash('sha256').update(texto, 'utf8').digest('hex');

/**
 * Os prompts versionados do repositório, com o hash de cada arquivo.
 *
 * Fim de linha normalizado ANTES do hash: o mesmo prompt num checkout Windows e
 * num Linux tem bytes diferentes e conteúdo igual — hashear os bytes crus faria a
 * ficha divergir por causa do `core.autocrlf` de quem gerou.
 */
function promptsDoRepositorio(dir = DIR_DE_PROMPTS) {
  let nomes;
  try { nomes = fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort(); } catch { return []; }
  const out = [];
  for (const nome of nomes) {
    const m = /^([a-z0-9-]+)\.(v\d+)\.md$/.exec(nome);
    if (!m) continue;
    let bruto;
    try { bruto = fs.readFileSync(path.join(dir, nome), 'utf8'); } catch { continue; }
    out.push({ id: m[1], version: m[2], sha256: sha256(bruto.replace(/\r\n/g, '\n')) });
  }
  return out;
}

/** As operações do registry, ordenadas, com o que a política decide em cada uma. */
function operacoesDe(policy) {
  return Object.keys(policy).sort().map((operation) => {
    const p = policy[operation] || {};
    const params = p.model_params || {};
    return {
      operation,
      capability: p.capability ?? null,
      model: p.model_name ?? null,
      version: p.model_version ?? null,
      maxTokens: params.max_tokens ?? null,
      // `json_schema` também é envelope JSON (S3, a narrativa); o tipo vai nomeado
      // para a ficha técnica distinguir o esquema imposto do JSON livre.
      jsonEnvelope: !!(params.response_format && ['json_object', 'json_schema'].includes(params.response_format.type)),
      responseFormat: params.response_format ? params.response_format.type : null,
      group: p.group ?? null,
      contentFiltered: !!p.filtering,
    };
  });
}

/** Os documentos do acervo, ordenados, com a proveniência de cada um. */
function acervoDe(manifest) {
  if (!manifest) return { version: null, hash: null, documents: [] };
  const documents = manifest.documents
    .map((d) => ({
      id: d.id, ref: d.ref, lang: d.lang, translation: d.translation,
      sourceUrl: d.sourceUrl, version: d.version, effectiveFrom: d.effectiveFrom,
      currencyCheckedAt: d.currencyCheckedAt,
      chunks: (d.chunks || []).length,
    }))
    .sort((a, b) => (a.id === b.id ? a.lang.localeCompare(b.lang) : a.id.localeCompare(b.id)));
  return { version: manifest.version, hash: manifest.hash, documents };
}

/**
 * A ficha. Tudo injetável para a bancada poder medir uma projeção diferente sem
 * mexer nos registries de produção.
 *
 * @returns {object} objeto tipado e determinístico
 */
function factsheet({ policy = POLICY, promptsDir = DIR_DE_PROMPTS, manifest = grounding.manifesto(), knobs = KNOBS } = {}) {
  const operations = operacoesDe(policy);
  const prompts = promptsDoRepositorio(promptsDir);
  const regulatoryLibrary = acervoDe(manifest);
  return {
    generatedFrom: {
      policyHash: sha256(canonical(operations)),
      promptsHash: sha256(canonical(prompts)),
      manifestVersion: regulatoryLibrary.version,
      manifestHash: regulatoryLibrary.hash,
    },
    hosting: HOSPEDAGEM,
    operations,
    prompts,
    redaction: {
      profile: MASKING_PROFILE,
      personalDataKeys: chavesPessoais().size,
      freeTextPatterns: PADROES_LIVRES.map((p) => p.nome).sort(),
      note: 'Pseudonimização determinística por tenant (HMAC com chave derivada do tenant) ANTES da '
        + 'inferência: o mesmo valor vira o mesmo rótulo em toda geração daquele tenant e é inútil fora dele. '
        + 'As chaves que o catálogo de vocabulário declara como dado pessoal são substituídas por identidade; '
        + 'o texto livre escrito pelo cliente passa por varredura de padrão.',
    },
    context: {
      allowlist: 'Do payload do evento entram apenas as chaves declaradas no catálogo de vocabulário do '
        + 'produto. Campo que uma porta de ingestão traga e o catálogo não declare nunca chega ao modelo.',
      maxAttributesPerFinding: CONTEXT_MAX_ATTRIBUTES,
      historyDaysPerFinding: HISTORY_DAYS,
      maxExampleRows: CONTEXT_MAX_FINDINGS,
      maxAttributesPerExampleRow: FINDING_ATTRS,
      note: 'Todo número de uma resposta vem de consulta agregada no banco. As linhas de exemplo ilustram '
        + 'e declaram o universo de onde saíram — nunca servem de base de cálculo.',
    },
    regulatoryLibrary,
    traces: RASTRO,
    limits: knobs.map((k) => ({ name: k.name, default: k.default, governs: k.governs })),
    actionBoundary: FRONTEIRA_DE_ACAO,
    scopes: ['AI.Read'],
  };
}

module.exports = { factsheet, KNOBS };
