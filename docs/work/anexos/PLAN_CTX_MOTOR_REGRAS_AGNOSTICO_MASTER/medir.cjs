'use strict';

// Instrumento desta análise: lê os dois checkouts e grava somente os anexos.
// Não é importador de produção nem teste de equivalência integral do catálogo.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const ctxRoot = path.resolve(__dirname, '../../../..');
const sentinelRoot = path.resolve(ctxRoot, '../sentinel');
const catalogRoot = path.join(sentinelRoot, 'docs/rule-classifier/rules-catalog');
const { compile } = require(path.join(ctxRoot, 'srv/lib/rule-evaluator'));
const { normalize, FIELD_LISTS } = require(path.join(ctxRoot, 'srv/connectors/normalize'));
const { catalogFields } = require(path.join(ctxRoot, 'srv/lib/rule-attributes'));
const { enrichRecord } = require(path.join(sentinelRoot, 'srv/lib/record-preprocess'));
const { evaluateWhen } = require(path.join(sentinelRoot, 'srv/lib/rule-evaluator'));
const knownKeys = catalogFields().map(f => f.key);
const connectors = ['AUDITLOG', 'CF_EVENTS', 'IAS_CHANGELOG', 'CPI', 'S4_PRIVATE'];
// Renomeações candidatas. Aceitação estrutural NÃO prova equivalência semântica.
const mapping = {
  user: 'actorId', crudTypeResolved: 'crudType', successResolved: 'success',
  'message.object.type': 'objectType', 'message.object.id.loggedBy': 'loggedBy',
  'message.object.id.operationType': 'operationType', 'message.object.id.entity': 'objectEntity',
  'message.object.id.onBehalfOf': 'onBehalfOf', 'message.object.id.user_id': 'targetUserId',
  'message.object.id.type': 'objectIdType', 'message.status': 'objectStatus',
  'message.attributes': 'attributes', 'message.data': 'secData',
  'secEvent.eventType': 'eventName', 'secEvent.principalRef': 'principalRef',
  'data.level': 'secLevel', 'data.origin': 'secOrigin',
  'actor.guid': 'actorGuid', 'actor.type': 'actorType', 'actor.name': 'actorName',
  'target.guid': 'targetGuid', 'target.type': 'targetType', 'target.name': 'targetName',
  'space.guid': 'spaceGuid', 'organization.guid': 'orgGuid',
};
const rename = f => mapping[f] || f;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const visit = (node, fn) => {
  if (!node || typeof node !== 'object') return;
  fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(v => visit(v, fn));
    else if (value && typeof value === 'object') visit(value, fn);
  }
};
function translate(def) {
  const out = JSON.parse(JSON.stringify(def));
  visit(out.when, node => {
    if (node.field) node.field = rename(node.field);
    if (node.valueField) node.valueField = rename(node.valueField);
  });
  if (out.aggregate) {
    out.aggregate.groupBy = out.aggregate.groupBy?.map(rename);
    if (out.aggregate.distinctField) out.aggregate.distinctField = rename(out.aggregate.distinctField);
  }
  return out;
}
function compilation(def) {
  try { compile(def, { knownKeys }); return 'ok'; }
  catch (e) { return e.message; }
}
const parsed = [], invalidJson = [], inputHashes = {};
const files = walk(catalogRoot).filter(f => connectors.includes(path.basename(f, '.md')));
const relative = f => path.relative(catalogRoot, f).replaceAll('\\', '/');
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  inputHashes[relative(file)] = crypto.createHash('sha256').update(content).digest('hex');
  const connector = path.basename(file, '.md');
  for (const [i, match] of [...content.matchAll(/```json\s*\r?\n([\s\S]*?)```/g)].entries()) {
    let obj;
    try { obj = JSON.parse(match[1]); }
    catch (e) { invalidJson.push({ file: relative(file), block: i + 1, error: e.message }); continue; }
    const def = obj.when ? obj : obj.ruleDefinition?.when ? obj.ruleDefinition : null;
    if (!def) continue; // Exclui payloads, parâmetros e exemplos sem definição when.
    const fields = new Set();
    visit(def.when, node => {
      if (node.field) fields.add(node.field);
      if (node.valueField) fields.add(node.valueField);
    });
    if (def.aggregate) {
      (def.aggregate.groupBy || []).forEach(f => fields.add(f));
      if (def.aggregate.distinctField) fields.add(def.aggregate.distinctField);
    }
    const ownKeys = new Set((FIELD_LISTS[connector] || []).map(f => f.key));
    parsed.push({ file: relative(file), connector, block: i + 1, definition: def,
      fields: [...fields], literal: compilation(def), translated: compilation(translate(def)),
      absentForConnector: [...fields].map(rename).filter(f => !ownKeys.has(f)) });
  }
}
const summary = connectors.map(connector => {
  const entries = parsed.filter(p => p.connector === connector);
  return { connector, files: files.filter(f => path.basename(f, '.md') === connector).length,
    definitions: entries.length, literal: entries.filter(p => p.literal === 'ok').length,
    translated: entries.filter(p => p.translated === 'ok').length,
    translatedWithConnectorFields: entries.filter(p => p.translated === 'ok' && !p.absentForConnector.length).length,
    missingFields: [...new Set(entries.flatMap(p => p.absentForConnector))].sort() };
});
const packDir = path.join(ctxRoot, 'srv/packs');
const packRules = fs.readdirSync(packDir).filter(f => /^btp-auditlog-(identity|security|compliance|platform)\.v1\.json$/.test(f))
  .flatMap(f => JSON.parse(fs.readFileSync(path.join(packDir, f), 'utf8')).rules.map(r => ({ pack: f, ...r })));
