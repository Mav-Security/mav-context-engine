'use strict';

/**
 * exporter.js — executor do kind `EXPORT`: materializa a evidência DUAL de UMA
 * execução de `Extractions` (ADR-0009) sob o prefixo do tenant (ADR-0008).
 *
 * **ORDEM IMUTÁVEL por artefato/parte** (PLAN §3.2 — lição L2, paga na
 * referência): (1) registro `ObjectRegistry` PENDING, com `objectKey` (montado
 * SÓ pelo ponto único) e `expiresAt` já calculados → (2) upload em streaming →
 * (3) `STORED` com `sizeBytes`/`sha256` medidos EM TRÂNSITO, sobre os mesmos
 * bytes que subiram. Falha em (1) derruba o job SEM tocar o bucket; falha em (2)
 * deixa o PENDING apontando o órfão para o sweep. Trocar (1) por (2) é a
 * mutação M-E2, e TC-CTX-15 existe para derrubá-la.
 *
 * **Retomada** (job que volta após crash/retry): a extração é reprocessada DO
 * ZERO. Retomar "de onde parou" exigiria saber quantas linhas cada parte já
 * tinha, e o único jeito honesto de saber seria reler a parte do bucket — mais
 * caro que reproduzir, e frágil. NENHUMA linha do `ObjectRegistry` é APAGADA na
 * entrada: as da tentativa anterior (PENDING ou STORED) são RECICLADAS pelo
 * `beginObject` (mesma chave determinística, mesma linha, de volta a PENDING
 * antes do primeiro byte) e, se a tentativa nova produzir menos partes, as
 * sobras voltam a PENDING no fecho — quem apaga é sempre o janitor (P7).
 *
 * O DELETE de retomada que existia aqui era destruição de TRILHA, não limpeza:
 * `ObjectRegistry.accesses` é uma **Composition** (db/schema.cds), então o deep
 * delete do `@cap-js/db-service` levava junto as linhas de `ObjectAccessLog` da
 * emissão já feita (medido em 2026-08-09: `registry=0 access=0` depois de um
 * `DELETE … where status='PENDING'`). Como o download não passa pelo CAP, essa
 * trilha é a ÚNICA resposta para "quem baixou a evidência" — e sumia em
 * silêncio. Sem o DELETE o efeito líquido é o mesmo e melhor: o vestígio fica
 * PENDING rastreável e cai na varredura (b) do janitor, em vez de virar órfão
 * que só a listagem do bucket alcança.
 *
 * **Uma linha da planilha = um ACHADO** (não um evento): as colunas do header
 * são `criticality`/`rule`/`matrix`, que só existem no achado. Evento sem achado
 * entra com uma linha e essas colunas vazias — "varri e não detectei" também é
 * evidência. Com filtro de matriz/criticidade, o evento sem achado qualificado
 * não entra em artefato nenhum. O NDJSON continua sendo UMA linha por evento.
 *
 * **Paginação por offset** com ordenação total (`occurredAt`, `ID`): a janela é
 * passada e fechada, e o keyset por tupla exigiria um OR composto que a forma-
 * objeto da CQN (a usada em todo o repo) não expressa. O custo aceito é repetir
 * ou pular um evento se um SCAN inserir DENTRO da janela durante o export —
 * possível só na sobreposição de janela do conector.
 *
 * **Teto absoluto do XLSX** (`XLSX_MAX_ROWS_ABS`): só é conhecido em trânsito.
 * Ao ser cruzado, a planilha é OMITIDA (`xlsxOmittedReason`, `xlsxParts = 0`) e
 * as partes já enviadas voltam a PENDING para o janitor apagar. O NDJSON segue
 * até o fim — o corpus nunca é omitido (ADR-0009 decisão 5).
 */

const crypto = require('node:crypto');
const { Transform } = require('node:stream');

const storage = require('../tenant-storage');
const excel = require('./excel');
const ndjson = require('./ndjson');
const { affectedRows } = require('../job-queue');
const { asError, entityNotFoundById, fieldInvalidValue, isUniqueViolation } = require('../errors');

const EXTRACTIONS = 'mav.context.Extractions';
const REGISTRY = 'mav.context.ObjectRegistry';
const COUNTERS = 'mav.context.ConsumptionCounters';
const EVENTS = 'mav.context.Events';
const FINDINGS = 'mav.context.Findings';
const RULES = 'mav.context.Rules';
const MATRICES = 'mav.context.RuleMatrices';
const SOURCES = 'mav.context.Sources';

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NDJSON_CONTENT_TYPE = 'application/gzip';

