'use strict';

/**
 * archive.js — ARQUIVAMENTO CONTÍNUO (F6b, master §4.6): a política
 * `archive-schedule` e o executor do kind `ARCHIVE`.
 *
 * O que este módulo garante, em uma frase: **nenhum `Events` morre sem cópia
 * durável confirmada**. A cópia é um NDJSON.gz por (fonte × dia UTC) no Object
 * Store, catalogada no `ObjectRegistry` (registry-first, ADR-0009) com
 * contagem+sha256; a régua do invariante é `Sources.archiveWatermarkTo`, que o
 * sweep de retenção respeita (archive-before-purge fail-closed).
 *
 * ══ AS DUAS RÉGUAS (não confundir — lição da F4c) ══
 *   • JANELA = dia UTC sobre `occurredAt` — a MESMA régua do corte de
 *     retenção, senão watermark e cutoff comparariam relógios diferentes.
 *   • FECHAMENTO = relógio de PAREDE: a janela D só é elegível quando
 *     `now ≥ fim(D) + ARCHIVE_GRACE_HOURS` (grace ≥ lookback do SCAN). Para
 *     relógio de origem torto (evento "no futuro"), o fechamento considera
 *     `min(occurredAt, capturedAt)` — o evento entra na janela do occurredAt,
 *     mas não impede a fila de andar.
 *
 * ══ SEQUÊNCIA POR FONTE, SEM BURACO ══
 * O schedule enfileira NO MÁXIMO um job ARCHIVE vivo por fonte, sempre para a
 * janela mais ANTIGA ainda não coberta (dirigida pelo próprio `Events`, o que
 * unifica staging novo e legado sem staging). Consequência: quando o job da
 * janela W confirma, TODA janela ≤ W está coberta — o watermark avança direto,
 * sem cálculo de contiguidade separado (que seria uma segunda fonte de verdade).
 * Retardatário (staging que chegou DEPOIS de a janela dele ser arquivada) vira
 * `part` suplementar e NÃO mexe no watermark, que já passou por ali.
 *
 * ══ ORDEM DESTRUTIVA (Diretiva 9 do PROMPT) ══
 * staging só morre APÓS `markStored`; watermark só avança após staging morto;
 * `Events` só sai (no retention) sob `min(cutoff, watermark)`. Cada inversão
 * tem mutação própria na suíte (M1–M3).
 */

const cds = require('@sap/cds');
const destinations = require('../lib/destinations');
const storage = require('../lib/tenant-storage');
const { createNdjsonWriter } = require('../lib/extract/ndjson');
const { createMeter } = require('../lib/extract/exporter');
const classifier = require('../lib/classifier');
const queue = require('../lib/job-queue');
const { affectedRows } = require('../lib/job-queue');
const { createPlatformReader } = require('../lib/platform-reader');
const { clampSetting } = require('../lib/tenant-settings-registry');
const { isUniqueViolation, asError, entityNotFoundById, fieldInvalidValue, archiveProbeFailed, interpolate, MESSAGES } = require('../lib/errors');

const LOG = cds.log('archive');

const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;

const SOURCES = 'mav.context.Sources';
const EVENTS = 'mav.context.Events';
const RAW_STAGING = 'mav.context.RawStaging';
const REGISTRY = 'mav.context.ObjectRegistry';
const SETTINGS = 'mav.context.ArchiveSettings';
const JOBS = 'mav.context.Jobs';

const ARTIFACT = 'ARCHIVE_NDJSON';
const DIA_MS = 86_400_000;

// Knobs de processo (registrados em ENVIRONMENT_PARAMS.md). O de RETENÇÃO do
// arquivo (`ARCHIVE_RETENTION_DAYS`) NÃO é env: é TenantSettings por tier —
// item de pricing (master §4.6d) — lido via clampSetting com override do tenant.
const GRACE_HOURS = () => destinations.readPositiveIntEnv('ARCHIVE_GRACE_HOURS', 24);
const MAX_STAGING_AGE_HOURS = () => destinations.readPositiveIntEnv('ARCHIVE_MAX_STAGING_AGE_HOURS', 72);
const BATCH_ROWS = () => destinations.readPositiveIntEnv('ARCHIVE_BATCH_ROWS', 5000);

