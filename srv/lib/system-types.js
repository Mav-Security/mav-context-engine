'use strict';

/**
 * system-types.js — leitor do catálogo built-in de TIPOS DE SISTEMA (ADR-0027).
 *
 * Conteúdo do PRODUTO, não do tenant: vem do arquivo versionado
 * `srv/catalog/system-types.v1.json`, distribuído pelo deploy (mesmo regime
 * dos content packs — ADR-0022). Nunca lê de fonte externa.
 *
 * O contrato que este módulo protege é o do campo `availability`, e desde o
 * catálogo v3.0.0 ele tem UM valor escrito e outro DERIVADO:
 *   `available` = **derivado** — existe descritor de adaptador para aquele
 *                 tipo de conector, e é de lá que vêm nome, o que a origem
 *                 captura, o guia e a receita de destination. O arquivo não
 *                 escreve esse valor, e a entrada de uma origem implementada
 *                 se reduz a dizer QUEM a oferece.
 *   `planned`   = escrito no arquivo; roadmap informativo; NUNCA vira fonte,
 *                 e os textos dela continuam no arquivo, que é a única sede
 *                 possível para uma origem que ainda não tem descritor.
 * A conferência é estrutural (`assertCatalogConsistent`) e roda na suíte:
 * entrada implementada que carregue texto, ou entrada sem descritor que não se
 * declare roadmap, quebra o teste em vez de virar promessa falsa no onboarding.
 *
 * IDIOMA (desde o catálogo v2.1.0): o texto humano do catálogo é servido no
 * idioma do REQUEST — `listTypes(req.locale)`. A UI traduz o que está nos
 * bundles dela e não tem como traduzir o que vem do servidor; com a tela em
 * inglês, o catálogo estampava frases em português no onboarding. Quem
 * resolve idioma e forma do campo é `i18n-content.js`; aqui só se aplica.
 * A segunda verificação estrutural (`assertCatalogTranslated`) cobra a
 * paridade dos idiomas no mesmo regime da primeira: falta de tradução quebra
 * a suíte, mas em runtime cai no português — nunca vira chave crua na tela.
 */

const fs = require('node:fs');
const path = require('node:path');
const { resolveLocale, pickText, translationViolations } = require('./i18n-content.js');

// Direto do registry, e não da fachada `srv/connectors/index.js`: aquela
// requer `pack-sync`, que requer `content-packs`, que requer ESTE módulo — o
// ciclo entregaria um objeto pela metade. Este é o único consumidor do registry
// fora de `srv/connectors/`.
const { ONBOARDING } = require('../connectors/registry.js');

const CATALOG_PATH = path.join(__dirname, '..', 'catalog', 'system-types.v1.json');

let cached = null;
let catalogoInjetado = null;
let ofertaDoProduto = ONBOARDING;