/** 1º segmento depois do prefixo — o janitor lê o mesmo layout (`extractionIdFromKey`). */
const KEY_ROOT = 'extractions';

const DAY_MS = 86_400_000;

/**
 * Leitura de env inteiro positivo (mesma semântica do `readPositiveIntEnv` do
 * `destinations.js`, copiada em vez de importada: puxar aquele módulo traria o
 * Cloud SDK inteiro para o caminho do executor por causa de três knobs).
 */
function positiveIntEnv(name, fallback) {
  const raw = process.env[name];
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) return fallback;
  const v = Number(raw.trim());
  return Number.isInteger(v) && v > 0 ? v : fallback;
}

const pageSize = () => positiveIntEnv('EXPORT_PAGE_SIZE', 2000);
const maxRowsPerFile = () => positiveIntEnv('XLSX_MAX_ROWS_PER_FILE', 100_000);
const maxRowsAbs = () => positiveIntEnv('XLSX_MAX_ROWS_ABS', 1_000_000);
const evidenceRetentionDays = () => positiveIntEnv('EVIDENCE_RETENTION_DAYS', 30);

/**
 * Retenção do corpus. Sem knob configurado ele NASCE com a retenção da
 * evidência (P2): default mais curto apagaria o insumo do Analyze sem ninguém
 * ter pedido, e default infinito faria o bucket crescer para sempre.
 */
const corpusRetentionDays = () => positiveIntEnv('CORPUS_RETENTION_DAYS', evidenceRetentionDays());

/** Ordem do enum `Criticality` — o filtro do pedido é PISO, não igualdade. */
const CRITICALITY_ORDER = require('../criticality').ORDEM;

const cds = require('@sap/cds');
const LOG = cds.log('exporter');

const iso = (ms) => new Date(ms).toISOString();

/** Timestamp do banco → ISO. Valor ilegível é defeito de dado, não "janela vazia". */
function toIso(value, field) {
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) throw asError(fieldInvalidValue(field, String(value), 'instante ISO-8601'));
  return new Date(t).toISOString();
}

/** Criticidades aceitas a partir do PISO pedido. */
function atOrAbove(floor) {
  const i = CRITICALITY_ORDER.indexOf(floor);
  if (i < 0) throw asError(fieldInvalidValue('criticality', String(floor), CRITICALITY_ORDER));
  return CRITICALITY_ORDER.slice(i);
}

/**
 * Payload do job, tolerante ao que CADA banco devolve.
 *
 * MEDIDO em runtime (us10-001, 2026-08-09): `Jobs.payload` é `LargeString` e o
 * HANA o devolve como **Buffer**, enquanto o sqlite da suíte devolve string. Um
 * Buffer é `typeof 'object'`, então o atalho "já é objeto, devolve" entregava o
 * Buffer cru — `.extraction` virava `undefined` e TODO job EXPORT falhava com
 * "payload sem `extraction`", sem nenhum teste local acusar. O Buffer é tratado
 * ANTES da checagem de objeto, e é por isso que a ordem aqui importa.
 */
function parsePayload(payload) {
  if (!payload) return {};
  if (Buffer.isBuffer(payload)) {
    try { return JSON.parse(payload.toString('utf8')) || {}; } catch { return {}; }
  }
  if (typeof payload === 'object') return payload;
  try { return JSON.parse(payload) || {}; } catch { return {}; }
}

// ── Chaves (layout único, compartilhado com o janitor) ───────────────────────

/** `t_<hash>/extractions/<extraction>/evidence-part-<n>.xlsx` */
function evidenceKey(prefix, extractionId, part) {
  return storage.keyFor(prefix, KEY_ROOT, extractionId, `evidence-part-${part}.xlsx`);
}

/** `t_<hash>/extractions/<extraction>/corpus.ndjson.gz` */
function corpusKey(prefix, extractionId) {
  return storage.keyFor(prefix, KEY_ROOT, extractionId, 'corpus.ndjson.gz');
}

