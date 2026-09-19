'use strict';

/**
 * janitor.js — política `storage-janitor`: sede da exclusão por expiração no
 * Object Store (P7 / lição L6). A sonda autorizada do modo avançado em
 * `srv/connectors/archive.js` também chama `deleteObject` para apagar o objeto
 * que acabou de gravar, inclusive no bucket do cliente.
 *
 * Quatro varreduras, nesta ordem:
 *
 *  (a) **EXPIRA** — `ObjectRegistry STORED` com `expiresAt` no passado: apaga os
 *      bytes e marca `EXPIRED`. Nesta ordem, sempre: marcar antes de apagar
 *      deixaria bytes vivos que ninguém mais procura (o registro já diria que
 *      sumiram), e o `deleteObject` é idempotente — se a marcação falhar, o
 *      sweep seguinte repete o delete sem consequência.
 *
 *  (b) **RECONCILIA** — `PENDING` mais velho que `JANITOR_GRACE_MINUTES` cujo
 *      job EXPORT não está VIVO. Vivo = `QUEUED` (ainda vai rodar) ou `RUNNING`
 *      com `leaseUntil` no futuro — o mesmo predicado de posse da fila
 *      (`job-queue.js`). `RUNNING` de lease vencida é zumbi: o reaper vai
 *      requeueá-lo ou terminá-lo, e a re-execução reconstrói os registros do
 *      zero. Ignorar `leaseUntil` aqui é a mutação M-E3, que TC-CTX-15 derruba
 *      apagando o artefato de um job em plena execução.
 *
 *  (c) **ÓRFÃO SEM REGISTRO VIVO** — chave sob o prefixo DESTE tenant sem linha
 *      `PENDING`/`STORED` no `ObjectRegistry` (a retomada apagou o PENDING de
 *      uma tentativa que já tinha subido bytes; ou o registro está `EXPIRED`,
 *      que por contrato do modelo já afirma que os bytes sumiram — ver a nota no
 *      `known` abaixo). A listagem NÃO devolve timestamp
 *      (contrato medido na probe), então a idade sai da EXTRAÇÃO dona da chave —
 *      que é a medida certa: o que precisa ser preservado é o que está sendo
 *      escrito AGORA, e uma extração em execução acabou de ter sua linha tocada.
 *      Chave fora do layout do exporter não é removida — só avisada: apagar o
 *      que não se sabe explicar seria destruição sem prova.
 *
 *  (d) **EXTRAÇÃO PRESA** — `Extractions QUEUED|RUNNING` sem job EXPORT vivo e
 *      mais velha que o grace. O `catch` do executor é o único lugar que grava
 *      `FAILED`, e ele não roda quando o job morre POR FORA (reaper marcando
 *      terminal por lease vencida, crash do worker, recycle da instância no CF).
 *      Sem esta reconciliação o histórico fica `RUNNING` para sempre e o 409 de
 *      `requestExtraction` (que considera ativa toda extração QUEUED|RUNNING)
 *      bloqueia a fonte de forma PERMANENTE — a fonte nunca mais exporta sem
 *      cirurgia no banco. É a irmã da `scan-recovery` da frente de ingestão.
 *      No código ela roda ANTES de (c): não depende do bucket, e (c) desiste
 *      cedo quando o ctx não traz tenant — a extração presa ficaria de fora.
 *
 * **Posse antes de apagar** (ADR-0008): as varreduras que deletam conferem que
 * a chave está sob o prefixo DESTE tenant. `assertPrefixedKey` (tenant-storage)
 * valida FORMATO — `t_<16hex>/…` de qualquer tenant passa —, e é justamente a
 * linha corrompida com prefixo alheio BEM-FORMADO que o janitor não pode
 * apagar. Defesa em profundidade sobre a única fronteira que o ADR-0008 declara
 * ser código com prova, e não infraestrutura.
 *
 * A política é registrada em `srv/connectors/index.js`, ao lado de `pack-sync` e
 * `digest-schedule`, e roda POR TENANT (o `ctx.tenant` do `policyTick`).
 */

const storage = require('../tenant-storage');
const { extractionIdFromKey } = require('./exporter');
const { affectedRows } = require('../job-queue');

const cds = require('@sap/cds');
const LOG = cds.log('janitor');

const REGISTRY = 'mav.context.ObjectRegistry';
const EXTRACTIONS = 'mav.context.Extractions';
const JOBS = 'mav.context.Jobs';

