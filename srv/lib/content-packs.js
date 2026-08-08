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

/** Só para teste: descarta o cache de leitura. */
function _resetCache() {
  cache = null;
}

module.exports = { PACKS_DIR, catalog, byId, assertValid, invalidPack, _resetCache };