/** Lê e memoiza o catálogo (conteúdo estático — nunca muda em runtime). */
function catalog() {
  if (catalogoInjetado) return catalogoInjetado;
  if (!cached) {
    const raw = fs.readFileSync(CATALOG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    cached = Object.freeze(parsed);
  }
  return cached;
}

/** Só para teste: força releitura do arquivo. */
function _resetCache() {
  cached = null;
}

/**
 * Só para teste: substitui o que a composição carregou (`null` volta ao real).
 * Mesmo regime do `_setPacksDir` do `content-packs.js` — a costura existe para
 * o caso poder montar um catálogo que não existe na árvore.
 */
function _setOnboarding(mapa) {
  ofertaDoProduto = mapa || ONBOARDING;
}

/** Só para teste: um objeto de catálogo no lugar do arquivo (`null` volta ao arquivo). */
function _setCatalog(obj) {
  catalogoInjetado = obj || null;
  cached = null;
}

/**
 * Resolve a receita de destination para um idioma.
 *
 * Cada VALOR é resolvido individualmente porque a receita mistura duas
 * naturezas na mesma tabela: o que o cliente COPIA literalmente para a
 * destination (`Type: HTTP`, `MAV.connectorType: AUDITLOG`) e o que ele LÊ
 * como instrução ("URL da instância … da SUA subaccount"). Traduzir o
 * primeiro quebraria o cadastro; não traduzir o segundo é o defeito que
 * este módulo passou a corrigir.
 *
 * @param {object} recipe
 * @param {string} locale  locale já resolvido
 * @returns {object}
 */
function localizeRecipe(recipe, locale) {
  const out = {};
  for (const [key, value] of Object.entries(recipe)) {
    out[key] = (value && typeof value === 'object' && !Array.isArray(value))
      ? pickText(value, locale)
      : value;
  }
  return out;
}

/**
 * Todos os tipos, no shape do `SystemTypeEntry` do serviço, no idioma pedido.
 *
 * O shape devolvido é o MESMO de antes da v2.1.0 do catálogo (strings puras):
 * a localização acontece inteira aqui dentro, e nem o `service.cds` nem os
 * apps enxergam a mudança.
 *
 * DE ONDE VEM CADA ENTRADA: se o produto compôs um adaptador para aquele tipo
 * de conector, tudo o que o cliente lê vem do descritor dele e a entrada sai
 * disponível; senão, vem do próprio arquivo, que tem de se declarar roadmap.
 * O arquivo diz QUEM oferece o quê; o descritor diz o que aquilo é.
 *
 * @param {*} [locale]  `req.locale`; ausente/não suportado → idioma padrão
 * @returns {Array<object>}
 */
function listTypes(locale) {
  const lang = resolveLocale(locale);
  return catalog().types.map((t) => ({
    type: t.type,
    name: pickText(t.name, lang),
    description: pickText(t.description, lang),
    sources: (t.sources || []).map((s) => {
      const descritor = ofertaDoProduto[s.connectorType];
      const fonte = descritor
        ? { availability: 'available', name: descritor.name, captures: descritor.captures, guide: descritor.guide, destinationRecipe: descritor.destinationRecipe }
        : { availability: s.availability, name: s.name, captures: s.captures, guide: s.guide, destinationRecipe: s.destinationRecipe };
      return {
        connectorType: s.connectorType,
        availability: fonte.availability,
        name: pickText(fonte.name, lang),
        captures: pickText(fonte.captures, lang),
        guide: fonte.guide || null,
        // Serializado: o CDS não tem tipo aberto e a receita varia por conector.
        destinationRecipe: fonte.destinationRecipe
          ? JSON.stringify(localizeRecipe(fonte.destinationRecipe, lang))
          : null,
      };
    }),
  }));
}

/**
 * Os `connectorType` que o catálogo OFERECE e o produto COMPÔS, na ordem do
 * catálogo.
 *
 * As duas condições continuam necessárias, como antes: adaptador que o
 * catálogo não cita não é ofertado a ninguém, e entrada citada sem adaptador
 * não passa a existir por estar escrita.
 */
function availableConnectorTypes() {
  const out = new Set();
  for (const t of catalog().types) {
    for (const s of t.sources || []) {
      if (ofertaDoProduto[s.connectorType]) out.add(s.connectorType);
    }
  }
  return [...out];
}

/** Todos os `connectorType` citados, em qualquer estado. */
function knownConnectorTypes() {
  const out = new Set();
  for (const t of catalog().types) {
    for (const s of t.sources || []) out.add(s.connectorType);
  }
  return [...out];
}

/** `true` se o catálogo cita o tipo e o produto compôs o adaptador dele. */
function isAvailable(connectorType) {
  return availableConnectorTypes().includes(connectorType);
}

/**
 * Campos que uma entrada de origem IMPLEMENTADA não pode carregar — a sede
 * deles é o descritor do adaptador, e ter as duas é como uma passa a mentir.
 */
const TEXTOS_DO_DESCRITOR = Object.freeze(['availability', 'name', 'captures', 'guide', 'destinationRecipe', '_setup']);

/**
 * Invariante estrutural do ADR-0027, conferido pela suíte (TC-F7-12).
 *
 * Devolve a lista de violações em vez de lançar: o teste mostra TODAS de uma
 * vez, e não só a primeira. Três classes, desde o catálogo v3.0.0:
 *   1. entrada de origem implementada que carrega texto ou disponibilidade —
 *      duas sedes para a mesma frase, e é a divergência entre elas que aparece
 *      na tela de um cliente;
 *   2. entrada sem adaptador que também não se declara roadmap — promessa sem
 *      conector, que é o que o wizard ofereceria como clicável;
 *   3. disponibilidade escrita com qualquer valor — o único que o arquivo
 *      escreve é o roadmap; o outro é derivado da composição.
 *
 * O caso inverso (adaptador composto sem entrada no catálogo) continua NÃO
 * sendo violação: uma origem pode existir antes de o catálogo anunciá-la.
 *
 * A assinatura não muda, e `[]` continua acusando: com nenhum adaptador
 * implementado, toda entrada de origem implementada vira promessa sem conector.
 */
function assertCatalogConsistent(implementedConnectorTypes) {
  const implemented = new Set(implementedConnectorTypes);
  const violations = [];
  for (const t of catalog().types) {
    for (const s of t.sources || []) {
      const at = `${t.type}/${s.connectorType}`;
      if (implemented.has(s.connectorType)) {
        for (const chave of TEXTOS_DO_DESCRITOR) {
          if (s[chave] !== undefined) {
            violations.push(`${at}: entrada implementada carrega '${chave}' — texto e disponibilidade vêm do descritor do adaptador (duas sedes)`);
          }
        }
        continue;
      }
      if (s.availability === undefined) {
        violations.push(`${at}: sem descritor de adaptador e sem 'availability: planned' — promessa sem conector`);
        continue;
      }
      if (s.availability !== 'planned') {
        violations.push(`${at}: availability '${s.availability}' fora de {planned} — a disponibilidade é derivada, nunca escrita`);
      }
    }
  }
  return violations;
}

/**
 * Invariante de TRADUÇÃO do catálogo, conferido pela suíte (TC-F7-13).
 *
 * Irmão do `assertCatalogConsistent` e pela mesma razão: o catálogo cresce
 * com o produto (fonte nova entra sempre), e quem escreve conteúdo escreve em
 * português. Sem esta asserção, a fonte nova nasceria monolíngue e o defeito
 * só apareceria na tela de um cliente que escolheu inglês — que é como ele foi
 * descoberto em 2026-08-10.
 *
 * Devolve a lista de violações em vez de lançar (a suíte mostra todas):
 *   1. campo que o cliente LÊ (`name`, `description`, `captures`) em string
 *      crua — a forma `{ pt, en }` é exigida por ESTRUTURA, não por heurística
 *      de "isto parece português" (que não pega "Outro sistema");
 *   2. campo traduzível sem um dos locales da allowlist;
 *   3. valor de receita em string crua que está, na verdade, em português;
 *   4. locale fora da allowlist (texto que ninguém resolve).
 *
 * `name` custa a duplicata "Audit Log API" nos dois idiomas. É o preço de não
 * ter um julgamento de "isto é nome próprio?" no caminho de quem acrescenta
 * uma fonte — e é o julgamento que erra.
 *
 * O que este invariante NÃO cobre: se a tradução está CORRETA. Isso é revisão
 * humana — aqui só se garante que ela existe.
 *
 * O que ele deixou de cobrir desde o catálogo v3.0.0: os textos de uma origem
 * implementada, que não estão mais aqui. Quem os cobra, no mesmo regime e com
 * a mesma função de conferência, é a composição dos adaptadores — e mais cedo,
 * porque ela recusa antes de o serviço subir.
 *
 * @returns {string[]}
 */
function assertCatalogTranslated() {
  const violations = [];
  for (const t of catalog().types) {
    violations.push(...translationViolations(t.name, `${t.type}.name`, { translatable: true, required: true }));
    violations.push(...translationViolations(t.description, `${t.type}.description`, { translatable: true }));
    for (const s of t.sources || []) {
      if (ofertaDoProduto[s.connectorType]) continue;
      const at = `${t.type}/${s.connectorType}`;
      violations.push(...translationViolations(s.name, `${at}.name`, { translatable: true, required: true }));
      violations.push(...translationViolations(s.captures, `${at}.captures`, { translatable: true }));
      for (const [key, value] of Object.entries(s.destinationRecipe || {})) {
        violations.push(...translationViolations(value, `${at}.destinationRecipe.${key}`));
      }
    }
  }
  return violations;
}

module.exports = {
  catalog,
  listTypes,
  availableConnectorTypes,
  knownConnectorTypes,
  isAvailable,
  assertCatalogConsistent,
  assertCatalogTranslated,
  _resetCache,
  _setOnboarding,
  _setCatalog,
  CATALOG_PATH,
};
