'use strict';

/**
 * job-queue.js — a MECÂNICA da fila única, escrita uma vez (ADR-0016).
 *
 * Contratos que este arquivo protege (lição L4 — o catálogo de defeitos da
 * referência: lease sem fencing, teto fora da linha do job, re-execução de
 * job vivo):
 *
 *  1. **Claim atômico e exclusivo** — `UPDATE … WHERE ID=? AND status='QUEUED'`:
 *     quem afeta 1 linha venceu. Sem `SELECT … FOR UPDATE`: o predicado do
 *     próprio UPDATE é a seção crítica, e o comportamento é idêntico em sqlite
 *     e HANA (paridade — ADR-0020).
 *  2. **Fencing por dono** — TODA escrita de renovação/fecho repete
 *     `AND lockedBy=? AND status='RUNNING'`. **0 linhas afetadas = posse
 *     perdida**: a função devolve `false` e o chamador NUNCA reporta sucesso.
 *     É o que impede um processo zumbi (lease vencida, job já requeueado pelo
 *     reaper e reivindicado por outro) de sobrescrever o trabalho do dono novo.
 *  3. **`attempts` = execuções INICIADAS** — incrementa só no claim; o reaper
 *     não toca; `releaseOnShutdown` decrementa (devolver não é consumir
 *     tentativa). Qualquer outro caminho que mexa em `attempts` é defeito.
 *  4. **Teto de runtime na LINHA do job** (`runtimeCapSeconds`) — quem aplica
 *     é o worker, por job, sem bloquear o poll dos demais.
 *
 * SQL cru (P3/L5): a lib é um dos DOIS pontos únicos autorizados do produto
 * (o outro é `platform-reader.js`). Motivo: o claim depende da **contagem de
 * linhas afetadas** por um UPDATE condicional, que a CQN não expõe de forma
 * portável. Todo SQL vive na seção SQL abaixo, parametrizado, e o shape do
 * retorno passa por `affectedRows()` — nunca é lido direto.
 *
 * A lib não abre transação própria e não sabe o que é SCAN/DIGEST/EXPORT:
 * recebe a conexão (`db`) já no contexto do tenant e orquestra estados.
 */

const TABLE = 'mav_context_Jobs';

/** Estados terminais — job aqui não volta a rodar. */
const TERMINAL = ['COMPLETED', 'FAILED'];

/**
 * Normaliza o retorno de DML dos adaptadores num número de linhas afetadas.
 *
 * CONTRATO MEDIDO (ADR-0020 norma 3 — NÃO alterar sem re-medir):
 *   @cap-js/sqlite → { changes: N }
 *   @cap-js/hana   → { changes: N }   (medido contra HANA real em 2026-08-07)
 * `rowCount` e número cru são aceitos por defesa (adaptadores antigos/PG).
 *
 * Shape desconhecido → **0**, nunca `NaN`: 0 significa "não venci / perdi a
 * posse", que é o lado seguro — o chamador aborta em vez de reportar sucesso.
 *
 * @param {any} result
 * @param {{warn?: Function}} [logger]
 * @returns {number}
 */
function affectedRows(result, logger) {
  if (typeof result === 'number' && Number.isFinite(result)) return result;
  if (result && typeof result === 'object') {
    if (Number.isFinite(result.changes)) return Number(result.changes);
    if (Number.isFinite(result.rowCount)) return Number(result.rowCount);
    if (Array.isArray(result)) return result.length;
  }
  if (result !== undefined && result !== null && logger?.warn) {
    logger.warn('[job-queue] shape de retorno de DML desconhecido — tratando como 0 linha(s):', JSON.stringify(result)?.slice(0, 120));
  }
  return 0;
}

/**
 * Backoff exponencial com teto: `min(base * 2^attempts, cap)`.
 * @param {number} attempts  tentativas já consumidas
 * @param {number} [baseSeconds]
 * @param {number} [capSeconds]
 * @returns {number} segundos
 */
function backoffSeconds(attempts, baseSeconds = 30, capSeconds = 3600) {
  const n = Number.isFinite(attempts) && attempts > 0 ? Math.floor(attempts) : 0;
  const raw = baseSeconds * Math.pow(2, n);
  return Math.min(raw, capSeconds);
}

const iso = (d) => new Date(d).toISOString();
const plusSeconds = (seconds, from = Date.now()) => iso(from + seconds * 1000);