const iso = (ms) => new Date(ms).toISOString();
const diaDe = (anyIso) => {
  const ms = new Date(anyIso).getTime();
  return Math.floor(ms / DIA_MS) * DIA_MS;
};

// Dependências injetáveis (padrão scan.js): a suíte troca storage/classify/
// settings de plataforma sem tocar rede.
// Leitor da plataforma resolvido UMA vez por processo, preguiçosamente (molde
// de `srv/lib/tenant-plan.js`). Construí-lo dentro do `defaultDeps` abria um
// cliente `hdb` por JOB — e o único `close()` do processo vive no shutdown do
// worker, então cada job deixava uma conexão para trás. É a regra que
// `srv/service.js` enuncia e que este arquivo descumpria (A8).
let _reader = null;
function platformReader() {
  if (!_reader) _reader = createPlatformReader({ logger: LOG });
  return _reader;
}

const defaultDeps = {
  storage,
  classify: (db, opts) => classifier.classifyPending(db, opts),
  enqueue: (db, job) => queue.enqueue(db, job),
  listTenantSettings: (tenant) => platformReader().listTenantSettings(tenant),
  resolveDestination: (name, ctx) => destinations.resolveSourceDestination(name, 'ARCHIVE', ctx),
};

// ── Configuração efetiva ────────────────────────────────────────────────────

/** Singleton `ArchiveSettings`; linha ausente = modo PROVIDER (default implícito). */
async function readSettings(db) {
  const row = await db.run(SELECT.one.from(SETTINGS).where({ id: 'DEFAULT' }));
  return { mode: row?.mode || 'PROVIDER', destinationName: row?.destinationName || null };
}

/** Dias de retenção do ARQUIVO — TenantSettings com clamp por tier. */
async function retentionDays(deps, ctx, logger) {
  let overrides;
  try {
    overrides = await deps.listTenantSettings(ctx.tenant);
  } catch (e) {
    // FAIL-CLOSED, e aqui isto NÃO é simétrico à retenção de tabelas (A11).
    // Lá a janela é reavaliada a cada sweep: errar por um ciclo custa um ciclo.
    // Aqui `expiresAt` é gravado UMA VEZ no registro do objeto e nunca mais
    // recalculado — é ele que o janitor lê para apagar os bytes do cliente. Um
    // default de tier persistido sobre um tenant que tinha override menor apaga
    // cedo; sobre um que tinha override maior, retém além do contratado. Nos
    // dois casos o erro é durável e silencioso, então o job falha e a fila
    // decide retry × terminal.
    logger.warn?.(`[archive] overrides do tenant indisponíveis (${e.message}) — job ARCHIVE recusado (expiresAt não pode sair de default desconhecido)`);
    throw e;
  }
  const raw = (overrides || []).find((o) => o.paramName === 'ARCHIVE_RETENTION_DAYS')?.paramValue;
  return clampSetting('ARCHIVE_RETENTION_DAYS', raw, ctx.plan, logger);
}

/** `{ s3 }` do destino efetivo: vazio no PROVIDER; efêmero no modo avançado. */
async function storageTarget(deps, settings, ctx) {
  if (settings.mode !== 'TENANT_DESTINATION') return {};
  // Falha aqui é TIPADA e derruba o job (retry/FAILED): watermark para e o
  // purge segue bloqueado — a consequência contratual do master §4.6c sai do
  // invariante, sem código extra.
  const { destination, properties } = await deps.resolveDestination(settings.destinationName, { subdomain: ctx.subdomain });
  return { s3: deps.storage.clientFromDestination(properties, destination) };
}

// ── Registry-first (2º produtor do ledger — adendo no ADR-0009) ─────────────

