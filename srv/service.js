'use strict';

/**
 * service.js — implementação do MainService (srv/service.cds): motor de regras.
 *
 * Invariantes que este arquivo protege:
 *  1. **Avaliação só sobre snapshot publicado** (ADR-0015): `publishRule` congela
 *     a regra em `RuleVersions.definition`; editar `Rules` não muda detecção.
 *  2. **`RuleVersions` é imutável**: não existe handler de UPDATE/DELETE aqui, e
 *     a projeção é `@readonly`. Reverter = publicar versão nova com snapshot antigo.
 *  3. **Validação server-side de enum** — o runtime CAP NÃO valida enums
 *     (docs/standards/pitfalls.md); a lista vem do modelo compilado, nunca à mão.
 *  4. **Rejeição sempre pelo envelope padronizado** de srv/lib/errors.js
 *     (docs/api/00_Contrato_de_Erro.md) — nunca req.reject(500, 'texto solto').
 */

const cds = require('@sap/cds');
const {
  fieldRequired, fieldInvalidValue, entityNotFoundById,
  cadenceBelowFloor, cadenceAboveCeiling, overlapExceedsInterval,
  ruleDefinitionInvalid, ruleVersionConflict, ruleVersionNotFound,
  ruleNotPublished, ruleBaselineProtected,
  contentPackNotFound, contentPackInvalid, isUniqueViolation,
  rulePackContentImmutable, notificationTargetInvalid,
  packBaselineProtected,
} = require('./lib/errors');
const { compile, evaluate, OPERATOR_NAMES } = require('./lib/rule-evaluator');
const packs = require('./lib/content-packs');
const { CONTENT_FIELDS } = packs;

const LOG = cds.log('main-service');

// ── Limites de cadência (PLAN master P3) ────────────────────────────────────
/** Piso absoluto do produto, em minutos: nenhuma fonte varre mais rápido. */
const SCAN_FLOOR_MINUTES = 15;
/** Teto: uma varredura por dia é o mínimo de cadência aceito. */
const SCAN_CEILING_MINUTES = 1440;
/** Teto duro de eventos por simulação (PLAN R7 — protege memória/tempo do srv). */
const DRY_RUN_MAX_EVENTS = 5000;

/**
 * Extrai os valores válidos de um `type ... enum` do modelo compilado.
 * Fonte única: db/schema.cds — a lista NUNCA é duplicada à mão no handler.
 */
function enumValues(typeFqn) {
  const def = cds.model && cds.model.definitions && cds.model.definitions[typeFqn];
  if (!def || !def.enum) {
    // Falha de boot VISÍVEL: modelo e handler divergiram.
    throw new Error(`enumValues: type '${typeFqn}' não encontrado (ou sem enum) no modelo CDS`);
  }
  return Object.entries(def.enum).map(([symbol, spec]) =>
    (spec && spec.val !== undefined) ? spec.val : symbol
  );
}

/**
 * Linhas que ESTA requisição de escrita realmente atinge.
 *
 * CONTRATO MEDIDO (2026-08-08, CAP 10 + sqlite/HANA — F5): `req.subject`
 * sozinho NÃO carrega o `.where()` de um UPDATE/DELETE programático — quando o
 * alvo é endereçado por where-clause, `SELECT.from(req.subject)` devolve a
 * ENTIDADE INTEIRA. Só quando o alvo vem por chave (o caminho do OData, e o
 * que os testes da F2 exercitavam) o subject já resolve a linha certa.
 *
 * O efeito é traiçoeiro nas duas direções: um guard que rejeita ao encontrar
 * linha protegida passa a recusar escrita legítima em OUTRA linha (falso
 * positivo), e um guard que valida estado lê o estado de linhas erradas.
 *
 * A cláusula fica em `req.query.UPDATE.where` / `req.query.DELETE.where` —
 * aplicá-la por cima do subject cobre as duas formas de endereçamento.
 */
function targetsOf(req, columns) {
  const where = req.query?.UPDATE?.where || req.query?.DELETE?.where;
  const q = SELECT.from(req.subject).columns(...columns);
  if (where) q.where(where);
  return q;
}

/** Snapshot autossuficiente que o avaliador consome (ADR-0015). */
function buildDefinition(rule, sourceIds) {
  return {
    field: rule.field,
    operator: rule.operator,
    value: rule.value,
    criticality: rule.criticality,
    cooldownMinutes: rule.cooldownMinutes,
    notify: rule.notify,
    sources: sourceIds,
  };
}