const inventory = { measuredAt: new Date().toISOString(), mapping,
  scope: 'Blocos JSON estritos com when nos cinco arquivos de conector; inclui variantes e propostas. Não mede cobertura funcional.',
  summary, invalidJson, packs: { entries: packRules.length, uniqueKeys: new Set(packRules.map(r => r.ruleKey)).size,
    uniqueDefinitions: new Set(packRules.map(r => JSON.stringify(r.definition))).size },
  vocab: Object.fromEntries(Object.entries(FIELD_LISTS).map(([k, v]) => [k, v.map(f => f.key)])),
  inputHashes, parsed };
fs.writeFileSync(path.join(__dirname, 'inventario.json'), JSON.stringify(inventory, null, 2) + '\n');

// Sondas sintéticas: discriminam portabilidade estrutural de equivalência de resultado.
const cf = { guid: 'synthetic-cf-1', created_at: '2026-09-16T12:00:00Z', type: 'audit.user.space_manager_add',
  actor: { guid: 'synthetic-actor', type: 'user', name: 'operator@example.invalid' },
  target: { guid: 'synthetic-target', name: 'member@example.invalid', type: 'user' },
  space: { guid: 'synthetic-space' }, organization: { guid: 'synthetic-org' }, data: {} };
const entry = parsed.find(p => p.file === 'ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md');
const cfCtx = JSON.parse(normalize('CF_EVENTS', cf).normalized);
const cfSentinel = enrichRecord({ ...cf, category: 'cf.audit', user: cf.actor.name, cfEventType: cf.type });
const crud = { message_uuid: 'synthetic-crud-1', time: '2026-09-16T12:00:00Z', category: 'audit.configuration',
  user: 'operator@example.invalid', message: { object: { type: 'DELETE', id: {} }, success: true } };
const crudCtx = JSON.parse(normalize('AUDITLOG', crud).normalized), crudSentinel = enrichRecord(crud);
const probes = {
  cf: { catalog: entry.file, block: entry.block, input: cf, compiledByCTX: compilation(translate(entry.definition)),
    sentinelIsSystemUser: cfSentinel.isSystemUser, ctxHasIsSystemUser: Object.hasOwn(cfCtx, 'isSystemUser'),
    sentinelMatch: evaluateWhen(entry.definition.when, cfSentinel),
    ctxMatch: compile(translate(entry.definition), { knownKeys }).test(cfCtx) },
  crud: { input: crud, sentinelCrud: crudSentinel.crudTypeResolved, ctxCrud: crudCtx.crudType ?? null,
    sentinelMatch: evaluateWhen({ field: 'crudTypeResolved', op: 'eq', value: 'DELETE' }, crudSentinel),
    ctxMatch: compile({ when: { field: 'crudType', op: 'eq', value: 'DELETE' } }, { knownKeys }).test(crudCtx) },
  absentNeq: { sentinel: evaluateWhen({ field: 'status', op: 'neq', value: 'COMPLETED' }, {}),
    ctx: compile({ when: { field: 'status', op: 'neq', value: 'COMPLETED' } }).test({}) },
};
assert.equal(probes.cf.compiledByCTX, 'ok');
assert.equal(probes.cf.sentinelMatch, true); assert.equal(probes.cf.ctxMatch, false);
assert.equal(probes.crud.sentinelMatch, true); assert.equal(probes.crud.ctxMatch, false);
assert.equal(probes.absentNeq.sentinel, true); assert.equal(probes.absentNeq.ctx, false);
fs.writeFileSync(path.join(__dirname, 'sondas.json'), JSON.stringify(probes, null, 2) + '\n');
console.log(JSON.stringify({ summary, packs: inventory.packs, invalidJson: invalidJson.length, probes: '3 divergências reproduzidas' }, null, 2));