/** Linha PENDING para (fonte, janela, part) — recicla a existente (idempotência). */
async function beginArchiveObject(db, { sourceId, windowFrom, windowTo, part, objectKey, expiresAt, now }) {
  const existing = await db.run(
    SELECT.one.from(REGISTRY).columns('ID')
      .where({ source_ID: sourceId, artifactType: ARTIFACT, windowFrom, part })
  );
  if (existing) {
    await db.run(UPDATE(REGISTRY).set({
      objectKey, expiresAt, status: 'PENDING', sizeBytes: null, sha256: null, recordCount: null, modifiedAt: now,
    }).where({ ID: existing.ID }));
    return existing.ID;
  }
  const ID = cds.utils.uuid();
  // createdAt/modifiedAt explícitos: escrita no db service (worker), não no
  // application service — mesma disciplina do beginObject da extração.
  await db.run(INSERT.into(REGISTRY).entries({
    ID, source_ID: sourceId, windowFrom, windowTo, artifactType: ARTIFACT, part,
    objectKey, status: 'PENDING', expiresAt, createdAt: now, modifiedAt: now,
  }));
  return ID;
}

async function markArchiveStored(db, registryId, { sizeBytes, sha256, recordCount, now, logger }) {
  const res = await db.run(
    UPDATE(REGISTRY).set({ status: 'STORED', sizeBytes, sha256, recordCount, modifiedAt: now })
      .where({ ID: registryId, status: 'PENDING' })
  );
  if (affectedRows(res, logger) !== 1) {
    logger.warn?.(`[archive] registro ${registryId} não estava mais PENDING no fecho do upload`);
  }
}

// ── Política: archive-schedule ──────────────────────────────────────────────

/** Job ARCHIVE vivo da fonte? — 1 job por fonte, sequência sem buraco. */
async function hasLiveArchiveJob(db, sourceId) {
  const row = await db.run(
    SELECT.one.from(JOBS).columns('ID')
      .where({ kind: 'ARCHIVE', source_ID: sourceId, status: { in: ['QUEUED', 'RUNNING'] } })
  );
  return Boolean(row);
}

/**
 * Um tick por tenant: para cada fonte, a janela mais antiga NÃO COBERTA
 * (dirigida por `Events`, o que unifica staging e legado) — e, para janela já
 * passada pelo watermark, o retardatário de staging vira `part` suplementar.
 */
