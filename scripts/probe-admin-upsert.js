#!/usr/bin/env node
'use strict';

/**
 * probe-admin-upsert.js — mede o contrato do `UPSERT … WITH PRIMARY KEY` no
 * HANA REAL (Diretiva 7 do PROMPT_CTX_ADMIN_CONSUMO: o statement não tinha
 * contrato medido no repo; a suíte roda em SQLite e não alcança o dialeto).
 *
 * Instrumento de prova é entrega, não rascunho (lição do probe-exa-runtime.js
 * — a versão de scratchpad SUMIU e a DT ficou sem instrumento).
 *
 * O QUE PROVA: dois UPSERTs na MESMA chave `(tenant-de-probe, knob)` com
 * valores distintos terminam em UMA linha com o SEGUNDO valor (upsert
 * idempotente por PK). Limpa a linha de probe ao final.
 *
 * COMO RODAR (droplet do srv deployado, onde o binding resolve):
 *   cat scripts/probe-admin-upsert.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-upsert.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production /home/vcap/deps/0/bin/node /tmp/probe-upsert.js"
 *
 * Saída: `PROBE OK — upsert idempotente, valor final=<v2>` e exit 0;
 * qualquer outra coisa = FAIL com o erro do dialeto e exit 1 (aí vale o
 * fallback decidido no PLAN §4.1: UPDATE-então-INSERT no mesmo ponto único).
 */

const TENANT_PROBE = '00000000-0000-0000-0000-00000000probe';
const KNOB = 'CREDIT_MONTHLY_CAP';

(async () => {
  const { createPlatformReader, createPlatformDb, T_TENANT_SETTINGS } = require('../srv/lib/platform-reader');
  const reader = createPlatformReader({ logger: console });
  if (!reader.isAvailable()) {
    console.log('PROBE FAIL — binding platform-db indisponível neste ambiente');
    process.exit(1);
  }
  const cds = require('@sap/cds');
  const db = createPlatformDb(cds.env.requires['platform-db'].credentials, console);

  try {
    await reader.writeTenantSetting(TENANT_PROBE, KNOB, '111');
    await reader.writeTenantSetting(TENANT_PROBE, KNOB, '222');
    const rows = await db.run(
      `SELECT PARAMVALUE AS "paramValue" FROM ${T_TENANT_SETTINGS}
        WHERE TENANT_TENANTID = ? AND PARAMNAME = ?`,
      [TENANT_PROBE, KNOB]
    );
    if (rows.length === 1 && rows[0].paramValue === '222') {
      console.log('PROBE OK — upsert idempotente, valor final=222');
    } else {
      console.log(`PROBE FAIL — esperado 1 linha com '222', veio: ${JSON.stringify(rows)}`);
      process.exitCode = 1;
    }
  } catch (e) {
    console.log(`PROBE FAIL — ${e.message}`);
    process.exitCode = 1;
  } finally {
    try {
      await db.run(
        `DELETE FROM ${T_TENANT_SETTINGS} WHERE TENANT_TENANTID = ?`,
        [TENANT_PROBE]
      );
    } catch (e) { console.log(`(limpeza falhou: ${e.message} — remover a linha de probe manualmente)`); }
    reader.close(); db.close();
  }
})();
