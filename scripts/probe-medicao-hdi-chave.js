#!/usr/bin/env node
'use strict';

/**
 * probe-medicao-hdi-chave.js — medição (a) da ETAPA 0 do
 * PROMPT_CTX_MEDICAO_TRANSVERSAL (PLAN P8 / R1): o HDI aceita que `dimension`
 * entre na CHAVE PRIMÁRIA de `ConsumptionCounters` numa tabela COM LINHAS?
 *
 * POR QUE ESTE ARQUIVO EXISTE VERSIONADO
 * ──────────────────────────────────────
 * Instrumento de prova é entrega, não rascunho (molde: probe-afinidade-runtime.js).
 * A decisão entre o caminho principal do PLAN §2 (chave alterada) e o fallback
 * (`UsageCounters` + união no leitor) depende SÓ desta saída.
 *
 * O QUE ELE PROVA — e o que NÃO prova
 * ───────────────────────────────────
 *   E1 — deploy v1 (chave period, metric) num container DESCARTÁVEL + 3 linhas;
 *   E2 — deploy v2 (chave period, metric, dimension NOT NULL DEFAULT '' +
 *        UsageSamples) sobre a tabela com linhas: o plugin `hdbtable` migra ou
 *        recusa? PK antes/depois lida de SYS.CONSTRAINTS, linhas preservadas
 *        com `dimension = ''`;
 *   E3 — a UNIQUE de `UsageSamples.day` colide na repetição (o árbitro da
 *        amostra diária do ADR-0040 r.3).
 * Mesmo plugin e mesma versão de `@sap/hdi-deploy` que o `cds-mtx upgrade`
 * usa, porque roda DENTRO do droplet do `mav-ctx-mtx`. NÃO prova o upgrade da
 * frota em si (é o hook `upgrade-all` do deploy — ETAPA 11).
 *
 * SEGURANÇA: só aceita `PROBE_VCAP` cujo binding tenha `probe` no nome. O
 * container do provider (`mav-ctx-hdi`) e os dos tenants NUNCA são tocados.
 *
 * COMO RODAR (operador logado no espaço do DEV):
 *
 *   cf create-service hana hdi-shared mav-ctx-probe-hdi && cf create-service-key mav-ctx-probe-hdi probe
 *   KEY=$(cf service-key mav-ctx-probe-hdi probe | sed '1,2d')
 *   VCAP=$(node -e "const k=JSON.parse(process.argv[1]);console.log(JSON.stringify({hana:[{name:'mav-ctx-probe-hdi',label:'hana',plan:'hdi-shared',tags:['hana'],credentials:k.credentials||k}]}))" "$KEY")
 *   cat scripts/probe-medicao-hdi-chave.js | cf ssh mav-ctx-mtx -c \
 *     "cat > /tmp/probe.js && PROBE_VCAP='$VCAP' /home/vcap/deps/0/bin/node /tmp/probe.js"
 *   cf delete-service-key -f mav-ctx-probe-hdi probe && cf delete-service -f mav-ctx-probe-hdi
 *
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1.
 * A service key nunca é gravada em disco; o container é apagado pelo operador.
 */

const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const RAIZ = process.env.PROBE_ROOT || '/tmp/probe-hdi';
const NODE = process.execPath;
const VCAP = process.env.PROBE_VCAP;
const diga = (s) => process.stdout.write(s + '\n');

// ── Artefatos gerados por `npx cds compile <schema mínimo> --to hana` (cds 10.0.5, 2026-09-19) ──
const HDICONFIG = JSON.stringify({
  file_suffixes: {
    csv: { plugin_name: 'com.sap.hana.di.tabledata.source' },
    hdbcalculationview: { plugin_name: 'com.sap.hana.di.calculationview' },
    hdbconstraint: { plugin_name: 'com.sap.hana.di.constraint' },
    hdbindex: { plugin_name: 'com.sap.hana.di.index' },
    hdbtable: { plugin_name: 'com.sap.hana.di.table' },
    hdbtabledata: { plugin_name: 'com.sap.hana.di.tabledata' },
    hdbview: { plugin_name: 'com.sap.hana.di.view' },
  },
}, null, 2);
const TABELA_V1 = [
  'COLUMN TABLE mav_context_ConsumptionCounters (',
  '  period NVARCHAR(7) NOT NULL,',
  '  metric NVARCHAR(30) NOT NULL,',
  '  value BIGINT NOT NULL DEFAULT 0,',
  '  PRIMARY KEY(period, metric)',
  ')', ''].join('\n');
const TABELA_V2 = [
  'COLUMN TABLE mav_context_ConsumptionCounters (',
  '  period NVARCHAR(7) NOT NULL,',
  '  metric NVARCHAR(30) NOT NULL,',
  "  dimension NVARCHAR(40) NOT NULL DEFAULT '',",
  '  value BIGINT NOT NULL DEFAULT 0,',
  '  PRIMARY KEY(period, metric, dimension)',
  ')', ''].join('\n');
