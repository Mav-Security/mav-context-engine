#!/usr/bin/env node
'use strict';

/**
 * probe-medicao-system-user.js — medição (b) da ETAPA 0 do
 * PROMPT_CTX_MEDICAO_TRANSVERSAL (PLAN P8 / R2): um token client-credentials
 * REAL, cunhado pela XSUAA vinculada ao `mav-ctx-srv`, passa pela MESMA fábrica
 * de usuário do CAP (`jwt-auth.js#_get_user_factory`) e o probe imprime
 * `user.is('system-user')`. É o predicado da fronteira de canal (PLAN §3.6).
 *
 * POR QUE ESTE ARQUIVO EXISTE VERSIONADO
 * ──────────────────────────────────────
 * Instrumento de prova é entrega, não rascunho (molde: probe-afinidade-runtime.js).
 * O contrato estático está em `node_modules/@sap/cds/lib/srv/middlewares/auth/
 * jwt-auth.js:70-73` (cds 10.0.5); este probe confirma com token e landscape
 * reais — a norma 3 do ADR-0020 manda medir, nunca presumir.
 *
 * O QUE ELE PROVA — e o que NÃO prova
 * ───────────────────────────────────
 *   E1 — `/oauth/token` da XSUAA vinculada emite token `grant_type=client_credentials`;
 *   E2 — a fábrica de usuário do CAP marca `system-user` (e `internal-user`,
 *        porque o clientid é o do próprio app);
 *   E3 — o token autentica no serviço servido (`GET localhost:8080/main/$metadata` → 200,
 *        caminho interno do droplet, sem approuter — pitfalls §4.20).
 * NÃO prova o `before('*')` da fronteira (é a ETAPA 5) nem o `+1` em
 * `channelCalls/API` (elo 5 da cadeia, ETAPA 11).
 *
 * COMO RODAR (operador logado no espaço do DEV):
 *
 *   cat scripts/probe-medicao-system-user.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production /home/vcap/deps/0/bin/node /tmp/probe.js"
 *
 * Nada é gravado: credencial e token vivem só na memória do processo.
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1.
 */

const path = require('node:path');
const APP = process.env.APP_HOME || '/home/vcap/app';
const cds = require(path.join(APP, 'node_modules/@sap/cds'));
const diga = (s) => process.stdout.write(s + '\n');

(async () => {
  const auth = cds.env.requires.auth || {};
  const creds = auth.credentials;
  diga(`medida: cds.version=${cds.version} auth.kind=${auth.kind}`);
  if (!creds || !creds.url || !creds.clientid) {
    diga('FALHA — sem credenciais XSUAA em cds.env.requires.auth');
    process.exit(1);
  }
  diga(`medida: xsappname=${creds.xsappname} uaadomain=${creds.uaadomain || '(vazio)'} url=${creds.url}`);

  // E1 — token client-credentials REAL na XSUAA do app.
  const basic = Buffer.from(`${creds.clientid}:${creds.clientsecret}`).toString('base64');
  const r = await fetch(`${creds.url}/oauth/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) {
    diga(`FALHA — /oauth/token respondeu ${r.status}: ${(await r.text()).slice(0, 200)}`);
    process.exit(1);
  }
  const token = (await r.json()).access_token;
  const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  diga(`medida: token.grant_type=${payload.grant_type} token.zid=${payload.zid} token.scope=${JSON.stringify(payload.scope || [])}`);

  // E2 — o MESMO caminho do CAP: securityContext via xssec + fábrica de usuário.
  const xssec = require(path.join(APP, 'node_modules/@sap/cds/lib/srv/middlewares/auth/xssec'));
  const jwtAuth = require(path.join(APP, 'node_modules/@sap/cds/lib/srv/middlewares/auth/jwt-auth.js'));
  const serviceConfig = { validation: { signatureCache: { enabled: true } } };
  const service = !creds.uaadomain ? new xssec.XsaService(creds, serviceConfig) : new xssec.XsuaaService(creds, serviceConfig);
  const ctx = await xssec.createSecurityContext(service, { req: { headers: { authorization: `Bearer ${token}` } } });
  const user = jwtAuth._get_user_factory(creds, creds.xsappname, auth.kind)(ctx);
  const grant = typeof ctx.token.getGrantType === 'function' ? ctx.token.getGrantType() : '(sem getGrantType)';
  diga(`medida: user.id=${user.id} is('system-user')=${user.is('system-user')} is('internal-user')=${user.is('internal-user')} tokenInfo.getGrantType()=${grant} zoneId=${ctx.token.getZoneId()}`);

  // E3 — o token AUTENTICA no serviço servido: qualquer status ≠ 401. Um 403 é
  // "autenticado, sem papel" (o token client-credentials da instância traz só
  // `uaa.resource`, e o MainService exige papel de negócio) — medido em
  // 2026-09-19: `is('system-user')=true` com `$metadata → 403`. Autorizar o
  // cliente técnico é assunto de `xs-security.json` (authorities), não desta
  // medição, cujo portão é só a derivação de `system-user`.
  const m = await fetch('http://localhost:8080/main/$metadata', { headers: { Authorization: `Bearer ${token}` } });
  diga(`medida: GET localhost:8080/main/$metadata com o token → ${m.status} (${m.status === 401 ? 'NÃO autenticou' : m.status === 403 ? 'autenticou, sem papel' : 'autenticou'})`);

  const ok = user.is('system-user') === true && payload.grant_type === 'client_credentials' && m.status !== 401;
  diga(ok
    ? "OK — token client-credentials real é reconhecido como system-user pela fábrica de usuário do CAP e autentica no serviço"
    : 'FALHA — system-user não derivado (ou o token não autentica): vale o fallback R2 do PLAN (grant type)');
  process.exit(ok ? 0 : 1);
})().catch((e) => { diga(`FALHA — ${e.stack || e.message}`); process.exit(1); });
