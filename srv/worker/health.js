'use strict';

/**
 * health.js — `GET /health` do worker (PLAN E2). `node:http` puro: zero framework
 * (subir express para 1 rota seria dependência sem função).
 *
 * Semântica (régua do PLAN §3.2 — **não recalibrar na execução**):
 *   paused  → 200: `WORKER_ENABLED=false` é pausa deliberada (P6), nunca crash.
 *   ok      → 200: o processo bate dentro de `max(10 × pollIntervalMs, 120 s)`
 *             E (o ciclo fechou dentro da régua OU há job em voo).
 *   stalled → 503: processo ou loop parado além da régua — o health-check `http`
 *             do CF reinicia o app, que é a auto-cura do modo de falha REAL do
 *             worker (hang assíncrono/event loop bloqueado passa no check
 *             `process`).
 *
 * DOIS carimbos, porque são duas perguntas diferentes (A2):
 *   `lastBeatAt`  — batimento do PROCESSO, de timer próprio no `index.js`. Não
 *                   espera ciclo nenhum: é a prova de que o event loop responde.
 *   `lastTickAt`  — quando o último ciclo FECHOU, atualizado em `finally`. Mede
 *                   **o loop**, não o sucesso do trabalho: tenant quebrado não
 *                   derruba o worker (já é o contrato de `tick()`).
 *
 * Por que `inFlight` entra na régua: um job de 300 s mantém o ciclo aberto por
 * 300 s, e decidir só pelo fecho do ciclo reiniciava um worker que estava
 * TRABALHANDO. Com job em voo o atraso do ciclo é explicado; sem job em voo,
 * ciclo parado continua sendo stall — é o caso que o TC-OBS-4 protege.
 *
 * Payload SÓ com contagens/idades/config — `lastError` e payloads de job NUNCA
 * entram (R5); o endpoint não tem rota externa (`no-route: true` no mta), mas o
 * conteúdo é conservador de qualquer forma.
 *
 * Este módulo não conhece banco nem CDS: recebe `getState()` por injeção, que é
 * o que o torna testável sem subir o worker.
 */

const http = require('node:http');

const cds = require('@sap/cds');
const LOG = cds.log('health');

/** Régua de stall: generosa de propósito (R1 — restart indevido é pior que atraso). */
const stallMs = (pollIntervalMs) => Math.max(10 * (pollIntervalMs || 5000), 120000);

function createHealthServer({ port, getState, logger = LOG } = {}) {
  const server = http.createServer((req, res) => {
    const path = (req.url || '').split('?')[0];
    if (req.method !== 'GET' || path !== '/health') {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end('{"error":"not_found"}');
    }
    const s = getState();
    const lastTickAgeMs = s.lastTickAt ? Date.now() - s.lastTickAt : null;
    const lastBeatAgeMs = s.lastBeatAt ? Date.now() - s.lastBeatAt : null;
    const limite = stallMs(s.pollIntervalMs);
    const processoParado = lastBeatAgeMs == null || lastBeatAgeMs > limite;
    // Ciclo atrasado só é stall quando NÃO há job em voo: com job em voo o
    // atraso está explicado, e reiniciar aqui mata trabalho em andamento.
    const cicloParado = !s.inFlight && (lastTickAgeMs == null || lastTickAgeMs > limite);
    const status = !s.enabled ? 'paused'
      : (processoParado || cicloParado) ? 'stalled' : 'ok';
    res.writeHead(status === 'stalled' ? 503 : 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      status, enabled: s.enabled, owner: s.owner, cycle: s.cycle,
      lastTickAgeMs, lastBeatAgeMs, lastReapAt: s.lastReapAt, inFlight: s.inFlight,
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