const AMOSTRAS_V2 = [
  'COLUMN TABLE mav_context_UsageSamples (',
  '  day NVARCHAR(10) NOT NULL,',
  '  sampledAt TIMESTAMP NOT NULL,',
  '  PRIMARY KEY(day)',
  ')', ''].join('\n');

function montar() {
  const v1 = path.join(RAIZ, 'v1', 'src');
  const v2 = path.join(RAIZ, 'v2', 'src');
  fs.rmSync(RAIZ, { recursive: true, force: true });
  fs.mkdirSync(v1, { recursive: true });
  fs.mkdirSync(v2, { recursive: true });
  fs.writeFileSync(path.join(v1, '.hdiconfig'), HDICONFIG);
  fs.writeFileSync(path.join(v2, '.hdiconfig'), HDICONFIG);
  fs.writeFileSync(path.join(v1, 'mav.context.ConsumptionCounters.hdbtable'), TABELA_V1);
  fs.writeFileSync(path.join(v2, 'mav.context.ConsumptionCounters.hdbtable'), TABELA_V2);
  fs.writeFileSync(path.join(v2, 'mav.context.UsageSamples.hdbtable'), AMOSTRAS_V2);
}

if (!VCAP) { diga('FALHA — PROBE_VCAP ausente (service key do container descartável)'); process.exit(1); }
const vcap = JSON.parse(VCAP);
const hana = (vcap.hana || [])[0];
if (!hana || !/probe/i.test(hana.name)) {
  diga(`FALHA — o binding em PROBE_VCAP não é o container descartável (name=${hana && hana.name})`);
  process.exit(1);
}
const cred = hana.credentials;
diga(`medida: container=${hana.name} plan=${hana.plan} schema=${cred.schema} host=${cred.host}`);

function acharHdiDeploy() {
  const candidatos = [
    process.env.HDI_DEPLOY,
    '/home/vcap/deps/0/node_modules/@sap/hdi-deploy/deploy.js',
    '/home/vcap/app/node_modules/@sap/hdi-deploy/deploy.js',
    path.join(process.cwd(), 'node_modules/@sap/hdi-deploy/deploy.js'),
  ].filter(Boolean);
  const achado = candidatos.find((p) => fs.existsSync(p));
  if (!achado) { diga('FALHA — @sap/hdi-deploy não encontrado: ' + candidatos.join(', ')); process.exit(1); }
  const v = JSON.parse(fs.readFileSync(path.join(path.dirname(achado), 'package.json'), 'utf8')).version;
  diga(`medida: hdi-deploy=${achado} versão=${v}`);
  return achado;
}

function deploy(HDI, versao) {
  const cwd = path.join(RAIZ, versao);
  diga(`\n== deploy ${versao} (${fs.readdirSync(path.join(cwd, 'src')).join(', ')})`);
  const r = spawnSync(NODE, [HDI, '--exit', '--auto-undeploy'], {
    cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    // Só o binding do container descartável é visível ao deployer: VCAP_SERVICES
    // substituído inteiro e TARGET_CONTAINER cravado — nunca o `mav-ctx-hdi` do
    // droplet. (Sem HDI_DEPLOY_MODE: o deployer recusa valores desconhecidos.)
    env: { ...process.env, VCAP_SERVICES: VCAP, TARGET_CONTAINER: hana.name },
  });
  const saida = (r.stdout || '') + (r.stderr || '') + (r.error ? `\n[spawn] ${r.error.message}` : '');
  const linhas = saida.split(/\r?\n/).filter((l) => l.trim());
  // Sucesso: só as linhas que contam a história; falha: as últimas 60 CRUAS —
  // um filtro engoliu o motivo da primeira execução (2026-09-19).
  const mostrar = r.status === 0
    ? linhas.filter((l) => /Error|error|Warning|Deploying|Deployment|Making|Migrat|migrat|table|TABLE|Successfully|failed|Failed/i.test(l)).slice(-40)
    : linhas.slice(-60);
  diga(mostrar.map((l) => '   | ' + l).join('\n'));
  diga(`   exit=${r.status}${r.signal ? ` signal=${r.signal}` : ''}`);
  return r.status === 0;
}

