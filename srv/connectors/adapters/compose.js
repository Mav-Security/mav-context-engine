'use strict';

/**
 * compose.js — o contrato do descritor de adaptador e a composição dos
 * registros que o resto do produto consome.
 *
 * ── O QUE ESTE MÓDULO EXISTE PARA IMPEDIR ───────────────────────────────────
 * Até aqui uma origem de eventos vivia em cinco listas literais espalhadas
 * (leitores, mappers, vocabulários, provas de credencial, contrato da porta
 * push) e a completude dependia de editar as cinco no mesmo commit. Quatro
 * testes de paridade comparavam NOMES — o que pega a lista esquecida, mas não
 * pega o descritor incompleto, a categoria com dois donos nem a mesma chave
 * descrita de dois jeitos.
 *
 * Aqui a extensão é UM objeto por origem, e a composição recusa antes de
 * qualquer consumidor existir. A recusa vem com TODAS as violações de uma vez
 * — mesma escolha do `assertCatalogConsistent`: quem está consertando um
 * descritor quer a lista inteira, não a primeira linha errada.
 *
 * O contrato cobre quatro coisas: transporte e regime, normalização, a
 * NATUREZA e o alcance de cada chave do vocabulário, e o texto que o
 * assistente de onboarding mostra. As duas últimas são o que esta versão
 * acrescenta, e a razão é a mesma nos dois casos — enquanto viviam fora do
 * descritor, cada origem nova exigia editar um lugar central, e a divergência
 * entre as duas sedes só aparecia na tela de um cliente.
 *
 * ── O QUE NÃO ESTÁ AQUI ─────────────────────────────────────────────────────
 * Ordem. A composição preserva a ordem em que recebe os descritores, e quem a
 * decide é o índice gerado (por `since` — a data em que a origem entrou no
 * produto). Ordenar aqui por nome mudaria silenciosamente a ordem do catálogo
 * de atributos que a API publica.
 */

const { translationViolations } = require('../../lib/i18n-content');

/** Versão do contrato de adaptador que este produto compõe. */
const CONTRACT_VERSION = 1;

const RE_IDENTITY = /^[A-Z][A-Z0-9_]{1,29}$/;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Natureza SEMÂNTICA do valor que o mapper emite.
 *
 * Todo valor viaja como texto hoje; esta lista diz como lê-lo, e é o que
 * orienta o operador e o exemplo na autoria de regra. Não muda a avaliação.
 */
const TIPOS = Object.freeze(['text', 'identifier', 'boolean', 'json', 'timestamp', 'number']);

/**
 * Em todo registro da origem, ou só em alguns.
 *
 * Quem decide é o `pick`, não o corpus: um campo que aparece em todos os
 * registros medidos continua sendo o segundo caso se o `pick` admite ausência.
 */
const PRESENCAS = Object.freeze(['always', 'conditional']);

/** Domínio fechado do valor lógico — o avaliador compara TEXTO. */
const VALORES_BOOLEANOS = Object.freeze(['true', 'false']);

/**
 * Metadados que a MESMA chave tem de declarar iguais em todo adaptador.
 *
 * `eventType`, `category` e `actorId` existem no vocabulário de toda porta. O
 * catálogo publica UMA entrada por chave; com descrições divergentes, uma
 * delas seria texto que nunca chega à API, e nada impediria a mesma chave de
 * passar a significar coisas diferentes em portas diferentes. A natureza do
 * valor entra aqui pela mesma razão — uma chave, uma leitura. O quanto a chave
 * aparece NÃO entra: isso é de cada origem, e duas podem divergir legitimamente.
 */
const METADADOS_COMPARTILHADOS = Object.freeze(['label', 'description', 'example', 'type', 'personalData', 'values']);

/** Recusa da composição. `violations` traz todas; a mensagem, todas legíveis. */
class AdapterCompositionError extends Error {
  constructor(violations) {
    super(`composição de adaptadores inválida — ${violations.length} violação(ões):\n  - ${violations.join('\n  - ')}`);
    this.name = 'AdapterCompositionError';
    this.code = 'ADAPTER_COMPOSITION_INVALID';
    this.violations = violations;
  }
}

