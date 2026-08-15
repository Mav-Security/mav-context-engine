'use strict';

/**
 * health.js — `GET /health` do worker (PLAN E2). `node:http` puro: zero framework
 * (subir express para 1 rota seria dependência sem função).
 *
 * Semântica (régua do PLAN §3.2 — **não recalibrar na execução**):
 *   paused  → 200: `WORKER_ENABLED=false` é pausa deliberada (P6), nunca crash.
 *   ok      → 200: o loop tickou dentro de `max(10 × pollIntervalMs, 120 s)`.
 *   stalled → 503: loop parado além da régua — o health-check `http` do CF
 *             reinicia o app, que é a auto-cura do modo de falha REAL do worker
 *             (hang assíncrono/event loop bloqueado passa no check `process`).
 *
 * `lastTickAt` é atualizado em `finally` no `index.js`: mede **o loop**, não o
 * sucesso do trabalho — tenant quebrado não derruba o worker (já é o contrato
 * de `tick()`), e um erro de banco de um assinante não vira restart de todos.
 *
 * Payload SÓ com contagens/idades/config — `lastError` e payloads de job NUNCA
 * entram (R5); o endpoint não tem rota externa (`no-route: true` no mta), mas o
 * conteúdo é conservador de qualquer forma.
 *
 * Este módulo não conhece banco nem CDS: recebe `getState()` por injeção, que é
 * o que o torna testável sem subir o worker.
 */

const http = require('node:http');

/** Régua de stall: generosa de propósito (R1 — restart indevido é pior que atraso). */
const stallMs = (pollIntervalMs) => Math.max(10 * (pollIntervalMs || 5000), 120000);

function createHealthServer({ port, getState, logger = console } = {}) {
  const server = http.createServer((req, res) => {
    const path = (req.url || '').split('?')[0];
    if (req.method !== 'GET' || path !== '/health') {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end('{"error":"not_found"}');
    }
    const s = getState();
    const lastTickAgeMs = s.lastTickAt ? Date.now() - s.lastTickAt : null;
    const status = !s.enabled ? 'paused'
      : (lastTickAgeMs != null && lastTickAgeMs <= stallMs(s.pollIntervalMs)) ? 'ok' : 'stalled';
    res.writeHead(status === 'stalled' ? 503 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      status, enabled: s.enabled, owner: s.owner, cycle: s.cycle,
      lastTickAgeMs, lastReapAt: s.lastReapAt, inFlight: s.inFlight,
      platformBinding: s.platformBinding ? 'ok' : 'AUSENTE',
      uptimeSeconds: Math.round((Date.now() - s.bootAt) / 1000),
      telemetry: s.lastTelemetry ?? null,
    }));
  });
  /**
   * Fecho DETERMINÍSTICO. `server.close()` sozinho só resolve quando toda
   * conexão viva termina — e o cliente aqui é o health-check da plataforma, que
   * mantém keep-alive: o `await` do shutdown ficaria pendurado até o CF matar o
   * processo, atrasando o `process.exit(0)` que devolve os jobs. Derrubar as
   * conexões abertas é seguro: quem fala com este endpoint só lê status.
   */
  const close = () => new Promise((r) => {
    server.close(r);
    server.closeAllConnections?.();
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, () => {
      logger.info(`[worker] health server na porta ${server.address().port}`);
      resolve({ server, port: server.address().port, close });
    });
  });
}

module.exports = { createHealthServer, stallMs };