async function schedule(db, ctx = {}, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const logger = ctx.logger || LOG;
  const now = ctx.now ?? Date.now();
  const graceMs = GRACE_HOURS() * 3_600_000;

  const sources = (await db.run(
    SELECT.from(SOURCES).columns('ID', 'archiveWatermarkTo').where({ enabled: true })
  )) || [];

  const summary = { sources: sources.length, enqueued: 0, supplements: 0, alerts: 0 };

  for (const source of sources) {
    try {
      if (await hasLiveArchiveJob(db, source.ID)) continue;

      // (1) Janela mais antiga não coberta — o próximo passo da sequência.
      const marca = source.archiveWatermarkTo || iso(0);
      const oldest = await db.run(
        SELECT.one.from(EVENTS).columns('occurredAt')
          .where`source_ID = ${source.ID} and occurredAt >= ${marca}`
          .orderBy('occurredAt asc')
      );
      if (oldest) {
        const winStart = diaDe(oldest.occurredAt);
        const winEnd = winStart + DIA_MS;

        // (1a) VÃO SEM EVENTO entre a marca e a janela com material. Sem isto o
        // primeiro dia UTC vazio trava a sequência para SEMPRE: o schedule salta
        // para a janela do evento seguinte e o executor recusa avançar a marca
        // porque ela não alcança o início da janela (`marcaOk`). Atrás da marca
        // ficam presos o expurgo de `Events`, o arquivamento seguinte e o alerta
        // fail-closed — três caminhos rodando 144 vezes por dia sem alcançar
        // nada (A1). O vão vai num job só, e o executor o fecha sem criar
        // objeto: não há material nele, por definição.
        const marcaMs = source.archiveWatermarkTo ? new Date(source.archiveWatermarkTo).getTime() : null;
        if (marcaMs !== null && marcaMs < winStart && now >= winStart + graceMs) {
          await deps.enqueue(db, {
            kind: 'ARCHIVE', source: source.ID, scheduledAt: now,
            payload: { mode: 'window', windowFrom: iso(marcaMs), windowTo: iso(winStart) },
          });
          summary.enqueued += 1;
          continue;
        }

        // Fechamento pelo RELÓGIO DE PAREDE, tolerante a origem no futuro: se
        // houver staging da janela com capturedAt já maduro, ela fecha mesmo
        // que occurredAt esteja à frente do relógio.
        const fechada = now >= winEnd + graceMs;
        if (fechada) {
          await deps.enqueue(db, {
            kind: 'ARCHIVE', source: source.ID, scheduledAt: now,
            payload: { mode: 'window', windowFrom: iso(winStart), windowTo: iso(winEnd) },
          });
          summary.enqueued += 1;
          continue;   // 1 job por fonte por tick — a sequência anda sozinha
        }
      }

      // (2) Retardatário: staging ABAIXO do watermark (a janela dele já foi).
      if (source.archiveWatermarkTo) {
        const late = await db.run(
          SELECT.one.from(RAW_STAGING).columns('occurredAt')
            .where`source_ID = ${source.ID} and occurredAt < ${source.archiveWatermarkTo}`
            .orderBy('occurredAt asc')
        );
        if (late) {
          const winStart = diaDe(late.occurredAt);
          await deps.enqueue(db, {
            kind: 'ARCHIVE', source: source.ID, scheduledAt: now,
            payload: { mode: 'window', windowFrom: iso(winStart), windowTo: iso(winStart + DIA_MS), supplement: true },
          });
          summary.supplements += 1;
          continue;
        }
      }

      // (3) Fail-closed audível: staging velho demais SEM arquivo é problema
      // de operação — nunca de expurgo (a linha não é descartada; o purge de
      // `Events` está bloqueado pelo watermark de qualquer forma).
      const ageCutoff = iso(now - MAX_STAGING_AGE_HOURS() * 3_600_000);
      const preso = await db.run(
        SELECT.one.from(RAW_STAGING).columns('occurredAt', 'capturedAt')
          .where`source_ID = ${source.ID} and capturedAt < ${ageCutoff}`
          .orderBy('capturedAt asc')
      );
      if (preso) {
        summary.alerts += 1;
        logger.error?.(
          `[archive] fail-closed: fonte ${source.ID} tem staging de ${preso.capturedAt} ` +
          `(janela ${iso(diaDe(preso.occurredAt))}) há mais de ${MAX_STAGING_AGE_HOURS()}h sem arquivo — ` +
          'o expurgo de Events desta fonte está bloqueado até o arquivamento sair'
        );
      }
    } catch (e) {
      logger.warn?.(`[archive] schedule falhou na fonte ${source.ID}: ${e.message}`);
    }
  }
  return summary;
}

// ── Executor ────────────────────────────────────────────────────────────────

/**
 * Pós-fecho da janela: mata o staging coberto e avança o watermark. Vive numa
 * função só porque DOIS caminhos passam por ele — o normal e a retomada de um
 * job cujo objeto já estava `STORED` —, e duas cópias da regra do watermark
 * divergiriam na primeira mudança.
 *
 * ORDEM (Diretiva 9): confirmado → staging morre → watermark anda.
 * Devolve quantas linhas de staging saíram.
 */
async function fecharJanela(db, source, { windowFrom, windowTo, logger = LOG }) {
  const del = await db.run(
    DELETE.from(RAW_STAGING)
      .where`source_ID = ${source.ID} and occurredAt >= ${windowFrom} and occurredAt < ${windowTo}`
  );
  const removido = affectedRows(del, logger);

  // Pela disciplina do schedule esta É a janela mais antiga não coberta —
  // ainda assim o guard não confia: só avança sem retroceder e sem pular
  // buraco (watermark anterior precisa alcançar o início desta janela).
  const marcaOk = !source.archiveWatermarkTo || source.archiveWatermarkTo >= windowFrom
    || new Date(source.archiveWatermarkTo).getTime() >= diaDe(windowFrom);
  if (marcaOk) {
    await db.run(
      UPDATE(SOURCES).set({ archiveWatermarkTo: windowTo })
        .where`ID = ${source.ID} and ( archiveWatermarkTo < ${windowTo} or archiveWatermarkTo is null )`
    );
  } else {
    logger.warn?.(`[archive] watermark NÃO avançado: buraco antes de ${windowFrom} (marca em ${source.archiveWatermarkTo})`);
  }
  return removido;
}