/**
 * Prova sem chamada do regime push.
 *
 * Não há o que sondar: neste regime o produto não conecta em lugar nenhum — é
 * o broker do assinante que entrega no webhook. Chamar o Event Mesh daqui para
 * "testar" seria a requisição de saída que o P12/TC-CTX-23 proíbe, e não
 * provaria nada sobre a entrega, que depende da subscription configurada do
 * lado do cliente. A entrada existe para a camada 2 da verificação de
 * destination não recusar o tipo como indisponível, e é UMA para todos: quem
 * traz uma porta push não escreve prova nenhuma.
 */
async function provaDePortaQueRecebe() { /* no-op deliberado */ }

/**
 * Violações de UM descritor, isoladamente. Nunca lança — quem lança é
 * `compose`, depois de juntar as de todos.
 *
 * @param {object} d descritor (`adapter.js`)
 * @param {string} dir nome do diretório onde ele vive
 * @returns {string[]}
 */
function violacoesDoDescritor(d, dir) {
  const v = [];
  const at = `${dir}/adapter.js`;
  if (!d || typeof d !== 'object') return [`${at}: descritor não é um objeto`];

  if (typeof d.identity !== 'string' || !RE_IDENTITY.test(d.identity)) {
    v.push(`${at}: identity ${JSON.stringify(d.identity)} fora do padrão ${RE_IDENTITY}`);
  } else if (d.identity !== dir) {
    v.push(`${at}: identity '${d.identity}' diferente do diretório '${dir}'`);
  }
  if (d.contract !== CONTRACT_VERSION) {
    v.push(`${at}: contract ${JSON.stringify(d.contract)} — este produto compõe o contrato ${CONTRACT_VERSION}`);
  }
  if (typeof d.since !== 'string' || !RE_DATA.test(d.since)) {
    v.push(`${at}: since ${JSON.stringify(d.since)} não é data ISO (AAAA-MM-DD)`);
  }

  if (d.regime === 'pull') {
    if (!d.reader || typeof d.reader.readWindow !== 'function') v.push(`${at}: regime pull sem reader.readWindow`);
    if (typeof d.probe !== 'function') v.push(`${at}: regime pull sem probe`);
    if (d.push) v.push(`${at}: regime pull com contrato de porta que recebe`);
  } else if (d.regime === 'push') {
    if (!d.push || !(d.push.sourcePattern instanceof RegExp)) v.push(`${at}: regime push sem push.sourcePattern (RegExp)`);
    if (!d.push || !Number.isInteger(d.push.maxBatch) || d.push.maxBatch <= 0) v.push(`${at}: regime push sem push.maxBatch inteiro > 0`);
    if (d.reader) v.push(`${at}: regime push com reader — neste regime o produto não conecta`);
    if (d.probe) v.push(`${at}: regime push com probe — a prova sem chamada é do compositor`);
  } else {
    v.push(`${at}: regime ${JSON.stringify(d.regime)} fora de {pull, push}`);
  }

  const n = d.normalize;
  if (!n || typeof n.map !== 'function') {
    v.push(`${at}: normalize.map ausente`);
  }
  if (!n || !Array.isArray(n.fields) || n.fields.length === 0) {
    v.push(`${at}: normalize.fields ausente ou vazio`);
  } else {
    for (const f of n.fields) {
      const fat = `${at} campo ${JSON.stringify(f && f.key)}`;
      if (!f || typeof f.key !== 'string' || !f.key) { v.push(`${fat}: key ausente`); continue; }
      if (f.key.includes('.')) v.push(`${fat}: key com ponto — o avaliador lê chave plana`);
      if (typeof f.pick !== 'function') v.push(`${fat}: pick ausente`);
      v.push(...translationViolations(f.label, `${fat}.label`, { translatable: true, required: true }));
      v.push(...translationViolations(f.description, `${fat}.description`, { translatable: true, required: true }));
      if (!TIPOS.includes(f.type)) v.push(`${fat}: type ${JSON.stringify(f.type)} fora de {${TIPOS.join(', ')}}`);
      if (!PRESENCAS.includes(f.presence)) v.push(`${fat}: presence ${JSON.stringify(f.presence)} fora de {${PRESENCAS.join(', ')}}`);
      if (f.type === 'boolean' && JSON.stringify(f.values) !== JSON.stringify(VALORES_BOOLEANOS)) {
        v.push(`${fat}: type boolean exige values ${JSON.stringify(VALORES_BOOLEANOS)} — o avaliador compara texto`);
      }
      if (f.when !== undefined) {
        const cats = f.when && Array.isArray(f.when.category) ? f.when.category : null;
        if (!cats || cats.length === 0 || cats.some((c) => typeof c !== 'string')) {
          v.push(`${fat}: when.category ausente ou vazio — a condição por categoria lista as categorias`);
        } else {
          if (f.presence === 'always') {
            v.push(`${fat}: presence always com when — chave emitida em todo registro não depende de categoria`);
          }
          for (const c of cats) {
            if (!n.categories || !Object.prototype.hasOwnProperty.call(n.categories, c)) {
              v.push(`${fat}: when.category '${c}' não é categoria deste adaptador`);
            }
          }
        }
      }
    }
  }
  if (!n || !n.categories || typeof n.categories !== 'object') {
    v.push(`${at}: normalize.categories ausente`);
  } else {
    for (const [cat, spec] of Object.entries(n.categories)) {
      if (!spec || !Array.isArray(spec.types) || typeof spec.fallback !== 'string') {
        v.push(`${at}: categoria '${cat}' sem types[] ou sem fallback`);
      }
    }
  }
  v.push(...violacoesDoOnboarding(d.onboarding, at, d.regime, d.identity));
  return v;
}