/**
 * Extração dona de uma chave, ou `null` se ela não segue o layout acima. O
 * janitor usa isto para decidir a idade de um órfão: a listagem do bucket não
 * devolve timestamp (contrato medido na probe), então a idade sai da linha da
 * extração — que é, aliás, mais precisa do que a do objeto.
 */
function extractionIdFromKey(key) {
  const parts = String(key || '').split('/');
  return (parts.length === 4 && parts[1] === KEY_ROOT && parts[2]) ? parts[2] : null;
}

// ── Medição em trânsito ─────────────────────────────────────────────────────

/**
 * Transform que conta bytes e alimenta o sha256 SEM copiar o artefato: o hash é
 * dos bytes que realmente sobem. Calcular sobre outra fonte (o dataset, o
 * arquivo relido) permitiria gravar um hash que não descreve o objeto.
 */
function createMeter() {
  const hash = crypto.createHash('sha256');
  let sizeBytes = 0;
  const stream = new Transform({
    transform(chunk, _enc, cb) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      hash.update(buf);
      sizeBytes += buf.length;
      cb(null, buf);
    },
  });
  return {
    stream,
    get sizeBytes() { return sizeBytes; },
    digest: () => hash.digest('hex'),   // uma vez só, depois do fecho
  };
}

// ── Registry-first ──────────────────────────────────────────────────────────

/**
 * PASSO (1): a linha do registro nasce — ou RENASCE — PENDING, com chave e
 * vencimento já calculados, antes do primeiro byte.
 *
 * Reciclar a linha existente de `(extraction, artifactType, part)` em vez de
 * inserir outra é o que impede duas linhas para a MESMA chave numa re-execução:
 * `getDownloadUrl` resolve o artefato com `SELECT.one` por essa tripla, e duas
 * linhas tornariam a resposta um sorteio.
 */
async function beginObject(db, cds, { extractionId, artifactType, part, objectKey, expiresAt, now }) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const existing = await db.run(
    SELECT.one.from(REGISTRY).columns('ID')
      .where({ extraction_ID: extractionId, artifactType, part })
  );
  if (existing) {
    await db.run(UPDATE(REGISTRY).set({
      objectKey, expiresAt, status: 'PENDING', sizeBytes: null, sha256: null, modifiedAt: now,
    }).where({ ID: existing.ID }));
    return existing.ID;
  }
  const ID = cds.utils.uuid();
  // `createdAt`/`modifiedAt` explícitos: aqui a escrita é no db service (worker),
  // não no application service que preenche os campos do aspecto `managed` —
  // mesma disciplina do INSERT da fila (`job-queue.js`).
  await db.run(INSERT.into(REGISTRY).entries({
    ID,
    extraction_ID: extractionId,
    artifactType,
    part,
    objectKey,
    status: 'PENDING',
    expiresAt,
    createdAt: now,
    modifiedAt: now,
  }));
  return ID;
}

/** PASSO (3): só depois de o upload ter sido confirmado. */
async function markStored(db, cds, registryId, { sizeBytes, sha256, now, logger = LOG }) {
  const res = await db.run(
    cds.ql.UPDATE(REGISTRY)
      .set({ status: 'STORED', sizeBytes, sha256, modifiedAt: now })
      .where({ ID: registryId, status: 'PENDING' })
  );
  if (affectedRows(res, logger) !== 1) {
    // Só acontece se o janitor tiver expirado a linha no meio (grace vencido com
    // job vivo). Os bytes que acabaram de subir viram órfão do próximo sweep.
    logger.warn?.(`[export] registro ${registryId} não estava mais PENDING no fecho do upload`);
  }
}

/**
 * Abre UMA parte: registro PENDING (1) → upload em streaming (2) → o writer
 * escreve no medidor, que alimenta o upload. `close()` faz (3).
 */