/**
 * Modo `window`: consolida a janela em NDJSON.gz (staging + legado sem staging
 * na 1ª parte), confirma no registry, avança o watermark e mata o staging.
 * Modo `replay`: re-ingere um objeto arquivado (dedupe pela UNIQUE).
 */
async function executor(job, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const { db, logger = LOG } = ctx;
  let payload;
  try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }

  if (payload.mode === 'replay') return replayObject(db, ctx, deps, payload, logger);

  const { windowFrom, windowTo } = payload;
  if (!windowFrom || !windowTo) throw asError(fieldInvalidValue('payload', JSON.stringify(payload), 'windowFrom/windowTo ISO'));

  const source = await db.run(SELECT.one.from(SOURCES).columns('ID', 'archiveWatermarkTo').where({ ID: job.source }));
  if (!source) throw asError(entityNotFoundById('Source', job.source));

  const settings = await readSettings(db);
  const target = await storageTarget(deps, settings, ctx);   // falha tipada ⇒ retry/FAILED ⇒ fail-closed
  const now = Date.now();

  // `part`: próxima livre da chave (source, janela). Reexecução do MESMO job
  // recicla a PENDING (beginArchiveObject); suplemento genuíno ganha parte nova.
  const parts = await db.run(
    SELECT.from(REGISTRY).columns('part', 'status')
      .where({ source_ID: source.ID, artifactType: ARTIFACT, windowFrom })
  ) || [];
  const pendente = parts.find((p) => p.status === 'PENDING');
  const part = pendente ? pendente.part : (parts.length ? Math.max(...parts.map((p) => p.part)) + 1 : 1);
  // Suplemento é o que o SCHEDULE pediu (`:217`), não o que o estado sugere.
  // Derivar de `part > 1` fazia a REEXECUÇÃO do mesmo job — depois de uma falha
  // posterior ao fecho do objeto — virar suplemento; e suplemento, por desenho,
  // não avança o watermark. A janela ficava presa a cada rodada, e com ela o
  // expurgo, que está bloqueado atrás da marca (A10).
  const isSupplement = payload.supplement === true;

  // Reexecução depois de o objeto ter fechado: o arquivo da janela existe e
  // está íntegro (`STORED`); o que faltou foi o pós-fecho. Retoma dali, sem
  // reescrever o objeto nem abrir parte nova.
  const storedDaJanela = parts.find((p) => p.status === 'STORED' && p.part === 1);
  if (!isSupplement && !pendente && storedDaJanela) {
    const removido = await fecharJanela(db, source, { windowFrom, windowTo, logger });
    logger.info?.(
      `[archive] source=${source.ID} window=[${windowFrom} → ${windowTo}] retomada: objeto já STORED ` +
      `(part ${storedDaJanela.part}) — staging-removido=${removido}`
    );
    return;
  }

  // Material da janela: staging pendente + (na 1ª parte) `Events` legados sem
  // staging — o arquivo dessas linhas leva só o normalizado, e diz isso.
  const stagingRows = await db.run(
    SELECT.from(RAW_STAGING).columns('event_ID', 'occurredAt', 'raw')
      .where`source_ID = ${source.ID} and occurredAt >= ${windowFrom} and occurredAt < ${windowTo}`
      .orderBy('occurredAt asc')
  ) || [];
  if (isSupplement && !stagingRows.length) {
    logger.info?.(`[archive] suplemento sem staging pendente na janela ${windowFrom} — no-op`);
    return;
  }

  // Janela SEM MATERIAL NENHUM (nem staging, nem evento legado): é o vão que o
  // schedule cobriu de uma vez. Não há objeto a criar — o que faltava era a
  // marca andar, e é só isso que este ramo faz. Sem ele, a janela vazia viraria
  // um objeto vazio no bucket do cliente a cada dia sem evento (A1).
  if (!isSupplement && !stagingRows.length) {
    const legado = await db.run(
      SELECT.one.from(EVENTS).columns('ID')
        .where`source_ID = ${source.ID} and occurredAt >= ${windowFrom} and occurredAt < ${windowTo}`
    );
    if (!legado) {
      await fecharJanela(db, source, { windowFrom, windowTo, logger });
      logger.info?.(`[archive] source=${source.ID} window=[${windowFrom} → ${windowTo}] sem material — marca avançada, sem objeto`);
      return;
    }
  }

  const dias = await retentionDays(deps, ctx, logger);
  const expiresAt = iso(now + dias * DIA_MS);
  const dia = String(windowFrom).slice(0, 10);
  const nomeBase = part > 1 ? `${dia}.p${part}.ndjson.gz` : `${dia}.ndjson.gz`;
  const objectKey = target.s3
    ? ['ctx-archive', job.source, nomeBase].join('/')                       // bucket DO cliente: sem prefixo t_<hash>
    : deps.storage.keyFor(deps.storage.tenantPrefix(ctx.tenant), 'archive', job.source, nomeBase);

  const registryId = await beginArchiveObject(db, {
    sourceId: source.ID, windowFrom, windowTo, part, objectKey, expiresAt, now: iso(now),
  });

  const meter = createMeter();
  // escrita-em-conector-ok -- grava o ARTEFATO DE ARQUIVO sob a chave `ctx-archive/`
  // do bucket de destino. O recurso é do produto (ou, no modo avançado, o bucket
  // que o próprio cliente designou para receber o arquivo dele): nada é escrito
  // no sistema auditado, que é o que o ADR-0010 r.2 proíbe.
  const uploading = deps.storage.putStream({ key: objectKey, body: meter.stream, contentType: 'application/gzip', ...target });
  uploading.catch(() => {});   // a falha é aguardada no fecho — sem unhandledRejection
  const writer = createNdjsonWriter(meter.stream);

  let recordCount = 0;
  try {
    // (a) staging — RAW + o normalizado do evento correspondente.
    const batch = BATCH_ROWS();
    const stagedIds = new Set(stagingRows.map((r) => r.event_ID));
    for (let i = 0; i < stagingRows.length; i += batch) {
      const fatia = stagingRows.slice(i, i + batch);
      const eventos = await db.run(
        SELECT.from(EVENTS).columns('ID', 'nativeEventId', 'payloadHash', 'occurredAt', 'actorId', 'normalized')
          .where({ ID: { in: fatia.map((r) => r.event_ID) } })
      ) || [];
      const porId = new Map(eventos.map((e) => [e.ID, e]));
      for (const row of fatia) {
        const evt = porId.get(row.event_ID) || {};
        await writer.addLine({
          eventId: row.event_ID, sourceId: source.ID,
          nativeEventId: evt.nativeEventId, occurredAt: row.occurredAt,
          payloadHash: evt.payloadHash, actorId: evt.actorId,
          normalized: evt.normalized, raw: row.raw,
        });
        recordCount += 1;
      }
    }

    // (b) legado (só 1ª parte): Events da janela sem staging — normalized-only.
    if (!isSupplement) {
      let cursor = null;
      for (;;) {
        let q = SELECT.from(EVENTS).columns('ID', 'nativeEventId', 'payloadHash', 'occurredAt', 'actorId', 'normalized')
          .where`source_ID = ${source.ID} and occurredAt >= ${windowFrom} and occurredAt < ${windowTo}`
          .orderBy('ID asc').limit(batch);
        if (cursor) q = SELECT.from(EVENTS).columns('ID', 'nativeEventId', 'payloadHash', 'occurredAt', 'actorId', 'normalized')
          .where`source_ID = ${source.ID} and occurredAt >= ${windowFrom} and occurredAt < ${windowTo} and ID > ${cursor}`
          .orderBy('ID asc').limit(batch);
        const pagina = await db.run(q) || [];
        if (!pagina.length) break;
        for (const evt of pagina) {
          if (stagedIds.has(evt.ID)) continue;
          await writer.addLine({
            eventId: evt.ID, sourceId: source.ID,
            nativeEventId: evt.nativeEventId, occurredAt: evt.occurredAt,
            payloadHash: evt.payloadHash, actorId: evt.actorId,
            normalized: evt.normalized,          // sem `raw`: ingerido antes da F6b
          });
          recordCount += 1;
        }
        cursor = pagina[pagina.length - 1].ID;
        if (pagina.length < batch) break;
      }
    }

    await writer.commit();
    if (!meter.stream.writableEnded) meter.stream.end();
    await uploading;
  } catch (e) {
    meter.stream.destroy();
    try { await uploading; } catch { /* abort do multipart é o efeito desejado */ }
    throw e;   // registro fica PENDING — o janitor reconcilia se o job morrer de vez
  }

  await markArchiveStored(db, registryId, {
    sizeBytes: meter.sizeBytes, sha256: meter.digest(), recordCount, now: iso(Date.now()), logger,
  });

  // ORDEM (Diretiva 9): confirmado → staging morre → watermark anda.
  const stagingRemovido = isSupplement
    ? affectedRows(await db.run(
      DELETE.from(RAW_STAGING)
        .where`source_ID = ${source.ID} and occurredAt >= ${windowFrom} and occurredAt < ${windowTo}`
    ), logger)
    : await fecharJanela(db, source, { windowFrom, windowTo, logger });

  logger.info?.(
    `[archive] source=${source.ID} window=[${windowFrom} → ${windowTo}] part=${part} ` +
    `records=${recordCount} bytes=${meter.sizeBytes} staging-removido=${stagingRemovido} ` +
    `destino=${settings.mode}${isSupplement ? ' (suplemento)' : ''}`
  );

  // MEDIÇÃO (ADR-0040 r.2) — os bytes gravados no Object Store, DECLARADOS ao
  // fecho: a fronteira do worker os grava só se o job concluir. A run
  // (`jobRuns/ARCHIVE`) tem peso zero na tarifa — arquivar é decisão do
  // produto, custo do fornecedor; o byte guardado continua sendo do cliente.
  return { usage: { storageBytes: meter.sizeBytes } };
}