// ══════════════════════════════════════════════════════════════════════════
// SEÇÃO SQL — único lugar do produto (com platform-reader.js) que escreve SQL
// nativo. Todo statement é parametrizado; todo retorno passa por affectedRows.
// ══════════════════════════════════════════════════════════════════════════

const SQL = {
  /**
   * Candidatos elegíveis, mais antigos primeiro (o claim decide o vencedor).
   *
   * ALIASES QUOTADOS, sempre: identificador não-quotado em HANA é dobrado para
   * MAIÚSCULAS no resultado (`row.kind` → `undefined`), enquanto o sqlite ecoa
   * a caixa pedida — divergência que a suíte local não pega (pitfall §3.1;
   * finding F1 desta frente, visto em runtime real).
   */
  candidates: `SELECT ID AS "ID", kind AS "kind", attempts AS "attempts",
                      maxAttempts AS "maxAttempts", runtimeCapSeconds AS "runtimeCapSeconds",
                      payload AS "payload", source_ID AS "source_ID", matrix_ID AS "matrix_ID"
                 FROM ${TABLE}
                WHERE status = 'QUEUED' AND scheduledAt <= ?
                ORDER BY scheduledAt ASC`,

  /** CLAIM (guarda 1): só vence quem encontrar a linha ainda QUEUED. */
  claim: `UPDATE ${TABLE}
             SET status = 'RUNNING', lockedBy = ?, leaseUntil = ?, attempts = attempts + 1, modifiedAt = ?
           WHERE ID = ? AND status = 'QUEUED' AND scheduledAt <= ?`,

  /** FENCING (guarda 2) — renovação de lease. */
  renew: `UPDATE ${TABLE}
             SET leaseUntil = ?, modifiedAt = ?
           WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  /** FENCING (guarda 2) — fecho com sucesso. */
  complete: `UPDATE ${TABLE}
                SET status = 'COMPLETED', leaseUntil = NULL, lockedBy = NULL, lastError = NULL, modifiedAt = ?
              WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  /** FENCING (guarda 2) — falha com retry: volta à fila com backoff. */
  failRetry: `UPDATE ${TABLE}
                 SET status = 'QUEUED', scheduledAt = ?, leaseUntil = NULL, lockedBy = NULL, lastError = ?, modifiedAt = ?
               WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  /** FENCING (guarda 2) — falha terminal. */
  failTerminal: `UPDATE ${TABLE}
                    SET status = 'FAILED', leaseUntil = NULL, lockedBy = NULL, lastError = ?, modifiedAt = ?
                  WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  /** FENCING (guarda 2) — devolução no shutdown, SEM consumir tentativa. */
  release: `UPDATE ${TABLE}
               SET status = 'QUEUED', leaseUntil = NULL, lockedBy = NULL, attempts = attempts - 1, modifiedAt = ?
             WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  /** Jobs com lease vencida — candidatos do reaper (aliases quotados: ver `candidates`). */
  expired: `SELECT ID AS "ID", attempts AS "attempts", maxAttempts AS "maxAttempts", lockedBy AS "lockedBy"
              FROM ${TABLE}
             WHERE status = 'RUNNING' AND leaseUntil < ?`,

  /** REAPER — requeue de lease vencida. NÃO toca attempts (contrato 3). */
  reapRequeue: `UPDATE ${TABLE}
                   SET status = 'QUEUED', scheduledAt = ?, leaseUntil = NULL, lockedBy = NULL, lastError = ?, modifiedAt = ?
                 WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  /** REAPER — tentativas esgotadas: terminal. */
  reapFail: `UPDATE ${TABLE}
                SET status = 'FAILED', leaseUntil = NULL, lockedBy = NULL, lastError = ?, modifiedAt = ?
              WHERE ID = ? AND lockedBy = ? AND status = 'RUNNING'`,

  byId: `SELECT ID AS "ID", kind AS "kind", status AS "status", attempts AS "attempts",
                maxAttempts AS "maxAttempts", lockedBy AS "lockedBy", leaseUntil AS "leaseUntil",
                scheduledAt AS "scheduledAt", lastError AS "lastError", payload AS "payload",
                runtimeCapSeconds AS "runtimeCapSeconds"
           FROM ${TABLE} WHERE ID = ?`,
};

// ══════════════════════════════════════════════════════════════════════════
// API
// ══════════════════════════════════════════════════════════════════════════

/**
 * Enfileira um job. A POLÍTICA (unicidade por fonte, janela, cadência) é do
 * service que chama — a fila só registra.
 *
 * @param {object} db  conexão já no contexto do tenant
 * @param {object} job
 * @returns {Promise<{ID: string}>}
 */