/**
 * Violações do bloco que o assistente de onboarding mostra.
 *
 * O texto de uma origem implementada vive no descritor, e o catálogo de tipos
 * só diz QUEM a oferece — duas sedes para a mesma frase é como uma delas passa
 * a mentir sem ninguém ver. Por isso a conferência do texto acontece aqui, na
 * composição, e não no leitor do catálogo.
 *
 * @param {object} o bloco declarado
 * @param {string} at prefixo da mensagem
 * @param {string} regime `pull` ou `push` (fora disso, V2 já acusou)
 * @param {string} identity identidade declarada
 * @returns {string[]}
 */
function violacoesDoOnboarding(o, at, regime, identity) {
  const v = [];
  if (!o || typeof o !== 'object' || Array.isArray(o)) {
    return [`${at}: onboarding ausente — o assistente mostra o que o descritor declara`];
  }
  v.push(...translationViolations(o.name, `${at}.onboarding.name`, { translatable: true, required: true }));
  v.push(...translationViolations(o.captures, `${at}.onboarding.captures`, { translatable: true, required: true }));
  if (typeof o.guide !== 'string' || !o.guide.startsWith('https://')) {
    v.push(`${at}.onboarding.guide: ${JSON.stringify(o.guide)} — o guia oficial é uma URL https://`);
  }
  if (o.setup !== undefined) {
    v.push(...translationViolations(o.setup, `${at}.onboarding.setup`, { translatable: true, required: true }));
  }

  // Quem RECEBE não tem destination a cadastrar: cobrar uma obrigaria o
  // catálogo a inventar um cadastro que não existe.
  if (regime === 'push') {
    if (o.destinationRecipe !== null) {
      v.push(`${at}.onboarding.destinationRecipe: regime push não conecta em lugar nenhum — a receita é null`);
    }
    return v;
  }

  const r = o.destinationRecipe;
  if (!r || typeof r !== 'object' || Array.isArray(r)) {
    v.push(`${at}.onboarding.destinationRecipe: regime pull exige a receita da destination`);
    return v;
  }
  if (r['MAV.connectorType'] !== identity) {
    v.push(`${at}.onboarding.destinationRecipe['MAV.connectorType']: ${JSON.stringify(r['MAV.connectorType'])} — tem de ser a identidade da origem`);
  }
  for (const chave of ['URL', '_hint']) {
    if (r[chave] === undefined) v.push(`${at}.onboarding.destinationRecipe.${chave}: ausente`);
  }
  // Valor que o cliente COPIA é literal e fica como está; valor que ele LÊ é
  // instrução e tem de existir nos dois idiomas.
  for (const [chave, valor] of Object.entries(r)) {
    const instrucao = chave === 'URL' || chave === '_hint';
    v.push(...translationViolations(valor, `${at}.onboarding.destinationRecipe.${chave}`, instrucao ? { translatable: true, required: true } : undefined));
  }
  return v;
}

/**
 * Compõe os registros derivados, NA ORDEM RECEBIDA.
 *
 * @param {Array<{descriptor: object, dir: string}>} entradas
 * @returns {{identities: string[], adapters: object, READERS: object, PUSH_TYPES: object,
 *            PROBES: object, MAPPERS: object, FIELD_LISTS: object, CANONICAL_TABLE: object,
 *            ONBOARDING: object, producersOf: (key: string) => Array<object>}}
 * @throws AdapterCompositionError com TODAS as violações encontradas
 */
