'use strict';

/**
 * messages.js — camada de bundle do contrato de erro (§4-§5) sobre o mapa
 * embutido de `errors.js`.
 *
 * **LAZY por lição paga na referência** (o `service-messages.js` do Sentinel,
 * lido e NÃO copiado — P1; o caminho não é citado de propósito, para o grep
 * anti-import cross-repo do checklist continuar valendo 0): o bundle é
 * resolvido na PRIMEIRA mensagem, nunca no `require`. Resolver no topo faria todo módulo importador herdar dependência
 * de boot do CAP e quebraria o harness de unit test — que é justamente onde
 * `errors.js` precisa continuar carregável com `require` direto, sem
 * `npm install` e sem servidor (P3/P4).
 *
 * Ordem de resolução (§3.1 do PLAN):
 *   bundle[locale][chave] → bundle[base][chave] → (chamador) MESSAGES[chave] → chave crua
 *
 * Falha de leitura dos arquivos é CONTIDA: `bundles()` devolve `null` e todo
 * código volta a sair em pt do mapa embutido. Fragmento `detail_*` não está no
 * mapa, então degrada para a chave crua — falha VISÍVEL, decidida no §3.1.
 *
 * Locale: `cds.context.locale`, com `require('@sap/cds')` tardio em try/catch.
 * A equivalência com `req.locale` foi MEDIDA na ETAPA 0.2 (probe do GATE,
 * 2026-08-16): pt-BR→pt, en→en, ja-JP→ja e header ausente→en, com
 * `cds.context.locale === req.locale` nos quatro casos.
 */

const fs = require('node:fs');
const path = require('node:path');
const { resolveLocale } = require('./i18n-content');

const I18N_DIR = path.join(__dirname, '..', '..', '_i18n');
const FILES = { base: 'messages.properties', pt: 'messages_pt.properties', en: 'messages_en.properties' };

/** Parser mínimo de .properties: `chave=valor`, `#`/`!` comentam, UTF-8. */
function parseProperties(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('!')) continue;
    const eq = t.indexOf('=');
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return out;
}

let _bundles; // undefined = ainda não carregado; null = falha (fallback: mapa embutido)
function bundles() {
  if (_bundles === undefined) {
    try {
      const carregado = {};
      for (const [tag, file] of Object.entries(FILES)) {
        carregado[tag] = parseProperties(fs.readFileSync(path.join(I18N_DIR, file), 'utf8'));
      }
      _bundles = carregado;   // só publica o cache com os 3 arquivos lidos
    } catch { _bundles = null; }
  }
  return _bundles;
}

/** Locale da request corrente. Fora do CAP (unit test, worker) → undefined → pt. */
let _cds; // cache do require tardio
function currentLocale() {
  if (_cds === undefined) { try { _cds = require('@sap/cds'); } catch { _cds = null; } }
  return _cds?.context?.locale;
}

/**
 * Template do bundle para a chave, no locale efetivo; `undefined` se não há
 * (o chamador decide o fallback).
 */
function resolveTemplate(key, localeOverride) {
  const b = bundles();
  if (!b) return undefined;
  const locale = resolveLocale(localeOverride !== undefined ? localeOverride : currentLocale());
  const hit = b[locale] && b[locale][key];
  return hit !== undefined ? hit : (b.base ? b.base[key] : undefined);
}

/** Só para testes: derruba os caches (bundle e cds). */
function _resetForTests() { _bundles = undefined; _cds = undefined; }

module.exports = { resolveTemplate, currentLocale, parseProperties, _resetForTests, I18N_DIR, FILES };