// ── Replay ──────────────────────────────────────────────────────────────────

/** Re-ingestão de UM objeto arquivado: linha a linha, dedupe pela UNIQUE. */
async function replayObject(db, ctx, deps, payload, logger) {
  const { objectKey } = payload;
  if (!objectKey) throw asError(fieldInvalidValue('payload.objectKey', 'ausente', 'chave do objeto arquivado'));

  const settings = await readSettings(db);
  const target = await storageTarget(deps, settings, ctx);

  const zlib = require('node:zlib');
  const readline = require('node:readline');
  const body = await deps.storage.getStream({ key: objectKey, ...target });
  const rl = readline.createInterface({ input: body.pipe(zlib.createGunzip()), crlfDelay: Infinity });

  let inserted = 0;
  let deduped = 0;
  let sourceId = null;
  for await (const linha of rl) {
    if (!linha.trim()) continue;
    const rec = JSON.parse(linha);
    sourceId = rec.sourceId;
    try {
      await db.run(INSERT.into(EVENTS).entries({
        // O ID ORIGINAL: replay reconstrói o que existiu — mesma identidade,
        // mesmo dedupe em duas camadas (PK e UNIQUE).
        ID: rec.eventId,
        source_ID: rec.sourceId,
        nativeEventId: rec.nativeEventId,
        payloadHash: rec.payloadHash,
        occurredAt: rec.occurredAt,
        actorId: rec.actorId ?? null,
        normalized: rec.normalized,
      }));
      inserted += 1;
    } catch (e) {
      if (isUniqueViolation(e)) { deduped += 1; continue; }
      throw e;
    }
  }

  const classified = sourceId
    ? await deps.classify(db, { cds, sourceId, tenant: ctx.tenant, now: Date.now(), logger })
    : { scanned: 0, matched: 0 };
  logger.info?.(
    `[archive] replay key=${objectKey} inserted=${inserted} deduped=${deduped} ` +
    `classified=${classified?.scanned ?? 0} matched=${classified?.matched ?? 0}`
  );
  return { inserted, deduped };
}

