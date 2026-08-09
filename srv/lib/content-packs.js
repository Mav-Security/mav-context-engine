'use strict';

/**
 * content-packs.js — catálogo de content packs do produto.
 *
 * Packs são ARQUIVOS versionados em `srv/packs/*.json` — deliberadamente não
 * são CSV em `db/data`: seed CSV é aplicado pelo deployer em TODO container de
 * tenant, e pack é decisão do cliente (instalar é uma action, por tenant).
 *
 * Validação tudo-ou-nada: todas as regras do pack são compiladas pelo
 * avaliador ANTES de qualquer INSERT — pack quebrado não instala nada.
 *
 * Sem dependência de @sap/cds: carregável em unit direto.
 */

const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('./rule-evaluator');

const PACKS_DIR = path.join(__dirname, '..', 'packs');

/** Erro tipado (contrato snake_case — docs/api/00_Contrato_de_Erro.md). */
function invalidPack(detail) {
  const err = new Error(`content pack inválido: ${detail}`);
  err.code = 'content_pack_invalid';
  err.detail = detail;
  return err;
}

let cache = null;

/**
 * Lê e devolve o catálogo (memoizado — os arquivos são estáticos no droplet).
 * @returns {Array<object>} packs em ordem estável por packId
 */
function catalog() {
  if (cache) return cache;
  if (!fs.existsSync(PACKS_DIR)) return (cache = []);
  const files = fs.readdirSync(PACKS_DIR).filter((f) => f.endsWith('.json')).sort();
  cache = files.map((file) => {
    const raw = fs.readFileSync(path.join(PACKS_DIR, file), 'utf8');
    try {
      return JSON.parse(raw);
    } catch (e) {
      throw invalidPack(`${file}: JSON malformado (${e.message})`);
    }
  }).sort((a, b) => String(a.packId).localeCompare(String(b.packId)));
  return cache;
}

/** Pack pelo id, ou `undefined`. */
function byId(packId) {
  return catalog().find((p) => p.packId === packId);
}

/**
 * Valida o pack inteiro: metadados + TODAS as regras compiláveis.
 * Lança no primeiro problema — o call site não instala nada em caso de erro.
 * @param {object} pack
 */
function assertValid(pack) {
  if (!pack || typeof pack !== 'object') throw invalidPack('esperado objeto');
  for (const key of ['packId', 'name', 'area', 'version']) {
    if (!pack[key] || typeof pack[key] !== 'string') throw invalidPack(`'${key}' obrigatório`);
  }
  if (!Array.isArray(pack.rules) || pack.rules.length === 0) {
    throw invalidPack('pack sem regras');
  }
  const names = new Set();
  const keys = new Set();
  pack.rules.forEach((rule, i) => {
    if (!rule.name || typeof rule.name !== 'string') throw invalidPack(`regra #${i + 1} sem 'name'`);
    if (names.has(rule.name)) throw invalidPack(`nome de regra duplicado: '${rule.name}'`);
    names.add(rule.name);
    // `ruleKey` é a IDENTIDADE da regra no pack (P5): é por ela que o sync
    // reencontra a instalada. Chave ausente ou repetida faria o rename virar
    // remove+create — o estado do cliente seria perdido em silêncio.
    if (!rule.ruleKey || typeof rule.ruleKey !== 'string') throw invalidPack(`regra '${rule.name}' sem 'ruleKey'`);
    if (keys.has(rule.ruleKey)) throw invalidPack(`ruleKey duplicado: '${rule.ruleKey}'`);
    keys.add(rule.ruleKey);
    try {
      compile(rule);   // mesma compilação que a avaliação usará
    } catch (e) {
      throw invalidPack(`regra '${rule.name}': ${e.detail || e.message}`);
    }
  });
  return true;
}

// ══════════════════════════════════════════════════════════════════════════
// Ciclo de vida do conteúdo managed (ADR-0022)
// ══════════════════════════════════════════════════════════════════════════

/**
 * Dimensão CONTEÚDO de uma regra — o que pertence à MAV e é imutável no tenant.
 * Tudo que NÃO está aqui (enabled/notify/cooldownMinutes) é **estado
 * operacional do cliente** e o sync preserva.
 *
 * FONTE ÚNICA: o guard do service, o diff do sync e o teste leem desta lista.
 * Campo novo entra aqui **ou** vira estado do cliente — nunca fica implícito.
 */
const CONTENT_FIELDS = ['field', 'operator', 'value', 'criticality'];

/** `value` do catálogo pode ser array (IN_LIST) — no banco é sempre string. */
function normalizeValue(value) {
  if (value === undefined || value === null) return null;
  return Array.isArray(value) ? JSON.stringify(value) : String(value);
}

