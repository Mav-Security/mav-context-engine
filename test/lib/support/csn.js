'use strict';

// Carga ÚNICA do modelo compilado para os guards dirigidos pelo CSN.
//
// POR QUE ESTE ARQUIVO NÃO SE CHAMA `test-*.js`
// ---------------------------------------------
// O runner descobre `test/**/test-*.js` (scripts/run-all-tests.js:53-69) e roda
// CADA arquivo casado como suíte independente. Um helper com esse nome viraria
// uma "suíte" que não testa nada e passaria por vacuidade, poluindo a contagem.
// O nome fora do padrão é o que o mantém invisível para a descoberta.
//
// POR QUE CSN E NÃO REGEX SOBRE O `.cds`
// --------------------------------------
// A anotação que interessa pode chegar por `annotate … with`, por herança de
// aspecto ou por projeção — nenhuma dessas formas é visível num grep do fonte, e
// um regex casa comentário. O modelo compilado é a verdade que o runtime usa,
// então é nele que o guard pergunta (PLAN_CTX_GUARDS_COBERTURA §3.1, opção A).
//
// CONTRATO: exige `@sap/cds` instalado. Quem não o tiver deve SKIPar com 42 —
// ausência de dependência é condição de AMBIENTE, nunca defeito (testing.md §2).

const path = require('node:path');

/** Raiz do repositório — este arquivo vive em `test/lib/support/`. */
const ROOT = path.resolve(__dirname, '../../..');

let _model = null;

/** @returns {object|null} o módulo cds, ou null se não instalado. */
function tryRequireCds() {
  try { return require('@sap/cds'); } catch { return null; }
}

/**
 * Chamar no TOPO da suíte, antes de qualquer carga: sem `@sap/cds`, imprime o
 * motivo no formato que o runner lê (`SKIP: <motivo>`) e sai com 42.
 */
function skipWithoutCds() {
  if (!tryRequireCds()) {
    console.log('SKIP: @sap/cds não instalado — os guards dirigidos pelo CSN exigem o compilador');
    process.exit(42);
  }
}

/**
 * Modelo compilado e linkado, cacheado por processo (a compilação é o custo
 * dominante da suíte; três checkers a compartilham).
 *
 * @returns {Promise<object>} CSN linkado
 */
async function loadModel() {
  if (_model) return _model;
  const cds = require('@sap/cds');
  _model = cds.linked(await cds.load('*', { root: ROOT }));
  return _model;
}

/**
 * Entidades EXPOSTAS por um serviço (as projeções), corpus do C1.
 *
 * @param {object} m modelo linkado
 * @param {string} [service]
 * @returns {object[]}
 */
function serviceEntities(m, service = 'MainService') {
  return Object.values(m.definitions)
    .filter((d) => d.kind === 'entity' && d.name.startsWith(service + '.'));
}

/**
 * Actions e functions do serviço, corpus do C2.
 *
 * O CSN do cds 10 expõe as MESMAS operações em DUAS formas simultâneas
 * (medido em 2026-08-17 sobre este modelo: 19 defs top-level `kind:'action'|
 * 'function'` com nome `MainService.<op>` **e** as mesmas 19 aninhadas em
 * `definitions.MainService.actions`). Ler só uma forma é apostar num shape que
 * varia entre versões; somar as duas sem deduplicar contaria cada operação
 * duas vezes e inflaria o piso de anti-vacuidade — que então passaria a valer
 * metade do que promete. Daí a união COM dedup por nome.
 *
 * @param {object} m modelo linkado
 * @param {string} [service]
 * @returns {object[]}
 */
function serviceOperations(m, service = 'MainService') {
  const top = Object.values(m.definitions).filter((d) =>
    (d.kind === 'action' || d.kind === 'function') && d.name.startsWith(service + '.'));
  const svc = m.definitions[service];
  const nested = svc && svc.actions
    ? Object.entries(svc.actions).map(([n, d]) => ({ name: `${service}.${n}`, ...d }))
    : [];
  const seen = new Set(top.map((d) => d.name));
  return top.concat(nested.filter((d) => !seen.has(d.name)));
}

/**
 * Entidades do MODELO DE DADOS (`mav.context.*`), corpus do C4.
 *
 * Deliberadamente NÃO são as projeções: a anotação propaga para a projeção do
 * serviço (contaria em dobro), e só o corpus de `db/` enxerga a entidade que
 * NÃO é exposta — exatamente onde uma anotação inerte se esconderia.
 *
 * @param {object} m modelo linkado
 * @param {string} [ns]
 * @returns {object[]}
 */
function dbEntities(m, ns = 'mav.context.') {
  return Object.values(m.definitions)
    .filter((d) => d.kind === 'entity' && d.name.startsWith(ns));
}

/** Papéis válidos, lidos do `xs-security.json` — nunca duplicados à mão. */
function declaredRoles() {
  const xs = require(path.join(ROOT, 'xs-security.json'));
  return (xs['role-templates'] || []).map((r) => r.name);
}

/**
 * Os ESCOPOS declarados, sem o prefixo `$XSAPPNAME.`.
 *
 * O `@requires` do CAP aceita as duas coisas — role template e escopo — e o
 * produto usa as duas: o `MainService` gateia por papel (`Viewer`/`Admin`/
 * `TenantAdmin`) e o `AiAssistService` por escopo (`AI.Read`, que existe só em
 * `scopes` e nunca foi role template). Uma checagem que conhecesse apenas
 * `role-templates` acusaria o `/ai` de citar papel fantasma — e a "correção"
 * seria inventar um role template que o produto não quer.
 *
 * @returns {string[]}
 */
function declaredScopes() {
  const xs = require(path.join(ROOT, 'xs-security.json'));
  return (xs.scopes || []).map((s) => String(s.name).replace(/^\$XSAPPNAME\./, ''));
}

module.exports = {
  ROOT, skipWithoutCds, loadModel, serviceEntities, serviceOperations, dbEntities,
  declaredRoles, declaredScopes,
};