/** Margem antes de considerar um vestígio abandonado (PLAN §3.3). */
function graceMinutes() {
  const raw = process.env.JANITOR_GRACE_MINUTES;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) return 30;
  const v = Number(raw.trim());
  return Number.isInteger(v) && v > 0 ? v : 30;
}

const iso = (ms) => new Date(ms).toISOString();

/** Instante de referência da linha: quando ela AFIRMOU estar em trabalho. */
function touchedAt(row) {
  const t = new Date(row?.modifiedAt ?? row?.createdAt ?? 0).getTime();
  return Number.isFinite(t) ? t : 0;
}

/**
 * Extrações com job EXPORT VIVO. O vínculo job↔extração vive no payload (a fila
 * é genérica — ADR-0016), então a leitura é dos jobs vivos, que são poucos por
 * construção: um por extração em curso.
 */
async function liveExtractions(db, cds, nowMs) {
  const rows = await db.run(
    cds.ql.SELECT.from(JOBS).columns('ID', 'status', 'leaseUntil', 'payload')
      .where({ kind: 'EXPORT', status: { in: ['QUEUED', 'RUNNING'] } })
  ) || [];
  const live = new Set();
  for (const job of rows) {
    const alive = job.status === 'QUEUED'
      || (job.leaseUntil && new Date(job.leaseUntil).getTime() > nowMs);
    if (!alive) continue;
    let payload;
    try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }
    if (payload.extraction) live.add(payload.extraction);
  }
  return live;
}

/**
 * Janelas de ARQUIVO com job vivo — o par do `liveExtractions` para o segundo
 * produtor do ledger (F6b). Registro PENDING de arquivo tem `extraction_ID`
 * NULO, então a liveness dele é por (fonte, início da janela) do job ARCHIVE:
 * sem esta leitura, todo PENDING de arquivo com job QUEUED além do grace seria
 * "reconciliado" como vestígio — apagando o registro de um upload por vir.
 */
async function liveArchiveWindows(db, cds, nowMs) {
  const rows = await db.run(
    cds.ql.SELECT.from(JOBS).columns('ID', 'status', 'leaseUntil', 'source_ID', 'payload')
      .where({ kind: 'ARCHIVE', status: { in: ['QUEUED', 'RUNNING'] } })
  ) || [];
  const live = new Set();
  for (const job of rows) {
    const alive = job.status === 'QUEUED'
      || (job.leaseUntil && new Date(job.leaseUntil).getTime() > nowMs);
    if (!alive) continue;
    let payload;
    try { payload = job.payload ? JSON.parse(job.payload) : {}; } catch { payload = {}; }
    if (job.source_ID && payload.windowFrom) live.add(`${job.source_ID}|${payload.windowFrom}`);
  }
  return live;
}

/**
 * Apaga os bytes e marca `EXPIRED` — a ordem é o invariante (ver cabeçalho).
 *
 * `prefix` (quando o ctx traz tenant) é a guarda de POSSE: chave fora do
 * prefixo deste tenant não é apagada nem marcada, só avisada. Não há caminho
 * conhecido que produza essa linha (o container HDI isola o `ObjectRegistry`),
 * e é por isso mesmo que ela merece recusa em vez de delete.
 */
async function retire(db, cds, deps, row, { nowIso, fromStatus, logger, prefix }) {
  if (prefix && !String(row.objectKey || '').startsWith(`${prefix}/`)) {
    logger.warn?.(`[janitor] chave fora do prefixo do tenant — NÃO removida: ${row.objectKey}`);
    return false;
  }
  try {
    await deps.storage.deleteObject(row.objectKey);
  } catch (e) {
    // Bytes ainda no bucket: marcar `EXPIRED` aqui seria mentira de auditoria.
    // O próximo sweep tenta de novo (delete idempotente).
    logger.warn?.(`[janitor] delete de ${row.objectKey} falhou — registro segue ${fromStatus}: ${e.message}`);
    return false;
  }
  const res = await db.run(
    cds.ql.UPDATE(REGISTRY).set({ status: 'EXPIRED', modifiedAt: nowIso })
      .where({ ID: row.ID, status: fromStatus })
  );
  return affectedRows(res, logger) === 1;
}

/**
 * Uma varredura completa no tenant do `ctx`.
 *
 * @param {object} db   conexão já no contexto do tenant
 * @param {{tenant?: string, logger?: object, now?: number}} ctx
 * @param {object} [overrides]  injeção de teste (storage/cds)
 * @returns {Promise<{expired: number, orphans: number}>}
 */