async function openPart(db, cds, deps, {
  extractionId, artifactType, part, objectKey, expiresAt, contentType, makeWriter, logger = LOG,
}) {
  // Instante DESTA parte, não o do início do job: numa rotação longa, carimbar
  // todas as partes com a hora do começo faria o janitor contar o grace de uma
  // parte recém-aberta a partir de horas atrás.
  const registryId = await beginObject(db, cds, {
    extractionId, artifactType, part, objectKey, expiresAt, now: iso(Date.now()),
  });

  const meter = createMeter();
  const uploading = deps.storage.putStream({ key: objectKey, body: meter.stream, contentType });
  // A falha do upload é tratada no `close()`; este catch existe só para ela não
  // virar unhandledRejection (e derrubar o processo) antes de alguém esperá-la.
  uploading.catch(() => {});

  /** Aborta o upload em voo e deixa o registro PENDING — comida do sweep. */
  const destroy = async () => {
    meter.stream.destroy();
    try { await uploading; } catch { /* o abort do multipart é o efeito desejado */ }
  };

  let writer;
  try {
    writer = makeWriter(meter.stream);
  } catch (e) {
    await destroy();   // sem isto o upload esperaria bytes que ninguém vai escrever
    throw e;
  }

  return {
    registryId,
    objectKey,
    writer,
    destroy,
    async close() {
      await writer.commit();
      // Rede de segurança: gerador que não encerre o stream deixaria o upload
      // esperando bytes para sempre — job RUNNING eterno em vez de falha.
      if (!meter.stream.writableEnded) meter.stream.end();
      await uploading;
      const sizeBytes = meter.sizeBytes;
      const sha256 = meter.digest();
      await markStored(db, cds, registryId, { sizeBytes, sha256, now: iso(Date.now()), logger });
      return { sizeBytes, sha256 };
    },
  };
}

// ── Leitura (paginada, com os filtros do pedido) ─────────────────────────────

/**
 * Uma página de eventos da janela `[windowFrom, windowTo)`.
 *
 * Intervalo semiaberto de propósito: duas extrações consecutivas que se encostam
 * (`to` de uma = `from` da outra) não podem contar o mesmo evento duas vezes.
 */
async function readEvents(db, cds, { extraction, offset, limit }) {
  const { SELECT } = cds.ql;
  // `.where()` encadeado já emite o `and` que junta as condições — o wrapper
  // `{ and: … }` por cima produziria `and and` e um erro de sintaxe no SQL
  // (medido em 2026-08-09). Duas condições sobre a MESMA coluna só cabem assim.
  let q = SELECT.from(EVENTS)
    .columns('ID', 'source_ID', 'occurredAt', 'actorId', 'normalized')
    .where({ occurredAt: { '>=': extraction.windowFrom } });
  q = q.where({ occurredAt: { '<': extraction.windowTo } });
  if (extraction.source_ID) q = q.where({ source_ID: extraction.source_ID });
  return (await db.run(q.orderBy('occurredAt asc', 'ID asc').limit(limit, offset))) || [];
}

/**
 * Achados dos eventos da página, já filtrados por matriz e piso de criticidade
 * (P4). O filtro é do BANCO, não em memória: é ele que decide também quais
 * eventos entram na evidência.
 *
 * @returns {Promise<Map<string, object[]>>} event_ID → achados
 */
async function loadFindings(db, cds, eventIds, { matrixId, criticalities } = {}) {
  const map = new Map();
  if (!eventIds.length) return map;
  const where = { event_ID: { in: eventIds } };
  if (matrixId) where.matrix_ID = matrixId;
  if (criticalities) where.criticality = { in: criticalities };
  const rows = await db.run(
    cds.ql.SELECT.from(FINDINGS).columns('ID', 'event_ID', 'rule_ID', 'matrix_ID', 'criticality').where(where)
  ) || [];
  for (const f of rows) {
    if (!map.has(f.event_ID)) map.set(f.event_ID, []);
    map.get(f.event_ID).push(f);
  }
  return map;
}

/**
 * Rótulos legíveis (regra, matriz, fonte) com cache por execução: o auditor lê
 * nome, não UUID. Só o que falta é consultado — o vocabulário de uma extração é
 * pequeno e estável, mesmo com milhões de linhas.
 */
async function ensureLabels(db, cds, labels, { ruleIds, matrixIds, sourceIds }) {
  const { SELECT } = cds.ql;
  const load = async (cache, entity, column, ids) => {
    const missing = [...new Set(ids)].filter((id) => id && !cache.has(id));
    if (!missing.length) return;
    const rows = await db.run(SELECT.from(entity).columns('ID', column).where({ ID: { in: missing } })) || [];
    for (const r of rows) cache.set(r.ID, r[column]);
    // ID sem linha (regra/matriz apagada depois do achado) fica cacheado como
    // ausente: o rótulo cai para o próprio ID em vez de reconsultar a cada linha.
    for (const id of missing) if (!cache.has(id)) cache.set(id, null);
  };
  await load(labels.rules, RULES, 'name', ruleIds);
  await load(labels.matrices, MATRICES, 'name', matrixIds);
  await load(labels.sources, SOURCES, 'destinationName', sourceIds);
}