function compose(entradas) {
  const violations = [];

  // Piso anti-vacuidade: composição vazia não é "produto sem origens", é
  // descoberta quebrada. Sem isto, um índice com `adapters: []` subiria o
  // serviço com catálogo de atributos vazio, `IMPLEMENTED_CONNECTOR_TYPES`
  // vazia e toda ingestão recusando por `ingest_unknown_connector` — tudo em
  // silêncio, porque nenhuma projeção reclama de estar vazia.
  if (!Array.isArray(entradas) || entradas.length === 0) {
    throw new AdapterCompositionError(['nenhum adaptador a compor — o produto não existe sem pelo menos uma origem de eventos']);
  }

  for (const { descriptor, dir } of entradas) violations.push(...violacoesDoDescritor(descriptor, dir));

  // Regras ENTRE descritores — nenhuma delas é visível olhando um só.
  const donos = new Map();
  const donosDeCategoria = new Map();
  const primeiraDeclaracao = new Map();
  for (const { descriptor: d, dir } of entradas) {
    if (!d || typeof d.identity !== 'string') continue;
    if (donos.has(d.identity)) {
      violations.push(`identidade '${d.identity}' declarada em ${donos.get(d.identity)}/ e em ${dir}/ — a identidade é única na composição`);
    } else {
      donos.set(d.identity, dir);
    }
    const n = d.normalize || {};
    for (const cat of Object.keys(n.categories || {})) {
      if (donosDeCategoria.has(cat)) {
        violations.push(`categoria '${cat}' declarada por ${donosDeCategoria.get(cat)} e por ${d.identity} — uma categoria tem um dono`);
      } else {
        donosDeCategoria.set(cat, d.identity);
      }
    }
    for (const f of Array.isArray(n.fields) ? n.fields : []) {
      if (!f || typeof f.key !== 'string') continue;
      const anterior = primeiraDeclaracao.get(f.key);
      if (!anterior) { primeiraDeclaracao.set(f.key, { campo: f, id: d.identity }); continue; }
      for (const m of METADADOS_COMPARTILHADOS) {
        if (JSON.stringify(f[m]) !== JSON.stringify(anterior.campo[m])) {
          violations.push(`chave '${f.key}' diverge em '${m}' entre ${anterior.id} e ${d.identity} — mesma chave, mesmo significado`);
        }
      }
    }
  }

  if (violations.length) throw new AdapterCompositionError(violations);

  const out = {
    identities: [], adapters: {}, READERS: {}, PUSH_TYPES: {},
    PROBES: {}, MAPPERS: {}, FIELD_LISTS: {}, CANONICAL_TABLE: {}, ONBOARDING: {},
  };
  for (const { descriptor: d } of entradas) {
    out.identities.push(d.identity);
    out.adapters[d.identity] = d;
    if (d.regime === 'pull') {
      out.READERS[d.identity] = d.reader;
      out.PROBES[d.identity] = d.probe;
    } else {
      out.PUSH_TYPES[d.identity] = d.push;
      out.PROBES[d.identity] = provaDePortaQueRecebe;
    }
    out.MAPPERS[d.identity] = d.normalize.map;
    out.FIELD_LISTS[d.identity] = d.normalize.fields;
    Object.assign(out.CANONICAL_TABLE, d.normalize.categories);
    out.ONBOARDING[d.identity] = d.onboarding;
  }

  /**
   * Quem emite uma chave, com que presença e — quando ela depende da categoria
   * do registro — de quais, na ordem da composição.
   *
   * É o que o catálogo de atributos publica por entrada, e o que permite à
   * autoria filtrar por origem sem manter lista própria. A lista nunca sai
   * vazia: chave sem dono não existe no catálogo.
   */
  out.producersOf = (key) => out.identities
    .filter((id) => out.FIELD_LISTS[id].some((f) => f.key === key))
    .map((id) => {
      const f = out.FIELD_LISTS[id].find((x) => x.key === key);
      return { connectorType: id, presence: f.presence, categories: f.when ? [...f.when.category] : [] };
    });

  for (const k of Object.keys(out)) Object.freeze(out[k]);
  return Object.freeze(out);
}

module.exports = { compose, AdapterCompositionError, CONTRACT_VERSION };