async function conectar() {
  const opcoes = { host: cred.host, port: Number(cred.port), user: cred.user, password: cred.password };
  // O probe roda em /tmp: os módulos vêm do app do droplet, nunca do CWD.
  const APP = process.env.APP_HOME || '/home/vcap/app';
  const requireDoApp = (m) => require(path.join(APP, 'node_modules', m));
  try {
    const hc = requireDoApp('@sap/hana-client');
    const conn = hc.createConnection();
    await new Promise((res, rej) => conn.connect({ serverNode: `${opcoes.host}:${opcoes.port}`, uid: opcoes.user, pwd: opcoes.password, encrypt: true, sslValidateCertificate: false }, (e) => (e ? rej(e) : res())));
    diga('medida: cliente SQL = @sap/hana-client');
    return {
      exec: (sql) => new Promise((res, rej) => conn.exec(sql, (e, rows) => (e ? rej(e) : res(rows)))),
      fim: () => conn.disconnect(),
    };
  } catch {
    const hdb = requireDoApp('hdb');
    const conn = hdb.createClient({ ...opcoes, useTLS: true, rejectUnauthorized: false });
    await new Promise((res, rej) => conn.connect((e) => (e ? rej(e) : res())));
    diga('medida: cliente SQL = hdb');
    return {
      exec: (sql) => new Promise((res, rej) => conn.exec(sql, (e, rows) => (e ? rej(e) : res(rows)))),
      fim: () => conn.end(),
    };
  }
}

// Nomes FÍSICOS: o DDL do artefato é sem aspas e o HANA os grava em MAIÚSCULAS
// (é o que o runbook §5.6 consulta). Entre aspas seriam sensíveis a caixa —
// medido em 2026-09-19: "invalid table name … mav_context_ConsumptionCounters".
const T = 'MAV_CONTEXT_CONSUMPTIONCOUNTERS';
const U = 'MAV_CONTEXT_USAGESAMPLES';
const pkDe = (db) => db.exec(
  `SELECT COLUMN_NAME FROM SYS.CONSTRAINTS WHERE SCHEMA_NAME='${cred.schema}' AND TABLE_NAME='${T}' AND IS_PRIMARY_KEY='TRUE' ORDER BY POSITION`
).then((rows) => rows.map((r) => r.COLUMN_NAME).join(','));

(async () => {
  montar();
  const HDI = acharHdiDeploy();
  if (!deploy(HDI, 'v1')) { diga('FALHA — deploy v1 (linha de base) não aplicou'); process.exit(1); }
  const db = await conectar();
  await db.exec(`SET SCHEMA "${cred.schema}"`);
  await db.exec(`INSERT INTO ${T} (period, metric, value) VALUES ('2026-08','scanRuns',75)`);
  await db.exec(`INSERT INTO ${T} (period, metric, value) VALUES ('2026-09','scanRuns',68)`);
  await db.exec(`INSERT INTO ${T} (period, metric, value) VALUES ('2026-09','ingestedEvents',12300)`);
  const antes = await db.exec(`SELECT period, metric, value FROM ${T} ORDER BY period, metric`);
  diga(`medida: linhas ANTES do upgrade = ${antes.length} → ${JSON.stringify(antes)}`);
  diga(`medida: PK ANTES = ${await pkDe(db)}`);

  if (!deploy(HDI, 'v2')) {
    const depois = await db.exec(`SELECT period, metric, value FROM ${T} ORDER BY period, metric`);
    diga(`medida: deploy v2 REPROVOU; linhas preservadas = ${depois.length}; PK = ${await pkDe(db)}`);
    db.fim();
    diga('FALHA — o HDI recusou a mudança de chave primária com linhas: vale o fallback do PLAN §2 (UsageCounters + união no leitor)');
    process.exit(1);
  }
  const depois = await db.exec(`SELECT period, metric, dimension, value FROM ${T} ORDER BY period, metric`);
  diga(`medida: linhas DEPOIS do upgrade = ${depois.length} → ${JSON.stringify(depois)}`);
  const pkDepois = await pkDe(db);
  diga(`medida: PK DEPOIS = ${pkDepois}`);
  const amostras = await db.exec(`SELECT COUNT(*) AS N FROM ${U}`);
  diga(`medida: UsageSamples criada, linhas = ${amostras[0].N}`);
  await db.exec(`INSERT INTO ${U} (day, sampledAt) VALUES ('2026-09-19', CURRENT_UTCTIMESTAMP)`);
  let colidiu = false;
  try {
    await db.exec(`INSERT INTO ${U} (day, sampledAt) VALUES ('2026-09-19', CURRENT_UTCTIMESTAMP)`);
  } catch (e) {
    colidiu = true;
    diga(`medida: 2º INSERT do mesmo dia → code=${e.code} ${String(e.message).slice(0, 120)}`);
  }
  db.fim();

  const dim = (r) => (r.DIMENSION !== undefined ? r.DIMENSION : r.dimension);
  const preservou = depois.length === antes.length && depois.every((r) => dim(r) === '');
  const pkOk = pkDepois.toLowerCase() === 'period,metric,dimension';
  if (preservou && pkOk && colidiu) {
    diga('OK — o HDI migrou a tabela com linhas para a chave (period, metric, dimension); linhas preservadas com dimension vazia; UsageSamples.day colide na repetição');
    process.exit(0);
  }
  diga(`FALHA — preservou=${preservou} pkOk=${pkOk} colidiu=${colidiu}`);
  process.exit(1);
})().catch((e) => { diga(`FALHA — ${e.stack || e.message}`); process.exit(1); });