const labelOf = (cache, id) => (id ? (cache.get(id) || id) : '');

/**
 * Linhas da planilha para UM evento — uma por achado, na ordem do header
 * (`XLSX_HEADERS`). Evento sem achado entra com uma linha só, com as colunas de
 * detecção vazias.
 */
function buildRows(event, findings, labels) {
  const parsed = safeParse(event.normalized);
  const occurredAt = event.occurredAt;
  const eventType = parsed?.eventType || '';
  const actor = event.actorId || parsed?.actorId || '';
  const source = labelOf(labels.sources, event.source_ID);

  if (!findings.length) return [[occurredAt, eventType, actor, '', '', '', source]];
  return findings.map((f) => [
    occurredAt,
    eventType,
    actor,
    f.criticality || '',
    labelOf(labels.rules, f.rule_ID),
    labelOf(labels.matrices, f.matrix_ID),
    source,
  ]);
}

function safeParse(json) {
  try { return JSON.parse(json); } catch { return null; }
}

/**
 * Linha do corpus: envelope mínimo + o `normalized` BRUTO. O JSON é reidratado
 * (e não embutido como string) para o corpus não sair com uma camada de escape
 * que todo consumidor teria de desfazer; ilegível segue como texto, porque
 * descartar o evento apagaria justamente o caso interessante.
 */
function corpusLine(event) {
  const parsed = safeParse(event.normalized);
  return {
    eventId: event.ID,
    occurredAt: event.occurredAt,
    sourceId: event.source_ID ?? null,
    normalized: parsed === null ? event.normalized : parsed,
  };
}

// ── Consumo (P8) ────────────────────────────────────────────────────────────

/**
 * Soma `delta` ao contador do período. UPSERT com guard otimista (o padrão do
 * orçamento da fonte em `scan.js`): sem `value` na condição, duas execuções
 * simultâneas leriam o mesmo valor e uma sobrescreveria a outra.
 *
 * Contador é telemetria/quota, nunca integridade do artefato: esgotar as
 * tentativas registra warn e SEGUE. Derrubar o job aqui reprocessaria a extração
 * inteira — e os objetos já estão no bucket.
 */
async function bumpCounter(db, cds, { period, metric, delta, logger = LOG, attempts = 5 }) {
  if (!delta) return true;
  const { SELECT, INSERT, UPDATE } = cds.ql;
  for (let i = 0; i < attempts; i++) {
    const row = await db.run(SELECT.one.from(COUNTERS).columns('value').where({ period, metric }));
    if (!row) {
      try {
        await db.run(INSERT.into(COUNTERS).entries({ period, metric, value: delta }));
        return true;
      } catch (e) {
        if (!isUniqueViolation(e)) throw e;
        continue;   // outra transação criou a linha entre o SELECT e o INSERT
      }
    }
    // `Number` antes do guard: Integer64 pode chegar como string/BigInt do
    // adaptador, e comparar texto com coluna numérica não é portável.
    const current = Number(row.value ?? 0);
    const res = await db.run(UPDATE(COUNTERS).set({ value: current + delta }).where({ period, metric, value: current }));
    if (affectedRows(res, logger) === 1) return true;
  }
  logger.warn?.(`[export] contador '${metric}' de ${period} não pôde ser somado (+${delta}) — concorrência`);
  return false;
}

// ── Execução ────────────────────────────────────────────────────────────────

/**
 * Materializa os dois artefatos. Devolve o que o fecho grava em `Extractions`.
 */