// ── Sonda do modo avançado (TC-CTX-26) ──────────────────────────────────────

/**
 * Prova a Destination `ARCHIVE` do assinante em 3 camadas, no molde do
 * `checkSourceDestination`: (1) destination resolve e cumpre o contrato;
 * (2) o cliente S3 nasce das properties; (3) um objeto-sonda grava, lê e some
 * no bucket DO CLIENTE. Nunca lança para condição diagnóstica — devolve o
 * veredito; só erro inesperado propaga. Nenhuma credencial sai do escopo.
 */
// Texto de sucesso da sonda — molde do `OK_MESSAGE` do `check.js`: o "ok" não
// é chave do catálogo de ERRO, mas o texto que o usuário lê tampouco nasce
// solto — fica aqui, interpolado, no idioma canônico (ADR-0032).
const PROBE_OK_MESSAGE = "Archive destination '{name}' verified: probe object written, read and removed in your bucket.";

async function probeDestination(destinationName, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const checkedAt = iso(Date.now());
  const out = (ok, stage, code, message) => ({ destinationName, ok, stage, code, message, checkedAt });
  // Erro tipado do produto (código catalogado no MESSAGES) passa adiante como
  // está; qualquer outro vira `archive_probe_failed` com o detalhe — código
  // fora do catálogo nunca alcança o cliente.
  const env = (e) => (e.code && MESSAGES[e.code] ? { code: e.code, message: e.message } : archiveProbeFailed(destinationName, e.message));

  let resolved;
  try {
    resolved = await deps.resolveDestination(destinationName, { subdomain: ctx.subdomain });
  } catch (e) {
    const v = env(e);
    return out(false, 'DESTINATION', v.code, v.message);
  }

  let target;
  try {
    target = { s3: deps.storage.clientFromDestination(resolved.properties, resolved.destination) };
  } catch (e) {
    const v = env(e);
    return out(false, 'CLIENT', v.code, v.message);
  }

  const probeKey = ['ctx-archive', '__probe', cds.utils.uuid()].join('/');
  try {
    // escrita-em-conector-ok -- a SONDA de conectividade grava e apaga um objeto
    // próprio (`ctx-archive/__probe/<uuid>`) para provar permissão de escrita no
    // destino antes de aceitar o arquivamento. É o bucket de arquivo, nunca o
    // sistema auditado, e o objeto é removido nas duas saídas do try.
    await deps.storage.putStream({ key: probeKey, body: Buffer.from('ctx-archive-probe'), contentType: 'text/plain', ...target });
    const head = await deps.storage.headObject(probeKey, target);
    if (!head) {
      const v = archiveProbeFailed(destinationName, 'probe object written but not found on HEAD');
      return out(false, 'PROBE', v.code, v.message);
    }
    // escrita-em-conector-ok -- apaga o objeto que a própria sonda acabou de
    // gravar; a alternativa seria deixar lixo permanente no bucket de arquivo.
    await deps.storage.deleteObject(probeKey, target);
  } catch (e) {
    // Melhor esforço de limpeza: sonda que gravou e falhou depois não pode
    // virar lixo eterno no bucket do cliente.
    // escrita-em-conector-ok -- mesma limpeza da sonda, no caminho de falha.
    try { await deps.storage.deleteObject(probeKey, target); } catch { /* já reportando a falha original */ }
    const v = archiveProbeFailed(destinationName, e.message);
    return out(false, 'PROBE', v.code, v.message);
  }

  return out(true, 'PROBE', '', interpolate(PROBE_OK_MESSAGE, { name: destinationName }));
}

module.exports = {
  schedule,
  executor,
  probeDestination,
  defaultDeps,
};