async function enqueue(db, job) {
  const {
    kind, source, matrix, payload, scheduledAt,
    maxAttempts = 3, runtimeCapSeconds = 300,
  } = job || {};
  if (!kind) throw new Error('enqueue: `kind` é obrigatório');

  const now = iso(Date.now());
  const ID = require('node:crypto').randomUUID();
  await db.run(
    `INSERT INTO ${TABLE}
       (ID, createdAt, modifiedAt, kind, status, source_ID, matrix_ID, payload, scheduledAt, attempts, maxAttempts, runtimeCapSeconds)
     VALUES (?, ?, ?, ?, 'QUEUED', ?, ?, ?, ?, 0, ?, ?)`,
    [ID, now, now, kind, source ?? null, matrix ?? null,
      payload == null ? null : (typeof payload === 'string' ? payload : JSON.stringify(payload)),
      scheduledAt ? iso(scheduledAt) : now, maxAttempts, runtimeCapSeconds]
  );
  return { ID };
}

/**
 * Reivindica UM job elegível. Percorre os candidatos e tenta o claim
 * condicional em cada: o primeiro que afetar 1 linha é nosso. Perder a
 * disputa (0 linhas) é normal sob concorrência — segue para o próximo.
 *
 * @param {object} db
 * @param {{owner: string, leaseSeconds?: number, kinds?: string[], now?: number, logger?: object}} opts
 * @returns {Promise<object|null>} job reivindicado (com `owner` e `leaseUntil`) ou null
 */
async function claim(db, opts) {
  const { owner, leaseSeconds = 60, kinds, now = Date.now(), logger } = opts || {};
  if (!owner) throw new Error('claim: `owner` é obrigatório (token de fencing)');

  const nowIso = iso(now);
  const rows = (await db.run(SQL.candidates, [nowIso])) || [];
  const eligible = kinds?.length ? rows.filter((r) => kinds.includes(r.kind)) : rows;

  for (const candidate of eligible) {
    // Guarda de leitura (finding F1): se o driver devolveu a linha com outra
    // caixa de coluna, os campos chegam `undefined` e o job seria executado
    // como `kind: undefined` — falhando por um motivo falso e queimando
    // tentativas. Melhor quebrar alto: é defeito de contrato, não de dado.
    if (candidate.kind === undefined || candidate.attempts === undefined) {
      throw new Error(
        `job-queue: linha de candidato ilegível (colunas: ${Object.keys(candidate).join(',')}) — ` +
        'provável divergência de caixa do driver; aliases do SELECT precisam ser quotados'
      );
    }
    const leaseUntil = plusSeconds(leaseSeconds, now);
    const res = await db.run(SQL.claim, [owner, leaseUntil, nowIso, candidate.ID, nowIso]);
    if (affectedRows(res, logger) !== 1) continue;   // outro worker levou — normal
    return {
      ID: candidate.ID,
      kind: candidate.kind,
      // CONTRATO DO DRIVER, medido no DEV em 2026-08-19 (F6b): `payload` é
      // `LargeString` (NCLOB no HANA) e, lido por **SQL nativo** — que é como
      // este claim lê —, o driver devolve **Buffer**, não string. Pela CQN a
      // mesma coluna volta string. Sem esta normalização, executor que testa
      // `typeof payload === 'string'` trata o Buffer como objeto já parseado e
      // TODA chave vira `undefined`: a retenção lia janela 0 e anunciava
      // "janela desligada" — expurgo silenciosamente desabilitado em produção.
      // Normalizar aqui (e não em cada executor) mantém um contrato só: quem
      // recebe um job da fila recebe `payload` string ou null.
      payload: candidate.payload == null ? null : String(candidate.payload),
      source: candidate.source_ID ?? null,
      matrix_ID: candidate.matrix_ID ?? null,   // DIGEST por matriz (ADR-0026)
      attempts: Number(candidate.attempts) + 1,
      maxAttempts: Number(candidate.maxAttempts),
      runtimeCapSeconds: Number(candidate.runtimeCapSeconds),
      owner,
      leaseUntil,
    };
  }
  return null;
}

/**
 * Renova a posse. **false = posse perdida** (o reaper requeueou e outro
 * assumiu): o chamador deve abortar a execução imediatamente.
 * @returns {Promise<boolean>}
 */