async function materialize(db, cds, deps, { extraction, prefix, nowMs, logger, signal }) {
  const limits = { page: pageSize(), perFile: maxRowsPerFile(), abs: maxRowsAbs() };
  const extractionId = extraction.ID;
  const evidenceExpiresAt = iso(nowMs + evidenceRetentionDays() * DAY_MS);
  const corpusExpiresAt = iso(nowMs + corpusRetentionDays() * DAY_MS);
  const now = iso(nowMs);

  const matrixId = extraction.matrix_ID || null;
  const criticalities = extraction.criticality ? atOrAbove(extraction.criticality) : null;
  // Com filtro de detecção, evento sem achado qualificado não é evidência do que
  // foi pedido — fica fora dos DOIS artefatos.
  const detectionFiltered = Boolean(matrixId || criticalities);

  const labels = { rules: new Map(), matrices: new Map(), sources: new Map() };

  /**
   * O worker já desistiu deste job (teto de runtime estourado ou lease perdida)
   * e a tentativa seguinte pode estar EM VOO sobre as mesmas chaves. Lançar aqui
   * cai no `catch` abaixo, que aborta os uploads e deixa tudo PENDING para o
   * sweep — continuar escreveria bytes que ninguém mais espera e ainda somaria
   * o consumo de uma execução que não é a autoritativa.
   */
  const assertNotAborted = () => {
    if (signal?.aborted) throw new Error('[export] abortado pelo worker (teto de runtime ou lease perdida)');
  };

  // Os dois artefatos nascem ANTES da primeira página: o par da execução existe
  // mesmo quando a janela não devolve evento nenhum (uma planilha só com header
  // é a resposta "nada detectado", e é assinável; um artefato ausente seria
  // indistinguível de job que morreu). Antes do primeiro byte, porém, vale a
  // mesma pergunta: um job que já perdeu a lease não abre artefato nenhum.
  assertNotAborted();
  const corpus = await openPart(db, cds, deps, {
    extractionId, artifactType: 'CORPUS_NDJSON', part: 1,
    objectKey: corpusKey(prefix, extractionId),
    expiresAt: corpusExpiresAt, contentType: NDJSON_CONTENT_TYPE,
    makeWriter: (stream) => deps.createNdjsonWriter(stream), logger,
  });

  let xlsxPart = 0;
  let xlsx = null;
  let rowsInPart = 0;
  let xlsxRows = 0;
  let xlsxBytes = 0;
  // Sem inicializador (ao contrário de xlsxBytes, que acumula com +=): o corpus
  // é parte única, atribuída no fecho do try — e o catch relança, então nenhum
  // caminho lê esta variável antes da atribuição.
  let corpusBytes;
  let eventCount = 0;
  let findingCount = 0;
  let omittedReason = null;
  let pages = 0;

  const openXlsx = async () => {
    assertNotAborted();
    xlsxPart += 1;
    xlsx = await openPart(db, cds, deps, {
      extractionId, artifactType: 'EVIDENCE_XLSX', part: xlsxPart,
      objectKey: evidenceKey(prefix, extractionId, xlsxPart),
      expiresAt: evidenceExpiresAt, contentType: XLSX_CONTENT_TYPE,
      makeWriter: (stream) => deps.createXlsxWriter(stream, { headers: excel.XLSX_HEADERS }),
      logger,
    });
    rowsInPart = 0;
  };
  const closeXlsx = async () => {
    if (!xlsx) return;
    const r = await xlsx.close();
    xlsxBytes += r.sizeBytes;
    xlsx = null;
  };
  /** Parte em voo que não vai mais ser usada: aborta o upload e some. */
  const discardXlsx = async () => {
    if (!xlsx) return;
    await xlsx.destroy();
    xlsx = null;
  };

  try {
    await openXlsx();

    for (let offset = 0; ; offset += limits.page) {
      assertNotAborted();
      const page = await deps.readEvents(db, cds, { extraction, offset, limit: limits.page });
      if (!page.length) break;
      pages += 1;

      const byEvent = await deps.loadFindings(db, cds, page.map((e) => e.ID), { matrixId, criticalities });
      await ensureLabels(db, cds, labels, {
        ruleIds: [...byEvent.values()].flat().map((f) => f.rule_ID),
        matrixIds: [...byEvent.values()].flat().map((f) => f.matrix_ID),
        sourceIds: page.map((e) => e.source_ID),
      });

      for (const event of page) {
        const findings = byEvent.get(event.ID) || [];
        if (detectionFiltered && !findings.length) continue;

        eventCount += 1;
        findingCount += findings.length;
        await corpus.writer.addLine(corpusLine(event));

        if (omittedReason) continue;   // o corpus segue; a planilha já desistiu
        for (const row of buildRows(event, findings, labels)) {
          if (xlsxRows >= limits.abs) {
            omittedReason = `dataset acima do teto de ${limits.abs} linhas do XLSX — `
              + 'evidência omitida; o corpus NDJSON tem os eventos completos (ADR-0009)';
            logger.warn?.(`[export] extração ${extractionId}: ${omittedReason}`);
            // A parte em voo morre AQUI: terminá-la gastaria banda com bytes que
            // o janitor apagaria em seguida. As partes já `STORED` voltam a
            // PENDING no fecho, pelo mesmo caminho.
            await discardXlsx();
            break;
          }
          if (rowsInPart >= limits.perFile) {
            await closeXlsx();
            await openXlsx();
          }
          xlsx.writer.addRow(row);
          rowsInPart += 1;
          xlsxRows += 1;
        }
      }

      if (page.length < limits.page) break;
    }

    await closeXlsx();
    corpusBytes = (await corpus.close()).sizeBytes;
  } catch (e) {
    // Aborta o que estiver em voo. Nunca `close()`: fechar marcaria STORED um
    // artefato TRUNCADO, e o `getDownloadUrl` o entregaria como se fosse a
    // evidência inteira. PENDING é o estado honesto — e é o que o sweep limpa.
    await discard(xlsx, logger);
    await discard(corpus, logger);
    throw e;
  }

  const xlsxParts = omittedReason ? 0 : xlsxPart;
  // Partes que este run não reescreveu (tentativa anterior mais longa, ou a
  // planilha inteira quando omitida) descrevem conteúdo que não existe mais:
  // voltam a PENDING e o janitor apaga os bytes (P7 — único apagador).
  const res = await db.run(
    cds.ql.UPDATE(REGISTRY)
      .set({ status: 'PENDING', sizeBytes: null, sha256: null, modifiedAt: iso(Date.now()) })
      .where({ extraction_ID: extractionId, artifactType: 'EVIDENCE_XLSX', status: 'STORED', part: { '>': xlsxParts } })
  );
  const abandonedParts = affectedRows(res, logger);
  if (abandonedParts) {
    logger.info?.(`[export] extração ${extractionId}: ${abandonedParts} parte(s) XLSX devolvida(s) ao sweep`);
  }

  return {
    eventCount,
    findingCount,
    xlsxParts,
    xlsxOmittedReason: omittedReason,
    // Bytes que SOBREVIVEM ao fecho: a planilha omitida vai ser apagada, e
    // cobrá-la do tenant seria cobrar por um objeto que ele nunca terá.
    storageBytes: corpusBytes + (omittedReason ? 0 : xlsxBytes),
    pages,
  };
}