async function sweep(db, ctx, overrides) {
  const deps = overrides ? { ...defaultDeps, ...overrides } : defaultDeps;
  const cds = deps.cds;
  const { SELECT } = cds.ql;
  const { tenant, logger = LOG, now = Date.now() } = ctx || {};

  const nowIso = iso(now);
  const graceCutoff = now - graceMinutes() * 60_000;
  let expired = 0;
  let orphans = 0;

  // Prefixo deste tenant, derivado UMA vez: é a guarda de posse das varreduras
  // que apagam (a)/(b) e o escopo da listagem em (c). Sem tenant no ctx não há
  // posse a verificar — (c) já se recusa a rodar mais abaixo, e (a)/(b) seguem
  // com o comportamento anterior (só o formato da chave é exigido).
  const prefix = tenant ? deps.storage.tenantPrefix(tenant) : null;

  // Uma leitura só de jobs vivos para todas as varreduras que precisam dela
  // ((b), (d) e (c)): reler entre elas abriria uma janela em que um job que
  // acabou de nascer protegeria o registro mas não o objeto (ou vice-versa) —
  // ou pior, protegeria o objeto e não a extração dona dele.
  let liveCache = null;
  const live = async () => (liveCache ??= await liveExtractions(db, cds, now));

  // (a) retenção vencida — o caminho normal, e o único previsto pelo ADR-0009.
  const due = await db.run(
    SELECT.from(REGISTRY).columns('ID', 'objectKey', 'expiresAt', 'artifactType')
      .where({ status: 'STORED', expiresAt: { '<': nowIso } })
  ) || [];
  for (const row of due) {
    // Objeto de ARQUIVO no bucket DO CLIENTE (modo avançado da F6b): a chave
    // não vive sob o prefixo do provider e os bytes não são nossos de apagar —
    // a garantia de retenção passou ao cliente (master §4.6c). Pular com log,
    // sem marcar EXPIRED (o registro continua dizendo a verdade: STORED lá).
    // Duplo cinto: mesmo sem este skip, `retire` recusaria a chave fora do
    // prefixo — mas com um WARN de anomalia, e isto aqui não é anomalia.
    if (row.artifactType === 'ARCHIVE_NDJSON' && prefix && !String(row.objectKey || '').startsWith(`${prefix}/`)) {
      logger.info?.(`[janitor] arquivo no bucket do cliente — expiração é dele: ${row.objectKey}`);
      continue;
    }
    if (await retire(db, cds, deps, row, { nowIso, fromStatus: 'STORED', logger, prefix })) expired += 1;
  }
  if (due.length) logger.info?.(`[janitor] retenção: ${expired}/${due.length} objeto(s) vencido(s) removido(s)`);

  // (b) PENDING de job morto. O grace é avaliado em JS (e não no WHERE) para a
  // linha sem `modifiedAt` não ficar invisível para sempre — comparação SQL com
  // NULL nunca é verdadeira, e o vestígio ficaria imortal.
  const pending = await db.run(
    SELECT.from(REGISTRY).columns('ID', 'objectKey', 'extraction_ID', 'source_ID', 'windowFrom', 'createdAt', 'modifiedAt')
      .where({ status: 'PENDING' })
  ) || [];
  if (pending.length) {
    const alive = await live();
    // Liveness do 2º produtor (F6b): PENDING de arquivo não tem extração — a
    // proteção dele é o job ARCHIVE vivo da mesma (fonte, janela). Lida só
    // quando há PENDING sem extração, para o sweep de tenant sem arquivo não
    // pagar a query.
    const archiveAlive = pending.some((r) => !r.extraction_ID)
      ? await liveArchiveWindows(db, cds, now)
      : new Set();
    let reconciled = 0;
    for (const row of pending) {
      const vivo = row.extraction_ID
        ? alive.has(row.extraction_ID)                               // extração (F6)
        : archiveAlive.has(`${row.source_ID}|${row.windowFrom}`);    // arquivo (F6b)
      if (vivo) continue;                                 // job vivo — não se toca (M-E3)
      if (touchedAt(row) > graceCutoff) continue;         // jovem demais para ser vestígio
      if (await retire(db, cds, deps, row, { nowIso, fromStatus: 'PENDING', logger, prefix })) {
        expired += 1;
        reconciled += 1;
      }
    }
    if (reconciled) logger.info?.(`[janitor] reconciliação: ${reconciled} registro(s) PENDING de job morto expirado(s)`);
  }

  // (d) extração presa. Mesmo predicado de vida das outras varreduras: o job
  // EXPORT que morreu POR FORA do executor (reaper por lease vencida, crash,
  // recycle) deixa o histórico `RUNNING` para sempre, e o 409 do
  // `requestExtraction` trata QUEUED|RUNNING como fonte ocupada — sem esta
  // varredura a fonte nunca mais exporta (ver cabeçalho).
  const open = await db.run(
    SELECT.from(EXTRACTIONS).columns('ID', 'createdAt', 'modifiedAt')
      .where({ status: { in: ['QUEUED', 'RUNNING'] } })
  ) || [];
  if (open.length) {
    const alive = await live();
    let stuck = 0;
    for (const row of open) {
      if (alive.has(row.ID)) continue;                    // job vivo — a extração está em curso
      if (touchedAt(row) > graceCutoff) continue;         // jovem demais: o job pode nem ter sido reivindicado
      // O predicado repete o status: entre o SELECT e o UPDATE uma re-execução
      // pode ter fechado a extração, e sobrescrever COMPLETED com FAILED
      // apagaria um artefato entregue do ponto de vista do auditor.
      const res = await db.run(
        cds.ql.UPDATE(EXTRACTIONS).set({
          status: 'FAILED',
          error: 'job EXPORT terminou sem fechar a extração (reaper/crash) — reconciliado pelo storage-janitor',
          modifiedAt: nowIso,
        }).where({ ID: row.ID, status: { in: ['QUEUED', 'RUNNING'] } })
      );
      if (affectedRows(res, logger) === 1) stuck += 1;
    }
    if (stuck) logger.info?.(`[janitor] ${stuck} extração(ões) sem job vivo marcada(s) FAILED — fonte liberada`);
  }

  // (c) chave sem registro. Custa uma listagem por tick — o preço de o bucket
  // não ser a fonte da verdade de nada (ADR-0008): quem sabe o que existe é o
  // `ObjectRegistry`, e o que sobra ali fora é resíduo por definição.
  if (!tenant) {
    logger.warn?.('[janitor] ctx.tenant ausente — varredura de órfãos pulada (sem tenant não há prefixo)');
    return { expired, orphans };
  }
  try {
    const objects = await deps.storage.listByTenantPrefix(prefix);
    if (objects.length) {
      // Só `PENDING`/`STORED` protegem bytes. `EXPIRED` significa, por contrato do
      // modelo (`ObjectStatus` em db/schema.cds), que **os bytes já foram
      // apagados** — chave EXPIRED que ainda aparece na listagem é resíduo, não
      // objeto legítimo. O caso real é o auto-EXPIRED de `getDownloadUrl`
      // (srv/service.js), que marca o registro na emissão negada SEM apagar nada:
      // contá-lo como conhecido tornaria esses bytes um órfão PERMANENTE, porque
      // a varredura (a) também não o vê (ela filtra `STORED`).
      const known = new Set(
        ((await db.run(
          SELECT.from(REGISTRY).columns('objectKey').where({ status: { in: ['PENDING', 'STORED'] } })
        )) || []).map((r) => r.objectKey)
      );
      const alive = await live();
      for (const object of objects) {
        if (known.has(object.key)) continue;
        const extractionId = extractionIdFromKey(object.key);
        if (!extractionId) {
          logger.warn?.(`[janitor] chave fora do layout de extração — NÃO removida: ${object.key}`);
          continue;
        }
        if (alive.has(extractionId)) continue;
        const owner = await db.run(
          SELECT.one.from(EXTRACTIONS).columns('ID', 'createdAt', 'modifiedAt').where({ ID: extractionId })
        );
        // Extração inexistente = resíduo sem dono possível. Existindo, o grace
        // conta a partir do último toque dela (o executor marca RUNNING antes do
        // primeiro byte, então uma execução em curso está sempre protegida).
        if (owner && touchedAt(owner) > graceCutoff) continue;
        try {
          await deps.storage.deleteObject(object.key);
          orphans += 1;
          logger.info?.(`[janitor] órfão sem registro removido: ${object.key}`);
        } catch (e) {
          logger.warn?.(`[janitor] delete do órfão ${object.key} falhou: ${e.message}`);
        }
      }
    }
  } catch (e) {
    // Bucket inacessível (binding ausente, rede) não pode anular a expiração já
    // feita em (a)/(b) — o tick seguinte reconcilia.
    logger.warn?.(`[janitor] varredura de órfãos não concluída: ${e.message}`);
  }

  return { expired, orphans };
}

const defaultDeps = {
  cds: require('@sap/cds'),
  storage,
};

module.exports = { sweep,};