async function renewLease(db, { ID, owner, leaseSeconds = 60, now = Date.now(), logger } = {}) {
  const res = await db.run(SQL.renew, [plusSeconds(leaseSeconds, now), iso(now), ID, owner]);
  return affectedRows(res, logger) === 1;
}

/**
 * Fecha com sucesso. **false = posse perdida** — NÃO reportar sucesso.
 * @returns {Promise<boolean>}
 */
async function complete(db, { ID, owner, now = Date.now(), logger } = {}) {
  const res = await db.run(SQL.complete, [iso(now), ID, owner]);
  return affectedRows(res, logger) === 1;
}

/**
 * Fecha com falha: `retry` decide entre voltar à fila com backoff ou terminar.
 * Tentativas esgotadas (`attempts >= maxAttempts`) sempre terminam em FAILED.
 *
 * @returns {Promise<{outcome: 'retry'|'failed'}|false>} false = posse perdida
 */
async function fail(db, { ID, owner, error, retry = true, attempts, maxAttempts, backoffBaseSeconds = 30, now = Date.now(), logger } = {}) {
  const message = error == null ? null : String(error.message || error).slice(0, 1000);

  let current = { attempts, maxAttempts };
  if (!Number.isFinite(current.attempts) || !Number.isFinite(current.maxAttempts)) {
    const [row] = (await db.run(SQL.byId, [ID])) || [];
    current = { attempts: Number(row?.attempts ?? 0), maxAttempts: Number(row?.maxAttempts ?? 3) };
  }

  const canRetry = retry && current.attempts < current.maxAttempts;
  if (canRetry) {
    const scheduledAt = plusSeconds(backoffSeconds(current.attempts, backoffBaseSeconds), now);
    const res = await db.run(SQL.failRetry, [scheduledAt, message, iso(now), ID, owner]);
    return affectedRows(res, logger) === 1 ? { outcome: 'retry', scheduledAt } : false;
  }
  const res = await db.run(SQL.failTerminal, [message, iso(now), ID, owner]);
  return affectedRows(res, logger) === 1 ? { outcome: 'failed' } : false;
}

/**
 * Devolve o job à fila no encerramento do processo, **sem consumir tentativa**
 * (decrementa `attempts`, que o claim havia incrementado — contrato 3).
 * @returns {Promise<boolean>} false = posse perdida (nada a devolver)
 */
async function releaseOnShutdown(db, { ID, owner, now = Date.now(), logger } = {}) {
  const res = await db.run(SQL.release, [iso(now), ID, owner]);
  return affectedRows(res, logger) === 1;
}

/**
 * Reaper: jobs `RUNNING` com lease vencida voltam à fila (com backoff) ou
 * terminam se as tentativas já se esgotaram. **Não toca `attempts`** — quem
 * conta é o claim.
 *
 * O predicado inclui `lockedBy` do dono vencido: se o dono renovou a lease
 * entre o SELECT e o UPDATE, o UPDATE afeta 0 linhas e o job vivo é poupado.
 *
 * @returns {Promise<{expired: number, requeued: number, failed: number}>}
 */
async function reap(db, { now = Date.now(), backoffBaseSeconds = 30, logger } = {}) {
  const nowIso = iso(now);
  const rows = (await db.run(SQL.expired, [nowIso])) || [];
  let requeued = 0;
  let failed = 0;

  for (const row of rows) {
    const attempts = Number(row.attempts ?? 0);
    const maxAttempts = Number(row.maxAttempts ?? 3);
    const owner = row.lockedBy;
    if (attempts >= maxAttempts) {
      const res = await db.run(SQL.reapFail, ['lease_expired_max_attempts', nowIso, row.ID, owner]);
      if (affectedRows(res, logger) === 1) failed++;
    } else {
      const scheduledAt = plusSeconds(backoffSeconds(attempts, backoffBaseSeconds), now);
      const res = await db.run(SQL.reapRequeue, [scheduledAt, 'lease_expired', nowIso, row.ID, owner]);
      if (affectedRows(res, logger) === 1) requeued++;
    }
  }
  return { expired: rows.length, requeued, failed };
}

/** Leitura pontual (diagnóstico e testes). */
async function getById(db, ID) {
  const [row] = (await db.run(SQL.byId, [ID])) || [];
  return row || null;
}

module.exports = {
  TABLE, TERMINAL, SQL,
  affectedRows, backoffSeconds,
  enqueue, claim, renewLease, complete, fail, releaseOnShutdown, reap, getById,
};