/** Aborta uma parte em voo sem deixar a falha original ser substituída por esta. */
async function discard(part, logger = LOG) {
  if (!part) return;
  try { await part.destroy(); } catch (e) { logger.warn?.(`[export] aborto de ${part.objectKey}: ${e.message}`); }
}

/**
 * Executor do kind EXPORT — contrato do registry (`srv/worker/executors.js`).
 */
async function executor(job, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  // `signal` é o ÚNICO mecanismo de parada do worker: o `loop.js` corre
  // `Promise.race([executor, capped])` e, ao estourar o `runtimeCapSeconds` ou
  // perder a lease, só ABORTA o controller e devolve o job à fila — a promessa
  // deste executor continua viva. Ignorá-lo faz a tentativa seguinte rodar a
  // MESMA extração em paralelo, sobre as mesmas chaves e as mesmas linhas do
  // registry (medido em 2026-08-09: `exportRuns` = 2 e `storageBytes` dobrado
  // para UM pedido, com o run abandonado sobrescrevendo o autoritativo).
  const { db, tenant, logger = LOG, signal } = ctx;
  const cds = deps.cds;
  const { SELECT, UPDATE } = cds.ql;

  const extractionId = parsePayload(job.payload).extraction;
  if (!extractionId) throw new Error('[export] payload sem `extraction` — o job não sabe o que materializar');

  const row = await db.run(SELECT.one.from(EXTRACTIONS).where({ ID: extractionId }));
  if (!row) throw asError(entityNotFoundById('Extraction', extractionId));
  if (row.status === 'COMPLETED') {
    // Job duplicado ou re-executado após o fecho: refazer sobrescreveria os
    // objetos de um histórico já entregue (P10 do master — nada sobrescreve nada).
    logger.info?.(`[export] extração ${extractionId} já COMPLETED — nada a fazer`);
    return;
  }

  // Sem tenant não há prefixo, e sem prefixo não existe chave legítima
  // (ADR-0008). Falha alta: é defeito de topologia, nunca dado do usuário.
  if (!tenant) throw new Error('[export] ctx.tenant ausente — prefixo de tenant é obrigatório (ADR-0008)');
  const prefix = deps.storage.tenantPrefix(tenant);

  const nowMs = Date.now();
  const extraction = {
    ...row,
    windowFrom: toIso(row.windowFrom, 'windowFrom'),
    windowTo: toIso(row.windowTo, 'windowTo'),
  };

  // Retomada: nada é apagado (ver cabeçalho — o DELETE daqui levava a trilha
  // junto pela composição). As linhas da tentativa anterior são recicladas pelo
  // `beginObject`, e o que sobrar fica PENDING para o janitor.
  await db.run(UPDATE(EXTRACTIONS).set({ status: 'RUNNING', error: null, modifiedAt: iso(nowMs) }).where({ ID: extractionId }));

  try {
    const out = await materialize(db, cds, deps, { extraction, prefix, nowMs, logger, signal });

    // Fecho IDEMPOTENTE por extração (`status != 'COMPLETED'` no predicado): um
    // run que o worker abandonou e que chega atrasado — o `signal` corta o laço,
    // mas não a chamada de banco já em voo — não pode re-fechar por cima do run
    // autoritativo nem, sobretudo, re-cobrar o consumo. Contador só quando ESTE
    // run foi o que fechou.
    const res = await db.run(UPDATE(EXTRACTIONS).set({
      status: 'COMPLETED',
      eventCount: out.eventCount,
      findingCount: out.findingCount,
      xlsxParts: out.xlsxParts,
      xlsxOmittedReason: out.xlsxOmittedReason,
      error: null,
      modifiedAt: iso(Date.now()),
    }).where({ ID: extractionId, status: { '!=': 'COMPLETED' } }));

    if (affectedRows(res, logger) !== 1) {
      logger.warn?.(`[export] extração ${extractionId} já estava COMPLETED no fecho — `
        + 'execução concorrente/abandonada; consumo NÃO recontado');
      return;
    }

    const period = iso(nowMs).slice(0, 7);   // 'YYYY-MM'
    await bumpCounter(db, cds, { period, metric: 'exportRuns', delta: 1, logger });
    await bumpCounter(db, cds, { period, metric: 'storageBytes', delta: out.storageBytes, logger });

    logger.info?.(
      `[export] extração ${extractionId} COMPLETED events=${out.eventCount} findings=${out.findingCount} `
      + `xlsxParts=${out.xlsxParts} pages=${out.pages} bytes=${out.storageBytes}`
      + (out.xlsxOmittedReason ? ' (XLSX omitido)' : '')
    );
  } catch (e) {
    // `FAILED` só quando a fila NÃO vai mais tentar: com tentativa restante o
    // histórico continua RUNNING (é retomável), e anunciar falha definitiva ali
    // mandaria o auditor refazer um pedido que ainda está de pé.
    const terminal = Number(job.attempts) >= Number(job.maxAttempts);
    // O predicado repete o estado esperado, como o fecho de `:678` e o janitor
    // (`janitor.js:260`): um run que o worker abandonou e que morre ATRASADO
    // encontra a extração já fechada pelo run autoritativo, e gravar FAILED por
    // cima desfaria, para o auditor, um artefato entregue.
    await db.run(UPDATE(EXTRACTIONS).set({
      status: terminal ? 'FAILED' : 'RUNNING',
      error: String(e.message || e).slice(0, 1000),
      modifiedAt: iso(Date.now()),
    }).where({ ID: extractionId, status: { in: ['QUEUED', 'RUNNING'] } }));
    throw e;   // a fila decide retry × terminal
  }
}

const defaultDeps = {
  cds: require('@sap/cds'),
  storage,
  createXlsxWriter: (stream, options) => excel.createXlsxWriter(stream, options),
  createNdjsonWriter: (stream) => ndjson.createNdjsonWriter(stream),
  readEvents,
  loadFindings,
};

module.exports = {
  executor,
  defaultDeps,
  createMeter,
  readEvents,
  bumpCounter,
  evidenceKey,
  corpusKey,
  extractionIdFromKey,
  XLSX_CONTENT_TYPE,
};
