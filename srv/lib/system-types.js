'use strict';

/**
 * system-types.js — leitor do catálogo built-in de TIPOS DE SISTEMA (ADR-0027).
 *
 * Conteúdo do PRODUTO, não do tenant: vem do arquivo versionado
 * `srv/catalog/system-types.v1.json`, distribuído pelo deploy (mesmo regime
 * dos content packs — ADR-0022). Nunca lê de fonte externa.
 *
 * O contrato que este módulo protege é o do campo `availability`:
 *   `available` = existe conector implementado; o wizard pode criar a fonte.
 *   `planned`   = roadmap informativo; NUNCA vira fonte.
 * A conferência entre `available` e o registry real de conectores é
 * estrutural (`assertCatalogConsistent`) e roda na suíte: entrada `available`
 * sem conector quebra o teste em vez de virar promessa falsa no onboarding.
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

const CATALOG_PATH = path.join(__dirname, '..', 'catalog', 'system-types.v1.json');

let cached = null;

/** Lê e memoiza o catálogo (conteúdo estático — nunca muda em runtime). */
function catalog() {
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
 * @param {*} [locale]  `req.locale`; ausente/não suportado → idioma padrão
 * @returns {Array<object>}
 */
function listTypes(locale) {
  const lang = resolveLocale(locale);
  return catalog().types.map((t) => ({
    type: t.type,
    name: pickText(t.name, lang),
    description: pickText(t.description, lang),
    sources: (t.sources || []).map((s) => ({
      connectorType: s.connectorType,
      availability: s.availability,
      name: pickText(s.name, lang),
      captures: pickText(s.captures, lang),
      guide: s.guide || null,
      // Serializado: o CDS não tem tipo aberto e a receita varia por conector.
      destinationRecipe: s.destinationRecipe
        ? JSON.stringify(localizeRecipe(s.destinationRecipe, lang))
        : null,
    })),
  }));
}

/** Todos os `connectorType` marcados `available` no catálogo. */
function availableConnectorTypes() {
  const out = new Set();
  for (const t of catalog().types) {
    for (const s of t.sources || []) {
      if (s.availability === 'available') out.add(s.connectorType);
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

/** `true` se o catálogo cita o tipo e o marca `available`. */
function isAvailable(connectorType) {
  return availableConnectorTypes().includes(connectorType);
}

/**
 * Invariante estrutural do ADR-0027, conferido pela suíte (TC-F7-12).
 *
 * Devolve a lista de violações em vez de lançar: o teste mostra TODAS de uma
 * vez, e não só a primeira. Duas classes:
 *   1. catálogo promete `available` sem conector implementado — mentira ao
 *      cliente no onboarding;
 *   2. `availability` fora do vocabulário fechado — entrada ambígua.
 *
 * O caso inverso (conector implementado sem entrada `available` no catálogo)
 * NÃO é violação: um conector pode existir antes de o catálogo anunciá-lo.
 */
function assertCatalogConsistent(implementedConnectorTypes) {
  const implemented = new Set(implementedConnectorTypes);
  const violations = [];
  for (const t of catalog().types) {
    for (const s of t.sources || []) {
      if (s.availability !== 'available' && s.availability !== 'planned') {
        violations.push(`${t.type}/${s.connectorType}: availability '${s.availability}' fora de {available, planned}`);
        continue;
      }
      if (s.availability === 'available' && !implemented.has(s.connectorType)) {
        violations.push(`${t.type}/${s.connectorType}: marcado 'available' mas não há conector implementado`);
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
 * @returns {string[]}
 */
function assertCatalogTranslated() {
  const violations = [];
  for (const t of catalog().types) {
    violations.push(...translationViolations(t.name, `${t.type}.name`, { translatable: true, required: true }));
    violations.push(...translationViolations(t.description, `${t.type}.description`, { translatable: true }));
    for (const s of t.sources || []) {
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
  CATALOG_PATH,
};
