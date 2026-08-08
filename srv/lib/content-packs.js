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
  pack.rules.forEach((rule, i) => {
    if (!rule.name || typeof rule.name !== 'string') throw invalidPack(`regra #${i + 1} sem 'name'`);
    if (names.has(rule.name)) throw invalidPack(`nome de regra duplicado: '${rule.name}'`);
    names.add(rule.name);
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
 * Casamento por `name` (chave natural do pack; `assertValid` já garante nomes
 * únicos dentro do pack). Regras `origin: USER` (cópias do cliente) **nunca**
 * entram no plano — nem para atualizar, nem para desativar.
 *
 * @param {object} catalogPack        pack do catálogo (versão nova)
 * @param {Array<object>} installed   regras do tenant já vinculadas ao pack
 * @returns {{toUpdate: Array, toCreate: Array, toDeactivate: Array}}
 */
function syncPlan(catalogPack, installed = []) {
  assertValid(catalogPack);
  const managed = installed.filter((r) => r.origin === 'PACK');
  const byName = new Map(managed.map((r) => [r.name, r]));

  const toUpdate = [];
  const toCreate = [];

  for (const wanted of catalogPack.rules) {
    const current = byName.get(wanted.name);
    if (!current) {
      toCreate.push(wanted);
      continue;
    }
    const next = contentOf(wanted);
    // Só entra no plano o que MUDOU de fato — sync sem diff republicaria
    // versão idêntica a cada tick, poluindo a trilha de auditoria.
    const changed = Object.keys(next).some((f) => String(current[f] ?? '') !== String(next[f] ?? ''));
    if (changed) toUpdate.push({ ID: current.ID, name: current.name, content: next, before: contentOf(current) });
  }

  const wantedNames = new Set(catalogPack.rules.map((r) => r.name));
  const toDeactivate = managed
    .filter((r) => !wantedNames.has(r.name) && r.enabled !== false)
    .map((r) => ({ ID: r.ID, name: r.name }));

  return { toUpdate, toCreate, toDeactivate };
}

/** Só para teste: descarta o cache de leitura. */
function _resetCache() {
  cache = null;
}

module.exports = {
  PACKS_DIR, catalog, byId, assertValid, invalidPack, _resetCache,
  CONTENT_FIELDS, contentOf, normalizeValue, syncPlan,
};