module.exports = cds.service.impl(function () {
  const {
    Sources, Rules, RuleSources, RuleVersions, Events, ContentPacks,
    NotificationTargets, NotificationSettings,
  } = this.entities;

  // Resolvidos UMA vez no boot, direto do modelo compilado.
  const OPERATOR_VALUES = enumValues('mav.context.RuleOperator');
  const CRITICALITY_VALUES = enumValues('mav.context.Criticality');
  const ORIGIN_VALUES = enumValues('mav.context.RuleOrigin');

  // O modelo e o registry do avaliador precisam concordar: divergência aqui
  // significaria regra publicável que o avaliador não sabe executar.
  const modelOnly = OPERATOR_VALUES.filter((v) => !OPERATOR_NAMES.includes(v));
  const libOnly = OPERATOR_NAMES.filter((v) => !OPERATOR_VALUES.includes(v));
  if (modelOnly.length || libOnly.length) {
    throw new Error(
      `divergência de operadores entre db/schema.cds e rule-evaluator.js — ` +
      `só no modelo: [${modelOnly}], só na lib: [${libOnly}]`
    );
  }

  // ══ Guards de escrita ════════════════════════════════════════════════════

  /** Cadência das fontes (TC-CTX-3). */
  this.before(['CREATE', 'UPDATE'], Sources, async (req) => {
    const { destinationName, scanEveryMinutes, scanOverlapMinutes } = req.data;

    if (req.event === 'CREATE' && (destinationName === undefined || String(destinationName).trim() === '')) {
      return req.reject(fieldRequired('destinationName'));
    }

    // Estado efetivo: no UPDATE parcial, o campo omitido mantém o valor gravado.
    // `req.subject` resolve as linhas-alvo qualquer que seja a forma de endereçá-las
    // (chave na URL, where-clause, lote) — extrair ID de req.data/req.params
    // deixaria o UPDATE por where-clause escapar da checagem.
    let interval = scanEveryMinutes;
    let overlap = scanOverlapMinutes;
    if (req.event === 'UPDATE' && (interval === undefined || overlap === undefined)) {
      const [current] = await targetsOf(req, ['scanEveryMinutes', 'scanOverlapMinutes']);
      if (current) {
        if (interval === undefined) interval = current.scanEveryMinutes;
        if (overlap === undefined) overlap = current.scanOverlapMinutes;
      }
    }
    if (interval === undefined) interval = 60;   // default do modelo
    if (overlap === undefined) overlap = 5;

    // PENDENTE-CONSUMIDOR(F8): piso por TIER (`MIN_SCAN_MINUTES` de TenantSettings,
    // srv/lib/tenant-settings-registry.js) — exige leitura do container do provider
    // a partir do srv, que nasce com a frente de tiers/quotas. Até lá vale o piso
    // absoluto do produto, que é o limite inferior de qualquer tier.
    // const floor = Math.max(SCAN_FLOOR_MINUTES, await tierFloorFor(req.tenant));
    const floor = SCAN_FLOOR_MINUTES;

    if (!Number.isInteger(interval) || interval < floor) {
      return req.reject(cadenceBelowFloor(interval, floor));
    }
    if (interval > SCAN_CEILING_MINUTES) {
      return req.reject(cadenceAboveCeiling(interval, SCAN_CEILING_MINUTES));
    }
    if (!Number.isInteger(overlap) || overlap < 0 || overlap > interval) {
      return req.reject(overlapExceedsInterval(overlap, interval));
    }
  });

  /** Enums e obrigatórios de `Rules` (L10 — o CAP não valida enum em runtime). */
  this.before(['CREATE', 'UPDATE'], Rules, (req) => {
    const { name, field, operator, criticality, origin } = req.data;

    if (req.event === 'CREATE') {
      for (const [key, val] of Object.entries({ name, field, operator })) {
        if (val === undefined || val === null || String(val).trim() === '') {
          return req.reject(fieldRequired(key));
        }
      }
    }
    if (operator !== undefined && !OPERATOR_VALUES.includes(operator)) {
      return req.reject(fieldInvalidValue('operator', operator, OPERATOR_VALUES));
    }
    if (criticality !== undefined && !CRITICALITY_VALUES.includes(criticality)) {
      return req.reject(fieldInvalidValue('criticality', criticality, CRITICALITY_VALUES));
    }
    if (origin !== undefined && !ORIGIN_VALUES.includes(origin)) {
      return req.reject(fieldInvalidValue('origin', origin, ORIGIN_VALUES));
    }
  });

  /**
   * Baseline protegida (GUARDA CRÍTICA — mutação M2): regra herdada de content
   * pack não é removível nem desativável. Vale para humano e para agente
   * (§11.4 do master: baseline nunca operável por IA).
   */
  this.before(['UPDATE', 'DELETE'], Rules, async (req) => {
    // `req.subject` = as linhas que ESTA requisição atinge, endereçadas por
    // chave OU por where-clause OU em lote. Extrair o ID de req.data/req.params
    // cobriria só a forma com chave na URL: um `DELETE ... where(...)` passaria
    // direto pela guarda (defeito real, pego pelo TC-F2-4).
    const targets = await targetsOf(req, ['ID', 'name', 'baselineProtected', 'origin']);

    // GUARDA POR DIMENSÃO (ADR-0022): em regra `origin: PACK`, o CONTEÚDO é da
    // MAV e é imutável no tenant; o ESTADO operacional continua sendo do
    // cliente. Sem essa separação, "imutável" obrigaria o cliente a copiar o
    // pack inteiro só para silenciar uma regra barulhenta — pior UX, e ele
    // perderia os updates. Customização de conteúdo = cópia (copyContentPack).
    if (req.event === 'UPDATE') {
      const touched = CONTENT_FIELDS.filter((f) => req.data[f] !== undefined);
      if (touched.length) {
        const managed = targets.find((r) => r.origin === 'PACK');
        if (managed) return req.reject(rulePackContentImmutable(managed.name, touched));
      }
    }

    const protectedRule = targets.find((r) => r.baselineProtected);
    if (!protectedRule) return;

    if (req.event === 'DELETE') return req.reject(ruleBaselineProtected(protectedRule.name));
    if (req.event === 'UPDATE' && req.data.enabled === false) {
      return req.reject(ruleBaselineProtected(protectedRule.name));
    }
  });

  // ══ Actions ══════════════════════════════════════════════════════════════

  /** Cria/atualiza a regra. NÃO publica — o comportamento só muda em publishRule. */
  this.on('UpsertSimpleRule', async (req) => {
    const { ID, sources, ...fields } = req.data;
    const payload = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null));

    if (payload.operator && !OPERATOR_VALUES.includes(payload.operator)) {
      return req.reject(fieldInvalidValue('operator', payload.operator, OPERATOR_VALUES));
    }
    if (payload.criticality && !CRITICALITY_VALUES.includes(payload.criticality)) {
      return req.reject(fieldInvalidValue('criticality', payload.criticality, CRITICALITY_VALUES));
    }

    let ruleId = ID;
    if (ruleId) {
      const current = await SELECT.one.from(Rules).where({ ID: ruleId });
      if (!current) return req.reject(entityNotFoundById('Rule', ruleId));
      if (current.baselineProtected) return req.reject(ruleBaselineProtected(current.name));
      if (Object.keys(payload).length) await UPDATE(Rules).set(payload).where({ ID: ruleId });
    } else {
      for (const key of ['name', 'field', 'operator']) {
        if (!payload[key]) return req.reject(fieldRequired(key));
      }
      const created = await INSERT.into(Rules).entries({ ...payload, origin: 'USER' });
      ruleId = created?.results?.[0]?.values?.[0] ?? created?.ID
        ?? (await SELECT.one.from(Rules).columns('ID').where({ name: payload.name }).orderBy('createdAt desc'))?.ID;
    }

    // Vínculo N:N reescrito por completo quando `sources` vem no payload.
    if (Array.isArray(sources)) {
      await DELETE.from(RuleSources).where({ rule_ID: ruleId });
      if (sources.length) {
        await INSERT.into(RuleSources).entries(sources.map((s) => ({ rule_ID: ruleId, source_ID: s })));
      }
    }

    // Falha ALTO se a regra resultante não é avaliável: melhor recusar aqui do
    // que aceitar uma regra que só quebraria no publish (ou pior, na varredura).
    const saved = await SELECT.one.from(Rules).where({ ID: ruleId });
    try {
      compile(buildDefinition(saved, []));
    } catch (e) {
      return req.reject(ruleDefinitionInvalid(e.detail || e.message));
    }
    return saved;
  });

  /** Publica o estado atual da regra como versão nova e imutável. */
  this.on('publishRule', async (req) => {
    const { rule: ruleId, note } = req.data;
    if (!ruleId) return req.reject(fieldRequired('rule'));

    const rule = await SELECT.one.from(Rules).where({ ID: ruleId });
    if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));

    const links = await SELECT.from(RuleSources).columns('source_ID').where({ rule_ID: ruleId });
    const definition = buildDefinition(rule, links.map((l) => l.source_ID));

    try {
      compile(definition);   // versão publicada é sempre avaliável
    } catch (e) {
      return req.reject(ruleDefinitionInvalid(e.detail || e.message));
    }

    return publishSnapshot(req, ruleId, definition, rule.origin, note);
  });

  /** Reverte republicando o snapshot de uma versão anterior (nunca UPDATE). */
  this.on('revertRule', async (req) => {
    const { rule: ruleId, toVersionNo } = req.data;
    if (!ruleId) return req.reject(fieldRequired('rule'));
    if (toVersionNo === undefined || toVersionNo === null) return req.reject(fieldRequired('toVersionNo'));

    const rule = await SELECT.one.from(Rules).where({ ID: ruleId });
    if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));
    if (rule.baselineProtected) return req.reject(ruleBaselineProtected(rule.name));

    const target = await SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: toVersionNo });
    if (!target) return req.reject(ruleVersionNotFound(ruleId, toVersionNo));

    const definition = JSON.parse(target.definition);
    const result = await publishSnapshot(req, ruleId, definition, target.origin, `revert-to-${toVersionNo}`);
    if (result && result.versionNo) {
      // A regra volta a refletir a versão que passou a valer.
      await UPDATE(Rules).set({
        field: definition.field,
        operator: definition.operator,
        value: definition.value,
        criticality: definition.criticality,
        cooldownMinutes: definition.cooldownMinutes,
        notify: definition.notify,
      }).where({ ID: ruleId });
    }
    return result;
  });

  /**
   * INSERT da versão N+1 + atualização do ponteiro da regra.
   * Corrida entre dois publish/revert: a PK natural (rule, versionNo) recusa o
   * segundo INSERT — 409 tipado, o cliente re-tenta (PLAN §3.2). Nunca há
   * versão fantasma nem buraco na sequência.
   */
  async function publishSnapshot(req, ruleId, definition, origin, note) {
    const last = await SELECT.one.from(RuleVersions)
      .columns('versionNo').where({ rule_ID: ruleId }).orderBy('versionNo desc');
    const versionNo = (last?.versionNo ?? 0) + 1;
    const publishedAt = new Date().toISOString();

    try {
      await INSERT.into(RuleVersions).entries({
        rule_ID: ruleId,
        versionNo,
        definition: JSON.stringify(definition),
        publishedAt,
        publishedBy: req.user?.id || 'anonymous',
        origin: origin || 'USER',
        note: note || null,
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        LOG.warn('publicação concorrente na regra', ruleId, '— versão', versionNo, 'já existia');
        return req.reject(ruleVersionConflict(ruleId));
      }
      throw e;
    }

    await UPDATE(Rules).set({ currentVersionNo: versionNo }).where({ ID: ruleId });
    return { rule: ruleId, versionNo, publishedAt };
  }

  /** Simula uma definição contra eventos já ingeridos. NÃO persiste nada. */
  this.on('dryRunRule', async (req) => {
    const { rule: ruleId, definition: rawDefinition, windowFrom, windowTo, maxEvents } = req.data;

    let definition;
    if (rawDefinition) {
      try {
        definition = JSON.parse(rawDefinition);
      } catch {
        return req.reject(ruleDefinitionInvalid('JSON malformado no parâmetro definition'));
      }
    } else if (ruleId) {
      const rule = await SELECT.one.from(Rules).columns('ID', 'currentVersionNo').where({ ID: ruleId });
      if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));
      const version = await SELECT.one.from(RuleVersions)
        .where({ rule_ID: ruleId }).orderBy('versionNo desc');
      if (!version) return req.reject(ruleNotPublished(ruleId));
      definition = JSON.parse(version.definition);
    } else {
      return req.reject(fieldRequired('rule'));
    }

    try {
      compile(definition);
    } catch (e) {
      return req.reject(ruleDefinitionInvalid(e.detail || e.message));
    }

    const limit = Math.min(Number(maxEvents) > 0 ? Number(maxEvents) : DRY_RUN_MAX_EVENTS, DRY_RUN_MAX_EVENTS);
    let query = SELECT.from(Events).columns('ID', 'occurredAt', 'actorId', 'normalized').limit(limit);
    if (windowFrom) query = query.where({ occurredAt: { '>=': windowFrom } });
    if (windowTo) query = query.where(windowFrom ? { and: { occurredAt: { '<=': windowTo } } } : { occurredAt: { '<=': windowTo } });

    const rows = await query;
    const parsed = [];
    for (const row of rows) {
      let normalized;
      try { normalized = JSON.parse(row.normalized); } catch { continue; }  // evento corrompido não derruba a simulação
      parsed.push({ row, normalized });
    }

    const result = evaluate(definition, parsed.map((p) => p.normalized), { maxSample: 20 });
    const matchedRows = [];
    const predicate = compile(definition);
    for (const { row, normalized } of parsed) {
      if (matchedRows.length >= 20) break;
      if (predicate.test(normalized)) matchedRows.push(row);
    }

    return {
      evaluated: result.evaluated,
      matched: result.matched,
      sample: matchedRows.map((r) => ({ event: r.ID, occurredAt: r.occurredAt, actorId: r.actorId })),
    };
  });

  /** Instala um content pack do catálogo. Idempotente por `packId`. */
  this.on('installContentPack', async (req) => {
    const { packId } = req.data;
    if (!packId) return req.reject(fieldRequired('packId'));

    const pack = packs.byId(packId);
    if (!pack) return req.reject(contentPackNotFound(packId));

    try {
      packs.assertValid(pack);
    } catch (e) {
      return req.reject(contentPackInvalid(packId, e.detail || e.message));
    }

    const already = await SELECT.one.from(ContentPacks).where({ packId });
    if (already) return { packId, rulesCreated: 0, skipped: true };

    const installedAt = new Date().toISOString();
    const installedBy = req.user?.id || 'anonymous';
    let rulesCreated = 0;

    for (const definition of pack.rules) {
      const created = await INSERT.into(Rules).entries({
        name: definition.name,
        description: definition.description,
        field: definition.field,
        operator: definition.operator,
        value: typeof definition.value === 'string' ? definition.value : JSON.stringify(definition.value),
        criticality: definition.criticality || 'MEDIUM',
        cooldownMinutes: definition.cooldownMinutes ?? 60,
        notify: definition.notify !== false,
        enabled: true,
        origin: 'PACK',
        baselineProtected: pack.baselineProtected === true,
        pack_packId: packId,
        // Identidade estável do catálogo (P5): gravada na instalação, o sync
        // reencontra a regra por ela mesmo depois de um rename.
        ruleKey: definition.ruleKey,
      });
      const ruleId = created?.results?.[0]?.values?.[0] ?? created?.ID
        ?? (await SELECT.one.from(Rules).columns('ID').where({ name: definition.name, origin: 'PACK' }).orderBy('createdAt desc'))?.ID;

      await INSERT.into(RuleVersions).entries({
        rule_ID: ruleId,
        versionNo: 1,
        definition: JSON.stringify(buildDefinition({
          field: definition.field,
          operator: definition.operator,
          value: definition.value,
          criticality: definition.criticality || 'MEDIUM',
          cooldownMinutes: definition.cooldownMinutes ?? 60,
          notify: definition.notify !== false,
        }, [])),
        publishedAt: installedAt,
        publishedBy: installedBy,
        origin: 'PACK',
        note: `pack ${packId} v${pack.version}`,
      });
      await UPDATE(Rules).set({ currentVersionNo: 1 }).where({ ID: ruleId });
      rulesCreated++;
    }

    await INSERT.into(ContentPacks).entries({
      packId,
      name: pack.name,
      area: pack.area,
      version: pack.version,
      baselineProtected: pack.baselineProtected === true,
      installedAt,
      installedBy,
      rulesCreated,
    });

    LOG.info('content pack instalado', packId, `(${rulesCreated} regras)`);
    return { packId, rulesCreated, skipped: false };
  });

  /**
   * Copia as regras de um pack instalado como regras do CLIENTE (ADR-0022).
   *
   * A cópia é a via de customização: `origin: USER`, sem proteção de baseline,
   * livre para editar — e, por consequência, **fora do alcance do `pack-sync`**
   * (não recebe updates). A proveniência (pack + versão de origem) fica na nota
   * da primeira versão publicada, sem custar coluna nova.
   *
   * As cópias nascem AGRUPADAS num pack novo `origin: USER` com
   * `enabled: false` (P4 — herança do Sentinel): copiar/publicar não ativa. O
   * conteúdo existe, está publicado e é deliberadamente inerte até
   * `setPackEnabled(true)` — é essa distinção que a auditoria precisa ver.
   */
  this.on('copyContentPack', async (req) => {
    const { packId } = req.data;
    if (!packId) return req.reject(fieldRequired('packId'));

    const installed = await SELECT.one.from(ContentPacks).where({ packId });
    if (!installed) return req.reject(contentPackNotFound(packId));

    const managed = await SELECT.from(Rules).where({ pack_packId: packId, origin: 'PACK' });
    const now = new Date().toISOString();
    const by = req.user?.id || 'anonymous';

    // O pack do cliente entra ANTES das cópias: elas o referenciam por FK.
    const newPackId = `user-${cds.utils.uuid().slice(0, 8)}`;
    await INSERT.into(ContentPacks).entries({
      packId: newPackId,
      name: `Cópia — ${installed.name}`.slice(0, 100),
      area: installed.area,
      version: installed.version,     // registra a versão de origem da cópia
      origin: 'USER',
      enabled: false,                 // P4: nasce INATIVO — ativar é ato explícito
      baselineProtected: false,
      installedAt: now,
      installedBy: by,
      rulesCreated: managed.length,
    });

    let rulesCopied = 0;
    for (const rule of managed) {
      const copyId = await copyOneRule(rule, {
        packId, version: installed.version, now, by,
        targetPackId: newPackId, ruleKey: rule.ruleKey,
      });
      if (copyId) rulesCopied++;
    }

    LOG.info('content pack copiado', packId, `→ ${newPackId} (${rulesCopied} regras USER, pack inativo)`);
    return { packId, rulesCopied, newPackId };
  });

  /** Copia UMA regra como regra do cliente (mesma semântica do copyContentPack). */
  this.on('copyRule', async (req) => {
    const { rule: ruleId } = req.data;
    if (!ruleId) return req.reject(fieldRequired('rule'));

    const rule = await SELECT.one.from(Rules).where({ ID: ruleId });
    if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));

    const pack = rule.pack_packId ? await SELECT.one.from(ContentPacks).where({ packId: rule.pack_packId }) : null;
    // Cópia avulsa continua SOLTA (`pack_packId: null`): é regra do cliente, não
    // um pack. Só a chave de catálogo viaja, para rastrear a origem.
    const copyId = await copyOneRule(rule, {
      packId: rule.pack_packId, version: pack?.version,
      now: new Date().toISOString(), by: req.user?.id || 'anonymous',
      targetPackId: null, ruleKey: rule.ruleKey,
    });
    return await SELECT.one.from(Rules).where({ ID: copyId });
  });

  /**
   * Duplica uma regra como `origin: USER` e publica a v1 da cópia com a
   * proveniência na nota. Compartilhado pelas duas actions de cópia.
   */
  async function copyOneRule(rule, { packId, version, now, by, targetPackId = null, ruleKey = null }) {
    // ID gerado AQUI, nunca inferido do retorno do INSERT: o shape desse
    // retorno varia por adaptador, e um `undefined` faria o UPDATE de
    // `currentVersionNo` cair sem WHERE efetivo — atingindo todas as regras.
    const copyId = cds.utils.uuid();
    await INSERT.into(Rules).entries({
      ID: copyId,
      name: `Cópia — ${rule.name}`.slice(0, 100),
      description: rule.description,
      field: rule.field,
      operator: rule.operator,
      value: rule.value,
      criticality: rule.criticality,
      cooldownMinutes: rule.cooldownMinutes,
      notify: rule.notify,
      enabled: rule.enabled,
      origin: 'USER',
      baselineProtected: false,       // cópia nunca herda a proteção
      // Pack do CLIENTE (cópia) ou null (regra solta): em nenhum dos dois casos
      // o pack-sync alcança a cópia — ele só entra em pack `origin: MAV`.
      pack_packId: targetPackId,
      ruleKey,                        // rastreia a regra de catálogo que a originou
    });

    const links = await SELECT.from(RuleSources).columns('source_ID').where({ rule_ID: rule.ID });
    if (links.length) {
      await INSERT.into(RuleSources).entries(links.map((l) => ({ rule_ID: copyId, source_ID: l.source_ID })));
    }

    const origin = packId ? `pack ${packId} v${version ?? '?'}` : `regra ${rule.ID}`;
    await INSERT.into(RuleVersions).entries({
      rule_ID: copyId,
      versionNo: 1,
      definition: JSON.stringify(buildDefinition(rule, links.map((l) => l.source_ID))),
      publishedAt: now,
      publishedBy: by,
      origin: 'USER',
      note: `cópia de ${origin} — customização do cliente (ADR-0022)`,
    });
    await UPDATE(Rules).set({ currentVersionNo: 1 }).where({ ID: copyId });
    return copyId;
  }

  /**
   * Liga/desliga um pack inteiro — o ATO deliberado que separa "conteúdo
   * existe/está publicado" de "conteúdo vale" (P3/P4, herança do
   * `RuleMatrices.active` do Sentinel). A trilha é o produto da action: sem
   * `enabledChangedBy/At` a auditoria não responde quem calou a vigilância.
   */
  this.on('setPackEnabled', async (req) => {
    const { packId, enabled } = req.data;
    if (!packId) return req.reject(fieldRequired('packId'));
    if (enabled === undefined || enabled === null) return req.reject(fieldRequired('enabled'));

    const pack = await SELECT.one.from(ContentPacks).where({ packId });
    if (!pack) return req.reject(contentPackNotFound(packId));

    // Mesma lei da regra baseline, um nível acima: desligar o pack protegido
    // silenciaria de uma vez a vigilância mínima do produto — e por um caminho
    // que o guard de `Rules` não cobre.
    if (pack.baselineProtected && enabled === false) {
      return req.reject(packBaselineProtected(packId));
    }

    await UPDATE(ContentPacks).set({
      enabled,
      enabledChangedBy: req.user?.id || 'anonymous',
      enabledChangedAt: new Date().toISOString(),
    }).where({ packId });

    LOG.info('content pack', packId, enabled ? 'ATIVADO' : 'DESATIVADO', 'por', req.user?.id || 'anonymous');
    return await SELECT.one.from(ContentPacks).where({ packId });
  });

  // ══ Notificação — destinatários e kill-switch (F5) ════════════════════════

  /** Destinatário tipado (L9): formato validado no SERVICE, nunca só na UI (L10). */
  this.before(['CREATE', 'UPDATE'], NotificationTargets, (req) => {
    const { address } = req.data;
    if (address === undefined) return;
    if (typeof address !== 'string' || !address.trim()) {
      return req.reject(notificationTargetInvalid(String(address), 'endereço vazio'));
    }
    // Validação deliberadamente simples e local: o que prova o endereço é a
    // entrega (o contrato anti-falso-SENT), não um regex elaborado.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim())) {
      return req.reject(notificationTargetInvalid(address, 'formato de e-mail inesperado'));
    }
    req.data.address = address.trim();
  });

  /** Singleton: uma linha só, key fixa `DEFAULT` (P11). */
  this.before('CREATE', NotificationSettings, (req) => {
    req.data.id = 'DEFAULT';
  });

  /** Trilha de quem desligou o envio — auditoria da decisão do cliente. */
  this.before('UPDATE', NotificationSettings, (req) => {
    if (req.data.digestEnabled === false) {
      req.data.disabledBy = req.user?.id || 'anonymous';
      req.data.disabledAt = new Date().toISOString();
    } else if (req.data.digestEnabled === true) {
      req.data.disabledBy = null;
      req.data.disabledAt = null;
    }
  });

  /** Catálogo + estado de instalação neste tenant. */
  this.on('listContentPacks', async () => {
    const installed = await SELECT.from(ContentPacks).columns('packId');
    const installedIds = new Set(installed.map((p) => p.packId));
    return packs.catalog().map((p) => ({
      packId: p.packId,
      name: p.name,
      area: p.area,
      version: p.version,
      baselineProtected: p.baselineProtected === true,
      ruleCount: p.rules.length,
      installed: installedIds.has(p.packId),
    }));
  });
});
