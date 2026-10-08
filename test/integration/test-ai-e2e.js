#!/usr/bin/env node
'use strict';

// TC-IAF-12 — E2E OPT-IN da fundação de IA: a cadeia REAL via Orchestration
// (token OAuth → deployment RUNNING → completion → usage) pelo CÓDIGO DO
// PRODUTO (orchestrate), não pelo probe — numa operação de produção
// (`copilot.title`, a de menor teto), com o filtro de conteúdo que ela declara.
//
// Opt-in por DUAS envs (sem elas: SKIP e exit 42, pelo contrato 0/42/FAIL
// de `docs/standards/testing.md` §2; `test-cf-second-reader.js` faz o mesmo):
//   AI_E2E=1          — liga a suíte
//   AICORE_KEY='{…}'  — credentials da service key `mav-ctx-aicore-key`
//                       (cf service-key mav-ctx-aicore mav-ctx-aicore-key);
//                       credencial SÓ via env, nunca em disco (Diretiva 8).
//
// O que fica de fora DE PROPÓSITO: o banco real (a linha em
// AiConsumptionCounters/HANA é o elo 2-3 da cadeia da ETAPA 8 no DEV) — aqui o
// db é capturador, e o caso asserta que o metering TENTOU gravar o total real.

const assert = require('node:assert');

function say(m) { console.log(m); }

(async () => {
  if (process.env.AI_E2E !== '1' || !process.env.AICORE_KEY) {
    say('SKIP: E2E de IA exige AI_E2E=1 + AICORE_KEY (service key do mav-ctx-aicore) no ambiente');
    process.exit(42);   // contrato 0/42/FAIL da casa: 42 = SKIP, nunca PASS disfarçado
  }
  const KEY = JSON.parse(process.env.AICORE_KEY);
  const orchestration = require('../../srv/lib/ai/orchestration.js');
  const metering = require('../../srv/lib/ai/metering.js');
  const destinations = require('../../srv/lib/destinations.js');

  // Destination no shape que o Destination Service entrega: com `authTokens`
  // JÁ RESOLVIDOS (medido: o SDK não constrói OAuth2ClientCredentials de
  // destination artesanal — "Failed to build headers"; quem resolve o token é
  // o serviço de destination, e aqui o E2E faz esse papel).
  const basic = Buffer.from(`${KEY.clientid}:${KEY.clientsecret}`).toString('base64');
  const tk = await fetch(`${KEY.url}/oauth/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  }).then((r) => r.json());
  assert.ok(tk.access_token, `token client-credentials falhou: ${JSON.stringify(tk).slice(0, 120)}`);
  destinations._setLookup(async () => ({
    name: 'mav-ctx-aicore',
    url: KEY.serviceurls.AI_API_URL,
    authentication: 'OAuth2ClientCredentials',
    authTokens: [{
      type: 'bearer', value: tk.access_token, expiresIn: String(tk.expires_in ?? 3600),
      http_header: { key: 'Authorization', value: `Bearer ${tk.access_token}` },
    }],
  }));
  metering._setPlatformReader({ listTenantSettings: async () => [] });

  const gravadas = [];
  const ql = {
    SELECT: Object.assign((...a) => ql.SELECT.from(...a), {
      one: { from: () => ({ columns() { return this; }, where() { return this; } }) },
      from: () => ({ columns() { return this; }, where() { return this; } }),
    }),
    INSERT: { into: (entity) => ({ entries(e) { gravadas.push({ entity, ...e }); return this; } }) },
    UPDATE: () => ({ set() { return this; }, where() { return this; } }),
  };
  const db = { async run(q) { return q && q.entity !== undefined ? 1 : (Array.isArray(q) ? q : null); } };
  // INSERT captura via entries(); SELECTs voltam null/[] (linha nova sempre).
  const dbCapturador = { async run(q) { if (q === null) return null; return (q && q.op) ? null : 1; } };
  void db; void dbCapturador;

  // `orchestrate` não recebe mais `db` (PLAN_CTX_IA_CONVERSA §4.2): ele abre as
  // PRÓPRIAS transações curtas para o gate de teto e o metering. O dublê de
  // `cds` resolve `tx` no db falso — é por ele que as gravações do metering
  // continuam sendo capturadas em `gravadas`.
  const dbFalso = { async run() { return null; } };
  const r = await orchestration.orchestrate({
    tenant: 't-e2e', operation: 'copilot.title', input: 'Responda com uma única palavra: OK',
    cds: { ql, tx: async (_ctx, fn) => fn(dbFalso) }, logger: console,
  });

  assert.ok(typeof r.content === 'string' && r.content.trim().length > 0, 'content vazio');
  assert.ok(r.usage.totalTokens >= 1 && r.usage.totalTokens <= 100,
    `totalTokens fora do plausível para o título: ${r.usage.totalTokens}`);
  const rica = gravadas.find((g) => g.entity === metering.AI_COUNTERS);
  assert.ok(rica && rica.totalTokens === r.usage.totalTokens,
    'metering não tentou gravar a linha rica com o usage real');

  say(`  ok  TC-IAF-12: cadeia real — content=${JSON.stringify(r.content.slice(0, 30))} tokens=${r.usage.totalTokens} model=${r.model}`);
  say('\nOK — 1 caso(s), nenhum falhou.\n');
})().catch((e) => { console.error(`FAIL TC-IAF-12: ${e.stack || e.message}`); process.exit(1); });