/** Extrai só a dimensão conteúdo, normalizada para comparação/escrita. */
function contentOf(rule) {
  const out = {};
  for (const f of CONTENT_FIELDS) {
    if (rule[f] === undefined) continue;
    out[f] = f === 'value' ? normalizeValue(rule[f]) : rule[f];
  }
  return out;
}

/**
 * Compara o pack do catálogo com as regras instaladas e devolve o PLANO de
 * sincronização (ADR-0022 regra 4). Função PURA — sem banco, sem cds: o teste
 * cobre a decisão inteira sem subir nada.
 *
 * Casamento por `ruleKey` (identidade estável — P5): `name` é rótulo livre, e
 * casar por ele faria todo rename no catálogo virar remove+create, resetando o
 * estado do cliente. Instalada SEM chave (anterior ao campo) casa por `name`
 * UMA vez e o plano devolve `toKey` — a migração é gravada na primeira passada
 * e da segunda em diante o casamento é sempre por chave.
 *
 * Regras `origin: USER` (cópias do cliente) **nunca** entram no plano — nem
 * para atualizar, nem para desativar; pack inteiro `origin: USER` devolve plano
 * vazio (o sync não alcança conteúdo do cliente, ADR-0022).
 *
 * @param {object} catalogPack        pack do catálogo (versão nova)
 * @param {Array<object>} installed   regras do tenant já vinculadas ao pack
 * @param {object} [installedPack]    linha de `ContentPacks` do tenant (origin)
 * @returns {{toUpdate: Array, toCreate: Array, toDeactivate: Array, toKey: Array}}
 */
function syncPlan(catalogPack, installed = [], installedPack = null) {
  assertValid(catalogPack);
  if (installedPack && installedPack.origin === 'USER') {
    return { toUpdate: [], toCreate: [], toDeactivate: [], toKey: [] };
  }

  const managed = installed.filter((r) => r.origin === 'PACK');
  const byKey = new Map(managed.filter((r) => r.ruleKey).map((r) => [r.ruleKey, r]));
  // Só as SEM chave entram no índice por nome: com chave gravada, o nome deixa
  // de ser critério (é justamente o que permite renomear sem perder o estado).
  const byName = new Map(managed.filter((r) => !r.ruleKey).map((r) => [r.name, r]));

  const toUpdate = [];
  const toCreate = [];
  const toKey = [];
  const matched = new Set();

  for (const wanted of catalogPack.rules) {
    let current = byKey.get(wanted.ruleKey);
    if (!current) {
      const legacy = byName.get(wanted.name);
      if (legacy) {
        current = legacy;
        toKey.push({ ID: legacy.ID, ruleKey: wanted.ruleKey });
      }
    }
    if (!current) {
      toCreate.push(wanted);
      continue;
    }
    matched.add(current.ID);
    const next = contentOf(wanted);
    // Só entra no plano o que MUDOU de fato — sync sem diff republicaria
    // versão idêntica a cada tick, poluindo a trilha de auditoria.
    const changed = Object.keys(next).some((f) => String(current[f] ?? '') !== String(next[f] ?? ''));
    if (changed) toUpdate.push({ ID: current.ID, name: current.name, content: next, before: contentOf(current) });
  }

  // Saiu do catálogo = não casou nem por chave nem por nome.
  const toDeactivate = managed
    .filter((r) => !matched.has(r.ID) && r.enabled !== false)
    .map((r) => ({ ID: r.ID, name: r.name }));

  return { toUpdate, toCreate, toDeactivate, toKey };
}

/**
 * Ordem editorial das regras no arquivo do pack, indexada por `ruleKey`.
 *
 * É ela que vira o `sortOrder` do vínculo na matriz gerenciada (ADR-0024): a
 * ordem do catálogo é decisão da MAV — com `firstMatchWins`, é ela que decide
 * QUEM vence. Casar por `ruleKey` (e não por posição do array instalado) é o
 * mesmo motivo do `syncPlan`: a identidade estável sobrevive a rename.
 *
 * Pack sem `rules` (a linha de `ContentPacks`, que não carrega o catálogo)
 * devolve mapa VAZIO — o chamador cai na ordem alfabética por `ruleKey`.
 *
 * @param {object} pack  pack do catálogo (ou qualquer objeto com `rules`)
 * @returns {Map<string, number>} ruleKey → índice no catálogo
 */
function catalogOrder(pack) {
  const out = new Map();
  if (!Array.isArray(pack?.rules)) return out;
  pack.rules.forEach((rule, i) => {
    if (rule?.ruleKey) out.set(rule.ruleKey, i);
  });
  return out;
}

/** Só para teste: descarta o cache de leitura. */
function _resetCache() {
  cache = null;
}

module.exports = {
  PACKS_DIR, catalog, byId, assertValid, invalidPack, _resetCache,
  CONTENT_FIELDS, contentOf, normalizeValue, syncPlan, catalogOrder,
};
