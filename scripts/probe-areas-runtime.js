#!/usr/bin/env node
'use strict';

/**
 * probe-areas-runtime.js — os PORTÕES DE PAYLOAD e a cadeia de observação dos
 * packs de Audit Log POR ÁREA, contra o HANA REAL do tenant.
 *
 * POR QUE ESTE ARQUIVO EXISTE VERSIONADO
 * ──────────────────────────────────────
 * Instrumento de prova é entrega, não rascunho: um probe que vive no scratchpad
 * some, e a próxima tentativa de provar a mesma coisa recomeça do zero. Mesmo
 * motivo do `probe-afinidade-runtime.js`, cuja receita de execução esta aqui
 * repete.
 *
 * TRÊS MODOS
 * ──────────
 *   --gates   ANTES de redigir os packs, no droplet atual, sem deploy: decide
 *             as 6 linhas de portão — regra só entra em pack com registro cru
 *             real. SOMENTE LEITURA: nenhuma escrita no banco.
 *   --before  ANTES do deploy que descontinua os packs antigos, no droplet
 *             atual: `packId`, `version`, `matrix_ID` e `active` de cada pack
 *             antigo instalado, e a linha copiável `PROBE_ACTIVE_ANTES=…` que o
 *             default recebe. SOMENTE LEITURA.
 *   (default) DEPOIS do deploy e da instalação das 4 áreas pela API: elos
 *             E2a..E6 da cadeia de observação (PLAN §5.2). E2 e E4 só leem; E5
 *             e E6 ESCREVEM — chaves sintéticas `PROBE-AREA`, revertidas no
 *             `finally` e conferidas depois da limpeza.
 *
 * O QUE O --gates MEDE — e o que NÃO mede
 * ───────────────────────────────────────
 *   G1 — AS FONTES MEDIDAS. Toda `Sources` com `connectorType` AUDITLOG ou
 *        NULL (a coluna nasce NULL e o 1º SCAN a pina), com a cadência e os
 *        últimos jobs SCAN de cada uma — é daí que sai "quando roda a próxima
 *        varredura" para decidir se vale provocar e medir de novo.
 *   G2 — A CONTAGEM POR PORTÃO nos `Events` dessas fontes dos últimos 30 dias,
 *        DECIDIDA EM JS sobre `JSON.parse(normalized)`. Nunca LIKE/= sobre
 *        `normalized`: LargeString é NCLOB no HANA e não se compara (pitfall
 *        §3.1b); e volta como Buffer, não string (§3.1a).
 *   G3 — O REGISTRO CRU. Para cada portão com evento, `RawStaging.raw` do mais
 *        recente — o material da fixture, já com `origem`. O staging vive só
 *        até o fecho do ARCHIVE da janela-dia: evento contado sem raw é evento
 *        já arquivado.
 *
 *   NÃO mede: se a regra CASA o registro (é a TC-AREA-8, sobre a fixture), nem
 *   evento fora da janela ou de fonte de outro conector.
 *
 * Regra de decisão por linha (coluna "decisão" da tabela):
 *   raw disponível do evento que a regra    → aberto
 *   aceita (ator humano, nas quatro regras
 *   que exigem isSystemUser=false)
 *   service binding sem evento ou sem raw   → provocar — criar e apagar uma
 *                                             service key e medir de novo
 *                                             depois da varredura seguinte
 *   demais sem evento ou sem raw aceito     → fechado — assinatura SaaS e dado
 *                                             pessoal são atos do operador e
 *                                             não se provocam
 *
 * Coluna "humanos": eventos do portão com `isSystemUser === 'false'`. Quatro das
 * seis regras exigem ator humano: nelas, o raw do evento mais recente sai como
 * `RAW-NEGATIVO` quando o ator é técnico (serve à fixture só como negativo), e o
 * raw do humano mais recente, se houver, sai na linha `RAW-HUMANO`.
 *
 * O QUE O --before MEDE
 * ─────────────────────
 *   Para `btp-audit-baseline` e `btp-auditlog-corpus` que estiverem em
 *   `ContentPacks`: `version`, `matrix_ID`, `active` e `publishedVersion` da
 *   matriz gerenciada e quantas regras estão habilitadas. É a foto de ANTES que
 *   dá sentido à E2d — `active` lido depois do sync e comparado com ele mesmo
 *   seria asserção tautológica. Por isso o --before FALHA, sem a linha
 *   copiável, quando um pack antigo já está em 2.0.0 ou com `lastSyncOutcome`
 *   "descontinuado…": rodou tarde.
 *
 *   PROBE_ACTIVE_ANTES — `<packId>:<matrix_ID|->:<true|false|->`, itens
 *   separados por vírgula (`-` = sem matriz gerenciada); `nenhum` quando nenhum
 *   pack antigo estava instalado. Sem espaço nem ponto e vírgula: passa pelo
 *   `-c` do `cf ssh` sem aspas extras. O default aceita o valor e também a linha
 *   inteira, com o prefixo.
 *
 * O QUE O default MEDE — e o que NÃO mede
 * ────────────────────────────────────────
 *   E2a — O SYNC ENTROU NO DIFF. Cada pack antigo em `ContentPacks` está em
 *         2.0.0, com `lastSyncOutcome` começando por `descontinuado`.
 *   E2b — AS REGRAS SAÍRAM. 0 regras dos packs antigos com `enabled=true`,
 *         contado em JS sobre o total (0 de 0 é FALHA, não verde).
 *   E2c — A MATRIZ ESVAZIOU. A última `MatrixVersions` de cada matriz antiga
 *         tem `snapshotRules` === `[]` (texto lido e comparado em JS: NCLOB) e é
 *         a `publishedVersion` — a que o motor lê.
 *   E2d — O `active` FICOU. `RuleMatrices.active` de cada matriz antiga igual ao
 *         de `PROBE_ACTIVE_ANTES`; sem a variável, FALHA dizendo que ela falta.
 *   E4a — AS 4 ÁREAS INSTALADAS. identity, security, compliance e platform em
 *         `ContentPacks`, cada uma com matriz `origin=MAV`, `active=false`,
 *         `publishedVersion=1` e `connectorType` NULL; o que faltar é nomeado.
 *   E4b — COMPOSIÇÃO. `MatrixRules` por matriz = `rules.length` do pack no
 *         catálogo DEPLOYADO (`srv/packs`, lido por `content-packs.js`).
 *   E4c — REGRAS TIPADAS. `Rules` das 4 = soma do catálogo, todas AUDITLOG. A
 *         lista dos 4 packIds é explícita: `LIKE 'btp-auditlog-%'` também
 *         pegaria as 32 regras do corpus descontinuado.
 *   E4d — COMPLIANCE PROTEGIDA. Toda regra da compliance com
 *         `baselineProtected=true`.
 *   E5  — GÊMEA = 2 PÚBLICOS. `setMatrixActive(true)` em identity e compliance
 *         pelo MainService servido (a trilha `activeChangedBy` é a dele);
 *         DEPOIS 1 `Events` de autoatribuição numa fonte sintética (category
 *         audit.configuration, objectTypeNorm xsrolecollection2user, crudType
 *         CREATE, isSystemUser 'false', onBehalfOf = targetUserId) e
 *         `classifyPending(tx, { cds, sourceId, tenant, connectorType:
 *         'AUDITLOG' })` → 2 Findings NEW de access-principal-grant-self, um
 *         por matriz, com regras distintas (casa e gêmea), 1 de
 *         access-principal-grant em identity (co-disparo declarado), nada mais
 *         nas duas; 3 CooldownStates. As duas voltam ao active de antes ANTES
 *         do E6.
 *   E6  — LIMIAR NOVO. `setMatrixActive(true)` em security; 100
 *         PrincipalAuthenticationFailure do mesmo `sb-…`, todos no MESMO
 *         instante (janela tumbling, ADR-0035) → 2 Findings NEW na matriz de
 *         security (auth-client-auth-failed-burst e -severe) e, no livro dela,
 *         100 AggregateContributions por regra, 200 no total.
 *
 *   Sem as 4 áreas instaladas e publicadas, E5 e E6 saem FALHA SEM ESCREVER
 *   nada: o probe não instala pack (elo 4 é ato pela API). Exceção de banco
 *   dentro de E2 ou de E4 vira FALHA nas asserções do bloco que ainda não
 *   tinham saído — e, em E4, E5/E6 também saem FALHA sem escrever. Só a
 *   leitura de `ContentPacks`, antes da 1ª asserção, cai em `FALHA — exceção
 *   não tratada`.
 *
 *   LIMPEZA — a linha `limpeza` relê DEPOIS de apagar: `Sources`, `Events`,
 *   `CooldownStates`, `ClassifyLeases`, `MatrixSources` e `Jobs` das fontes
 *   sintéticas; `Findings` e `AggregateContributions` dos eventos criados;
 *   `AggregateStates` de cada chave `(matriz, regra, windowStart, groupHash)`
 *   lida no livro desses eventos; e o `active` de cada matriz que o probe
 *   ativou. Estado que sobre com `fired=true` calaria o E6 da execução
 *   seguinte na mesma janela — por isso sai FALHA, nomeando a chave.
 *
 *   NÃO mede: a lista servida e o 409 do descontinuado (elo 3, coleção
 *   `.http`), a tela (elo 7), o e-mail (elo 8), a passada do pack-sync em si
 *   (E2 lê o que ela deixou), nem o registro CRU casar a regra — os eventos de
 *   E5/E6 já nascem normalizados, e o registro real contra a regra é a
 *   TC-AREA-8, sobre a fixture.
 *
 * A FONTE SINTÉTICA — o que a classificação exige para enxergar a matriz
 *   (srv/lib/classifier.js, `loadEligibleMatrices`):
 *   • na matriz, só `active` e `publishedVersion` — nada a criar;
 *   • tipo: a fonte nasce com `connectorType` AUDITLOG e o tipo também vai por
 *     parâmetro; as entradas do snapshot são AUDITLOG e as matrizes de área,
 *     NULL — nada é pulado por afinidade;
 *   • escopo: matriz SEM linha em `MatrixSources` vale para todas as fontes;
 *     matriz escopada só enxerga a fonte sintética com o vínculo, que o probe
 *     cria pelo `db` (pelo serviço, o vínculo viraria a matriz para rascunho) e
 *     apaga na limpeza;
 *   • System: nenhum — `Sources.system` é opcional;
 *   • a fonte entra pelo `db` com `enabled=false`: o CREATE pelo serviço
 *     enfileiraria SCAN de destination inexistente, e scan-recovery e watchdog
 *     só olham `enabled=true`.
 *
 * EFEITO COLATERAL DO default — aceito, e por isso escrito aqui
 *   • identity e compliance (E5) e security (E6) ficam ATIVAS enquanto o probe
 *     classifica. A duração não é promessa deste cabeçalho: sai medida na
 *     linha `  intervalo ativo: …`. A trilha `activeChangedBy/At` registra a
 *     ida e a volta, e o `active` final é o de antes (conferido na linha
 *     `limpeza`);
 *   • EVENTO REAL classificado nesse intervalo — um SCAN que feche com a área
 *     ativa — é avaliado pela matriz de área e gera `Findings`,
 *     `CooldownStates` e `AggregateStates` REAIS, que a limpeza NÃO apaga (ela
 *     só apaga o sintético). O agendador do digest não filtra por `active`
 *     (`schedule` em `srv/lib/notify/digest.js`): o achado real notificável
 *     fica NEW e sai no 1º digest em que a matriz tiver destinatário —
 *     inclusive depois que a área for ativada de verdade. A linha `intervalo ativo` conta os achados
 *     de evento NÃO sintético nascidos nas matrizes que o probe ativou (desde 1
 *     min antes da 1ª ativação: o `detectedAt` é o instante em que o
 *     `classifyPending` do worker começou, no relógio de outro contêiner). Por
 *     isso: rode o default LOGO DEPOIS de um SCAN — a cadência e os últimos
 *     SCAN de cada fonte saem do --gates (G1);
 *   • os Findings sintéticos NEW existem nesse intervalo — um DIGEST que rode
 *     nele pode levá-los num e-mail; a limpeza apaga os Findings e avisa, mas a
 *     linha de `Notifications` fica;
 *   • qualquer OUTRA matriz ativa sem escopo por fonte também avalia a fonte
 *     sintética: os achados dela saem nas linhas de detalhe e são apagados
 *     junto; estado de agregação que ela divida com evento real não é apagado e
 *     derruba a linha `limpeza`;
 *   • em HANA o classificador grava `ClassifyLeases` da fonte sintética — a
 *     limpeza apaga.
 *
 * QUEDA NO MEIO (queda do `cf ssh`, OOM do contêiner) — o `finally` não roda:
 *   • o resíduo sintético fica, e a execução seguinte o apaga antes de medir
 *     (linha `(resíduo de execução anterior apagado: …)`);
 *   • a área ativada fica `active=true`, e a execução seguinte lê esse `true`
 *     como o de antes e NÃO o restaura — só a E4a acusa (`active=true`). Antes
 *     de re-rodar, desative pela API cada área acusada:
 *     `POST /main/setMatrixActive` com `{ "matrix": "<ID>", "active": false }`
 *     (coleção `docs/api/requests/01_motor_de_regras.http`);
 *   • estado de agregação cujo livro já foi apagado não é achável pelo
 *     resíduo: se a linha `limpeza` anterior acusou `AggregateStates`, apague
 *     as chaves que ela nomeou antes de re-rodar na mesma janela, senão o E6
 *     cai.
 *
 * COMO RODAR — a linha inteira, porque cada pedaço dela custou uma tentativa:
 *
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *
 *   # --gates (ETAPA 0, droplet atual, sem deploy)
 *   cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-areas.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT \
 *      /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"
 *
 *   # --before — no droplet ANTIGO, ANTES do `cf deploy`; guardar a saída
 *   cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-areas.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT \
 *      /home/vcap/deps/0/bin/node /tmp/probe-areas.js --before" | tee probe-areas-before.txt
 *   ANTES=$(grep -oE '^PROBE_ACTIVE_ANTES=[^[:space:]]+' probe-areas-before.txt | cut -d= -f2-)
 *
 *   # default — DEPOIS do deploy e do installContentPack ×4 pela API, logo
 *   # depois de um SCAN (cadência e últimos SCAN no G1 do --gates)
 *   cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-areas.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT PROBE_ACTIVE_ANTES=$ANTES \
 *      /home/vcap/deps/0/bin/node /tmp/probe-areas.js"
 *
 * Os detalhes que NÃO são opcionais (idênticos aos do probe irmão):
 *   • `scripts/` NÃO viaja no pacote — o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: `/home/vcap/deps/0/bin/node`;
 *   • sem `CDS_ENV=production` o CAP resolve `db` para SQLite e o probe mede um
 *     banco vazio em memória achando que mediu o HANA;
 *   • `cds.model` LINKADO antes do `connect`, senão as colunas voltam em
 *     MAIÚSCULAS e toda leitura vem `undefined` — verde sem ter olhado nada;
 *   • toda leitura dentro de `cds.tx({ tenant })`: `db.run` cru resolve
 *     tenant `undefined` no HANA;
 *   • o probe roda DENTRO do contêiner do `mav-ctx-srv` e divide a memória com
 *     ele: os eventos são lidos em lotes por chave e só as contagens ficam;
 *   • o default SERVE o `MainService` no próprio processo
 *     (`cds.serve('MainService').from(cds.model)`): serviço PROVIDO não se
 *     conecta de fora, e `setMatrixActive` só existe servido;
 *   • o default lê catálogo e classificador do droplet NOVO
 *     (`srv/lib/content-packs.js`, `srv/lib/classifier.js`): rodado antes do
 *     deploy, mediria o produto velho.
 *
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1. No
 * --gates, OK quer dizer "os 6 portões foram medidos sobre fonte VIVA" — aberto
 * ou fechado é o conteúdo da medição, não o veredito do probe. Fonte ausente ou
 * sem evento na janela é FALHA: portão não se fecha sobre vácuo. No --before,
 * OK quer dizer "a foto de antes foi lida", inclusive `nenhum`. No default, uma
 * linha por asserção — `E2a ok — <o que mediu>` ou `E2a FALHA — <o que viu>` —,
 * mais a linha `limpeza ok|FALHA — …` sempre que E5/E6 escreveram; a última é
 * `OK — …` só com as 10 asserções verdes e a limpeza conferida.
 */

const path = require('node:path');
const APP = process.env.APP_HOME || '/home/vcap/app';
const cds = require(path.join(APP, 'node_modules/@sap/cds'));

const { SELECT } = cds.ql;
const { INSERT, DELETE } = cds.ql;
const diga = (s) => process.stdout.write(s + '\n');
const AGUARDE = (ms) => new Promise((r) => setTimeout(r, ms));

const USO = 'uso: probe-areas-runtime.js [--gates | --before]   (sem argumento: cadeia pós-deploy E2a..E6, com PROBE_ACTIVE_ANTES do --before)';
const DIA_MS = 86_400_000;
const JANELA_DIAS = 30;
const LOTE = 1000;

async function aquecer(tenant, tentativas = 8) {
  for (let i = 1; i <= tentativas; i++) {
    try {
      await cds.tx({ tenant }, (tx) => tx.run(SELECT.one.from('mav.context.Sources').columns('ID')));
      diga(`  (pool aquecido na tentativa ${i})`);
      return true;
    } catch (e) {
      if (i === tentativas) throw new Error(`pool não aqueceu em ${tentativas} tentativas`, { cause: e });
      await AGUARDE(1500 * i);
    }
  }
  return false;
}

const iso = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString();
};

const maisRecente = (a, b) => new Date(a.occurredAt).getTime() > new Date(b.occurredAt).getTime();

/** LargeString: Buffer no HANA, string no sqlite, stream em leitura por partes. */
async function texto(v) {
  if (v === null || v === undefined) return '';
  if (Buffer.isBuffer(v)) return v.toString('utf8');
  if (typeof v === 'string') return v;
  if (typeof v[Symbol.asyncIterator] === 'function') {
    const partes = [];
    for await (const c of v) partes.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c), 'utf8'));
    return Buffer.concat(partes).toString('utf8');
  }
  return String(v);
}

// ═══════════════════════════════════════════════════════════════════════════
// Modo --gates — as 6 linhas de portão do PLAN §4.1
// ═══════════════════════════════════════════════════════════════════════════

// Prefixo idêntico ao regex do catálogo do Sentinel para assinatura SaaS.
const DA_RAIZ_DE_ASSINATURA = (n) => String(n.objectEntity || '').startsWith('RootSubscription : {');

// `provocavel`: só service binding — criar e apagar service key é ato
// reversível do executor. `exigeHumano`: a condição da regra traz
// `isSystemUser=false`.
const PORTOES = [
  { ruleKey: 'service-binding-created', provocavel: true, exigeHumano: false,
    casa: (n) => n.eventType === 'service-binding.created' },
  { ruleKey: 'service-binding-deleted', provocavel: true, exigeHumano: false,
    casa: (n) => n.eventType === 'service-binding.deleted' },
  { ruleKey: 'plat-saas-subscription-created', provocavel: false, exigeHumano: true,
    casa: (n) => DA_RAIZ_DE_ASSINATURA(n) && n.objectType === 'CREATE' },
  { ruleKey: 'plat-saas-unsubscribed', provocavel: false, exigeHumano: true,
    casa: (n) => DA_RAIZ_DE_ASSINATURA(n) && n.objectType === 'DELETE' },
  { ruleKey: 'personal-data-read-burst', provocavel: false, exigeHumano: true,
    casa: (n) => n.category === 'audit.data-access' },
  { ruleKey: 'personal-data-modified', provocavel: false, exigeHumano: true,
    casa: (n) => n.category === 'audit.data-modification' },
];

const somar = (mapa, chave) => { mapa[chave] = (mapa[chave] || 0) + 1; };

async function lerRaw(asT, eventId) {
  const r = await asT((tx) => tx.run(
    SELECT.one.from('mav.context.RawStaging').columns('raw', 'capturedAt').where({ event_ID: eventId })
  ));
  if (!r) return null;
  const txt = await texto(r.raw);
  if (!txt) return null;
  let valor;
  try { valor = JSON.parse(txt); } catch { valor = txt; }
  return { capturedAt: iso(r.capturedAt), raw: valor };
}

async function modoGates({ asT, tenant }) {
  // ── G1 — as fontes medidas, com cadência e últimos SCAN ────────────────
  const todas = await asT((tx) => tx.run(
    SELECT.from('mav.context.Sources').columns('ID', 'destinationName', 'connectorType')
  ));
  // A guarda olha a PRESENÇA da chave `connectorType`, não `ID`: `ID` tem a
  // mesma grafia em maiúsculas e nunca acusaria. Sem ela, com o modelo não
  // linkado, `connectorType` vem undefined, o filtro abaixo o lê como NULL e
  // mede fonte de QUALQUER conector.
  if (todas.length && todas.every((s) => !Object.hasOwn(s, 'connectorType'))) {
    diga('FALHA — Sources voltou sem `connectorType` em minúsculas: o modelo não foi linkado antes do connect');
    return 1;
  }
  const fontes = todas.filter((s) => s.connectorType === 'AUDITLOG' || s.connectorType == null);
  diga(`  fontes: ${todas.length} no tenant, ${fontes.length} medida(s) (connectorType AUDITLOG ou NULL)`);
  if (!fontes.length) {
    diga('FALHA — nenhuma fonte AUDITLOG (nem sem tipo) no tenant: não há o que medir');
    return 1;
  }
  for (const f of fontes) {
    const det = await asT((tx) => tx.run(
      SELECT.one.from('mav.context.Sources').columns('enabled', 'scanEveryMinutes', 'scanWatermarkTo')
        .where({ ID: f.ID })
    ));
    diga(`  fonte ${f.ID} destination=${f.destinationName ?? 'NULL'} connectorType=${f.connectorType ?? 'NULL'}`
      + ` enabled=${det?.enabled} scanEveryMinutes=${det?.scanEveryMinutes} scanWatermarkTo=${iso(det?.scanWatermarkTo)}`);
    const jobs = await asT((tx) => tx.run(
      SELECT.from('mav.context.Jobs')
        .columns('status', 'scheduledAt', 'modifiedAt', 'windowFrom', 'windowTo', 'attempts', 'lastError')
        .where({ source_ID: f.ID, kind: 'SCAN' }).orderBy('scheduledAt desc').limit(4)
    ));
    if (!jobs.length) diga('    (nenhum job SCAN desta fonte)');
    for (const j of jobs) {
      diga(`    SCAN ${j.status} scheduledAt=${iso(j.scheduledAt)} modifiedAt=${iso(j.modifiedAt)}`
        + ` window=[${iso(j.windowFrom)} → ${iso(j.windowTo)}] attempts=${j.attempts}`
        + (j.lastError ? ` lastError=${String(j.lastError).slice(0, 160)}` : ''));
    }
  }
  const ids = fontes.map((f) => f.ID);

  // ── G2 — contagem em JS, em lotes por chave (sem OFFSET: SCAN concorrente
  // inserindo no meio não duplica nem pula linha já lida) ───────────────────
  const desde = new Date(Date.now() - JANELA_DIAS * DIA_MS).toISOString();
  diga(`  janela: occurredAt >= ${desde}`);
  const cont = new Map(PORTOES.map((p) => [p.ruleKey, { n: 0, humanos: 0, recente: null, recenteHumano: null }]));
  const categorias = {};
  const tiposServiceBinding = {};
  const raizDeAssinaturaPorObjectType = {};
  let lidos = 0;
  let ilegiveis = 0;
  let ultimo = null;
  for (;;) {
    const where = { source_ID: { in: ids }, occurredAt: { '>=': desde } };
    if (ultimo !== null) where.ID = { '>': ultimo };
    const lote = await asT((tx) => tx.run(
      SELECT.from('mav.context.Events').columns('ID', 'nativeEventId', 'occurredAt', 'normalized')
        .where(where).orderBy('ID').limit(LOTE)
    ));
    if (!lote.length) break;
    if (lidos === 0 && lote.every((e) => e.normalized === undefined)) {
      diga('FALHA — Events voltou sem `normalized` em minúsculas: o modelo não foi linkado antes do connect');
      return 1;
    }
    for (const e of lote) {
      lidos++;
      let n;
      try { n = JSON.parse(await texto(e.normalized)); } catch { n = null; }
      if (!n || typeof n !== 'object') { ilegiveis++; continue; }
      somar(categorias, String(n.category ?? '(sem category)'));
      if (String(n.eventType || '').startsWith('service-binding.')) somar(tiposServiceBinding, n.eventType);
      if (DA_RAIZ_DE_ASSINATURA(n)) somar(raizDeAssinaturaPorObjectType, String(n.objectType ?? '(sem objectType)'));
      const humano = n.isSystemUser === 'false';
      for (const p of PORTOES) {
        if (!p.casa(n)) continue;
        const c = cont.get(p.ruleKey);
        const ev = { ID: e.ID, nativeEventId: e.nativeEventId, occurredAt: iso(e.occurredAt), isSystemUser: n.isSystemUser };
        c.n++;
        if (!c.recente || maisRecente(ev, c.recente)) c.recente = ev;
        if (humano) {
          c.humanos++;
          if (!c.recenteHumano || maisRecente(ev, c.recenteHumano)) c.recenteHumano = ev;
        }
      }
    }
    ultimo = lote[lote.length - 1].ID;
    if (lote.length < LOTE) break;
  }
  diga(`  eventos lidos na janela: ${lidos} (ilegíveis: ${ilegiveis})`);
  diga(`  por category: ${JSON.stringify(categorias)}`);
  diga(`  eventType service-binding.*: ${JSON.stringify(tiposServiceBinding)}`);
  diga(`  objectEntity "RootSubscription : {" por objectType: ${JSON.stringify(raizDeAssinaturaPorObjectType)}`);
  if (lidos === 0) {
    diga(`FALHA — nenhum evento nos últimos ${JANELA_DIAS} dias nas fontes medidas: fonte muda, portão não se decide sobre vácuo`);
    return 1;
  }
  if (ilegiveis === lidos) {
    diga('FALHA — nenhum `normalized` legível: a contagem seria vácuo');
    return 1;
  }

  const estagio = await asT((tx) => tx.run(
    SELECT.one.from('mav.context.RawStaging')
      .columns('count(1) as n', 'min(occurredAt) as maisAntigo', 'max(capturedAt) as capturaMaisRecente')
      .where({ source_ID: { in: ids } })
  ));
  diga(`  RawStaging das fontes medidas: ${estagio?.n ?? '?'} linha(s), occurredAt mais antigo ${iso(estagio?.maisAntigo)},`
    + ` capturedAt mais recente ${iso(estagio?.capturaMaisRecente)}`);

  // ── G3 — o registro cru do evento mais recente de cada portão ──────────
  const linhas = [];
  for (const p of PORTOES) {
    const c = cont.get(p.ruleKey);
    const cru = c.recente ? await lerRaw(asT, c.recente.ID) : null;
    const humanoEhORecente = Boolean(c.recenteHumano) && c.recenteHumano.ID === c.recente?.ID;
    const cruHumano = !p.exigeHumano || !c.recenteHumano ? null
      : humanoEhORecente ? cru : await lerRaw(asT, c.recenteHumano.ID);
    // Regra que exige ator humano (isSystemUser=false) só abre com registro cru
    // de ator humano: o mais recente pode ser técnico e, na fixture, viraria um
    // casa:true que a condição da regra recusa.
    const cruDecisivo = p.exigeHumano ? cruHumano : cru;
    const decisao = cruDecisivo ? 'aberto' : (p.provocavel ? 'provocar' : 'fechado');
    linhas.push({ ruleKey: p.ruleKey, n: c.n, humanos: c.humanos, raw: Boolean(cruDecisivo), decisao });
    if (cru) {
      const rotulo = p.exigeHumano && !humanoEhORecente ? 'RAW-NEGATIVO' : 'RAW';
      diga(`${rotulo} ${p.ruleKey} ${JSON.stringify({
        ruleKey: p.ruleKey, origem: `DEV ${tenant} ${cru.capturedAt}`, eventId: c.recente.ID,
        nativeEventId: c.recente.nativeEventId, occurredAt: c.recente.occurredAt,
        isSystemUser: c.recente.isSystemUser, capturedAt: cru.capturedAt, raw: cru.raw,
      })}`);
    }
    if (p.exigeHumano && c.recenteHumano && !humanoEhORecente) {
      if (cruHumano) {
        diga(`RAW-HUMANO ${p.ruleKey} ${JSON.stringify({
          ruleKey: p.ruleKey, origem: `DEV ${tenant} ${cruHumano.capturedAt}`, eventId: c.recenteHumano.ID,
          nativeEventId: c.recenteHumano.nativeEventId, occurredAt: c.recenteHumano.occurredAt,
          isSystemUser: c.recenteHumano.isSystemUser, capturedAt: cruHumano.capturedAt, raw: cruHumano.raw,
        })}`);
      }
    }
  }

  diga('');
  diga(`  ${'portão'.padEnd(31)} | eventos 30d | humanos | raw disponível | decisão`);
  for (const l of linhas) {
    diga(`  ${l.ruleKey.padEnd(31)} | ${String(l.n).padStart(11)} | ${String(l.humanos).padStart(7)}`
      + ` | ${(l.raw ? 'sim' : 'não').padEnd(14)} | ${l.decisao}`);
  }
  const quantos = (d) => linhas.filter((l) => l.decisao === d).length;
  diga('');
  diga(`OK — ${PORTOES.length} portões medidos sobre ${lidos} evento(s) de ${fontes.length} fonte(s):`
    + ` ${quantos('aberto')} aberto(s), ${quantos('provocar')} a provocar, ${quantos('fechado')} fechado(s).`);
  return 0;
}

// ═══════════════════════════════════════════════════════════════════════════
// Cadeia pós-deploy — o que o --before e o default compartilham
// ═══════════════════════════════════════════════════════════════════════════

const ANTIGOS = ['btp-audit-baseline', 'btp-auditlog-corpus'];
const VERSAO_DESCONTINUADA = '2.0.0';
const IDENTITY = 'btp-auditlog-identity';
const SECURITY = 'btp-auditlog-security';
const COMPLIANCE = 'btp-auditlog-compliance';
const PLATFORM = 'btp-auditlog-platform';
// Lista EXPLÍCITA: `LIKE 'btp-auditlog-%'` também casaria o corpus descontinuado.
const AREAS = [IDENTITY, SECURITY, COMPLIANCE, PLATFORM];

const E = {
  packs: 'mav.context.ContentPacks',
  rules: 'mav.context.Rules',
  matrices: 'mav.context.RuleMatrices',
  bindings: 'mav.context.MatrixRules',
  versions: 'mav.context.MatrixVersions',
  scopes: 'mav.context.MatrixSources',
  sources: 'mav.context.Sources',
  events: 'mav.context.Events',
  findings: 'mav.context.Findings',
  cooldowns: 'mav.context.CooldownStates',
  states: 'mav.context.AggregateStates',
  contributions: 'mav.context.AggregateContributions',
  leases: 'mav.context.ClassifyLeases',
  jobs: 'mav.context.Jobs',
};

/** Boolean volta true/false com o modelo linkado; 1/0 e 'true' só por defesa. */
const ligado = (v) => v === true || v === 1 || v === 'true';
const curto = (id) => (id ? String(id).slice(0, 8) : '—');
const semPrefixo = (packId) => String(packId ?? '?').replace(/^btp-auditlog-/, '');

async function lerContentPacks(asT) {
  const linhas = await asT((tx) => tx.run(
    SELECT.from(E.packs).columns('packId', 'version', 'matrix_ID', 'lastSyncOutcome')
  ));
  // Mesma guarda do --gates: a PRESENÇA da chave em minúsculas.
  if (linhas.length && linhas.every((p) => !Object.hasOwn(p, 'packId'))) return null;
  return linhas;
}

// ═══════════════════════════════════════════════════════════════════════════
// Modo --before — a foto de ANTES do deploy: `packId`, `matrix_ID` e `active`
// de cada pack antigo instalado. SOMENTE LEITURA.
// ═══════════════════════════════════════════════════════════════════════════

async function modoAntes({ asT }) {
  const instalados = await lerContentPacks(asT);
  if (!instalados) {
    diga('FALHA — ContentPacks voltou sem `packId` em minúsculas: o modelo não foi linkado antes do connect');
    return 1;
  }
  const antigos = instalados.filter((p) => ANTIGOS.includes(p.packId))
    .sort((a, b) => a.packId.localeCompare(b.packId));
  diga(`  ContentPacks: ${instalados.length} pack(s) instalado(s); antigo(s): ${antigos.map((p) => p.packId).join(', ') || 'nenhum'}`);

  const itens = [];
  const tarde = [];
  for (const p of antigos) {
    const m = p.matrix_ID ? await asT((tx) => tx.run(
      SELECT.one.from(E.matrices).columns('ID', 'active', 'publishedVersion').where({ ID: p.matrix_ID })
    )) : null;
    const regras = await asT((tx) => tx.run(
      SELECT.from(E.rules).columns('enabled').where({ pack_packId: p.packId })
    ));
    const active = m ? ligado(m.active) : null;
    diga(`  ${p.packId} version=${p.version} matrix_ID=${p.matrix_ID ?? 'NULL'} active=${active ?? '—'}`
      + ` publishedVersion=${m?.publishedVersion ?? '—'} regras habilitadas=${regras.filter((r) => ligado(r.enabled)).length}/${regras.length}`
      + ` lastSyncOutcome=${JSON.stringify(p.lastSyncOutcome ?? null)}`);
    if (p.matrix_ID && !m) diga(`    (matrix_ID ${p.matrix_ID} sem linha em RuleMatrices — registrado como active '-')`);
    // Foto tirada DEPOIS da retirada não é a de antes: E2d compararia o
    // `active` com ele mesmo — asserção tautológica, verde por construção.
    if (String(p.version) === VERSAO_DESCONTINUADA || String(p.lastSyncOutcome ?? '').startsWith('descontinuado')) {
      tarde.push(p.packId);
    }
    itens.push(`${p.packId}:${p.matrix_ID ?? '-'}:${active === null ? '-' : active}`);
  }
  if (tarde.length) {
    diga(`FALHA — --before rodou depois da retirada: ${tarde.join(', ')} já em ${VERSAO_DESCONTINUADA} ou "descontinuado"`
      + ' — o active de agora não é o de antes, e E2d o compararia com ele mesmo');
    return 1;
  }
  diga(`PROBE_ACTIVE_ANTES=${itens.length ? itens.join(',') : 'nenhum'}`);
  diga(`OK — ${antigos.length} pack(s) antigo(s) lido(s) antes do deploy; passe a linha PROBE_ACTIVE_ANTES ao modo default.`);
  return 0;
}

// ═══════════════════════════════════════════════════════════════════════════
// Modo default — elos E2a..E6 da cadeia de observação (PLAN §5.2)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `PROBE_ACTIVE_ANTES` → Map packId → {matrixId, active}. Aceita o valor e a
 * linha inteira do --before (com o prefixo `PROBE_ACTIVE_ANTES=`).
 */
function lerActiveAntes(valor) {
  const bruto = String(valor ?? '').trim().replace(/^PROBE_ACTIVE_ANTES=/, '');
  if (!bruto) {
    return { erro: 'falta a variável PROBE_ACTIVE_ANTES — rode --before ANTES do deploy e passe o valor da linha que ele imprime' };
  }
  if (bruto === 'nenhum') return { bruto, mapa: new Map() };
  const mapa = new Map();
  for (const item of bruto.split(',')) {
    const [packId, matriz, active, ...resto] = item.split(':');
    if (resto.length || !packId || !matriz || !['true', 'false', '-'].includes(active)) {
      return { erro: `PROBE_ACTIVE_ANTES ilegível em ${JSON.stringify(item)} — formato <packId>:<matrix_ID|->:<true|false|->, itens separados por vírgula` };
    }
    if (mapa.has(packId)) return { erro: `PROBE_ACTIVE_ANTES repete ${packId}` };
    mapa.set(packId, { matrixId: matriz === '-' ? null : matriz, active: active === '-' ? null : active === 'true' });
  }
  return { bruto, mapa };
}

/** O contrato é uma linha por asserção: quebra de linha no detalhe vira espaço. */
const umaLinha = (s) => String(s).replace(/\s*\n\s*/g, ' ');
/** Motivo de exceção numa linha só e com teto: erro de banco traz o SQL inteiro, com quebras. */
const motivoDe = (e) => `${e?.code ? `${e.code}: ` : ''}${umaLinha(e?.message ?? e).trim().slice(0, 300)}`;

function novoPlacar() {
  const falhas = [];
  const emitidas = new Set();
  return {
    falhas,
    emitidas,
    resultado(id, passou, detalhe) {
      emitidas.add(id);
      if (passou) diga(`${id} ok — ${umaLinha(detalhe)}`);
      else { falhas.push(id); diga(`${id} FALHA — ${umaLinha(detalhe)}`); }
    },
  };
}

// ── E2 — retirada automática dos packs antigos ────────────────────────────
async function medirRetirada({ asT, porId, placar }) {
  const { resultado } = placar;
  const antigos = ANTIGOS.map((id) => porId.get(id)).filter(Boolean);
  if (!antigos.length) {
    const txt = `nenhum de ${ANTIGOS.join(', ')} em ContentPacks — a retirada não tem o que medir`;
    for (const id of ['E2a', 'E2b', 'E2c', 'E2d']) resultado(id, false, txt);
    return;
  }

  // E2a — o sync entrou no diff do descontinuado
  const visto = (p) => `${p.packId} version=${p.version} lastSyncOutcome=${JSON.stringify(p.lastSyncOutcome ?? null)}`;
  const fora = antigos.filter((p) => String(p.version) !== VERSAO_DESCONTINUADA
    || !String(p.lastSyncOutcome ?? '').startsWith('descontinuado'));
  resultado('E2a', fora.length === 0, fora.length
    ? `${fora.map(visto).join(' · ')} (esperado version=${VERSAO_DESCONTINUADA} e lastSyncOutcome começando por "descontinuado")`
    : antigos.map(visto).join(' · '));

  // E2b — nenhuma regra dos packs antigos habilitada (contado em JS, sobre o total)
  const regras = await asT((tx) => tx.run(
    SELECT.from(E.rules).columns('ruleKey', 'pack_packId', 'enabled')
      .where({ pack_packId: { in: antigos.map((p) => p.packId) } })
  ));
  const habilitadas = regras.filter((r) => ligado(r.enabled));
  const porPack = antigos.map((p) => {
    const doPack = regras.filter((r) => r.pack_packId === p.packId);
    return `${p.packId}=${doPack.filter((r) => ligado(r.enabled)).length}/${doPack.length}`;
  }).join(' ');
  if (!regras.length) {
    resultado('E2b', false, 'nenhuma regra dos packs antigos em Rules — "0 habilitadas" seria medido sobre vácuo');
  } else {
    resultado('E2b', habilitadas.length === 0, habilitadas.length
      ? `${habilitadas.length} de ${regras.length} regra(s) ainda habilitada(s) (${porPack}): `
        + habilitadas.slice(0, 6).map((r) => `${r.pack_packId}/${r.ruleKey}`).join(', ')
      : `0 de ${regras.length} regra(s) dos packs antigos habilitada(s) (${porPack})`);
  }

  // E2c/E2d — a matriz gerenciada de cada pack antigo
  const matrizes = [];
  for (const p of antigos) {
    if (!p.matrix_ID) { matrizes.push({ p, m: null, ultima: null }); continue; }
    const m = await asT((tx) => tx.run(
      SELECT.one.from(E.matrices).columns('ID', 'active', 'publishedVersion').where({ ID: p.matrix_ID })
    ));
    // `snapshotRules` é LargeString: só na lista de colunas, nunca no where; o
    // texto é materializado DENTRO da transação e comparado em JS.
    const ultima = await asT(async (tx) => {
      const r = await tx.run(
        SELECT.one.from(E.versions).columns('version', 'snapshotRules')
          .where({ matrix_ID: p.matrix_ID }).orderBy('version desc')
      );
      return r ? { version: r.version, snapshot: (await texto(r.snapshotRules)).trim() } : null;
    });
    matrizes.push({ p, m: m ?? null, ultima });
  }
  const comMatriz = matrizes.filter((x) => x.p.matrix_ID);

  // E2c — a última versão publicada da matriz antiga está vazia
  if (!comMatriz.length) {
    resultado('E2c', false, 'nenhum pack antigo com matriz gerenciada — o esvaziamento não tem o que medir');
  } else {
    let okC = true;
    const partes = [];
    for (const x of matrizes) {
      if (!x.p.matrix_ID) { partes.push(`${x.p.packId}: sem matriz gerenciada`); continue; }
      if (!x.m) { okC = false; partes.push(`${x.p.packId}: matrix_ID ${x.p.matrix_ID} sem linha em RuleMatrices`); continue; }
      if (!x.ultima) { okC = false; partes.push(`${x.p.packId}: matriz ${curto(x.m.ID)} sem MatrixVersions`); continue; }
      const s = x.ultima.snapshot;
      const snap = s.length > 60 ? `${s.slice(0, 60)}… (${s.length} caracteres)` : s;
      if (s !== '[]' || Number(x.m.publishedVersion) !== Number(x.ultima.version)) okC = false;
      partes.push(`${x.p.packId}: matriz ${curto(x.m.ID)} última v${x.ultima.version} snapshotRules=${JSON.stringify(snap)}`
        + ` publishedVersion=${x.m.publishedVersion ?? 'NULL'}`);
    }
    resultado('E2c', okC, partes.join(' · ')
      + (okC ? '' : ' (esperado snapshotRules "[]" na última versão, e ela a publicada)'));
  }

  // E2d — o `active` de cada matriz antiga é o da foto de antes
  const antes = lerActiveAntes(process.env.PROBE_ACTIVE_ANTES);
  if (antes.erro) { resultado('E2d', false, antes.erro); return; }
  if (!comMatriz.length) {
    resultado('E2d', false, 'nenhum pack antigo com matriz gerenciada — o active não tem o que comparar');
    return;
  }
  let okD = true;
  const partesD = [];
  for (const x of matrizes) {
    const esperado = antes.mapa.get(x.p.packId);
    const agora = x.m ? ligado(x.m.active) : null;
    if (!esperado) {
      okD = false;
      partesD.push(`${x.p.packId}: instalado agora e ausente de PROBE_ACTIVE_ANTES (${antes.bruto})`);
      continue;
    }
    if ((esperado.matrixId ?? null) !== (x.p.matrix_ID ?? null)) {
      okD = false;
      partesD.push(`${x.p.packId}: matrix_ID antes=${esperado.matrixId ?? '-'} agora=${x.p.matrix_ID ?? '-'}`);
      continue;
    }
    if (esperado.active !== agora) okD = false;
    partesD.push(`${x.p.packId}: active antes=${esperado.active ?? '-'} agora=${agora ?? '-'}`);
  }
  for (const id of antes.mapa.keys()) {
    if (!ANTIGOS.includes(id)) { okD = false; partesD.push(`${id}: em PROBE_ACTIVE_ANTES e não é pack antigo`); }
    else if (!porId.has(id)) { okD = false; partesD.push(`${id}: em PROBE_ACTIVE_ANTES e fora de ContentPacks agora`); }
  }
  resultado('E2d', okD, partesD.join(' · '));
}

// ── E4 — as 4 áreas instaladas pela API ────────────────────────────────────
async function medirAreas({ asT, porId, placar }) {
  const { resultado } = placar;
  // O catálogo DEPLOYADO (srv/packs no droplet) — é contra ele que o tenant converge.
  const packs = require(path.join(APP, 'srv/lib/content-packs.js'));
  const areas = [];
  for (const id of AREAS) {
    const p = porId.get(id) ?? null;
    const m = p?.matrix_ID ? await asT((tx) => tx.run(
      SELECT.one.from(E.matrices).columns('ID', 'origin', 'active', 'publishedVersion', 'connectorType')
        .where({ ID: p.matrix_ID })
    )) : null;
    areas.push({ id, nome: semPrefixo(id), cat: packs.byId(id) ?? null, p, m: m ?? null });
  }

  // E4a — instaladas, cada uma com matriz MAV inativa, v1, sem afinidade própria
  const problemas = [];
  for (const a of areas) {
    if (!a.cat) problemas.push(`${a.id}: fora do catálogo deployado (srv/packs)`);
    if (!a.p) { problemas.push(`${a.id}: não instalado (sem linha em ContentPacks)`); continue; }
    if (!a.p.matrix_ID) { problemas.push(`${a.id}: instalado sem matriz gerenciada`); continue; }
    if (!a.m) { problemas.push(`${a.id}: matrix_ID ${a.p.matrix_ID} sem linha em RuleMatrices`); continue; }
    const desvios = [];
    if (a.m.origin !== 'MAV') desvios.push(`origin=${a.m.origin}`);
    if (ligado(a.m.active)) desvios.push('active=true');
    if (Number(a.m.publishedVersion) !== 1) desvios.push(`publishedVersion=${a.m.publishedVersion ?? 'NULL'}`);
    if (a.m.connectorType !== null && a.m.connectorType !== undefined) desvios.push(`connectorType=${JSON.stringify(a.m.connectorType)}`);
    if (desvios.length) problemas.push(`${a.id}: ${desvios.join(', ')}`);
  }
  resultado('E4a', problemas.length === 0, problemas.length
    ? problemas.join(' · ')
    : `4 matrizes origin=MAV active=false publishedVersion=1 connectorType=NULL: ${areas.map((a) => `${a.nome}=${curto(a.m.ID)}`).join(' ')}`);

  // E4b — composição de cada matriz = regras do pack no catálogo
  let okB = true;
  const partesB = [];
  for (const a of areas) {
    if (!a.m) { okB = false; partesB.push(`${a.nome}=sem matriz`); continue; }
    const vinculos = await asT((tx) => tx.run(
      SELECT.from(E.bindings).columns('rule_ID').where({ matrix_ID: a.m.ID })
    ));
    if (!a.cat || vinculos.length !== a.cat.rules.length) okB = false;
    partesB.push(`${a.nome}=${vinculos.length}/${a.cat ? a.cat.rules.length : 'sem catálogo'}`);
  }
  resultado('E4b', okB, `MatrixRules por matriz / regras do pack no catálogo: ${partesB.join(' ')}`);

  // E4c — Rules das 4 = soma do catálogo, cada uma com o conector DO ARQUIVO.
  //
  // A área é do domínio, nunca do conector: desde o recorte do Cloud Foundry os
  // packs de área misturam origens. Exigir `AUDITLOG` em toda linha reprovava um
  // tenant saudável; o que tem de valer é que a linha carregue o conector que o
  // catálogo declara PARA ELA — uma regra que chega com o tipo da vizinha deixa
  // de ser avaliada pela fonte que a alimentava.
  const esperadas = areas.reduce((s, a) => s + (a.cat?.rules?.length ?? 0), 0);
  const tipoNoCatalogo = new Map();
  for (const a of areas) for (const r of a.cat?.rules ?? []) tipoNoCatalogo.set(`${a.id}/${r.ruleKey}`, r.connectorType ?? null);
  const regras = await asT((tx) => tx.run(
    SELECT.from(E.rules).columns('ruleKey', 'pack_packId', 'connectorType', 'baselineProtected')
      .where({ pack_packId: { in: AREAS } })
  ));
  const semTipo = regras.filter((r) => r.connectorType !== tipoNoCatalogo.get(`${r.pack_packId}/${r.ruleKey}`));
  const porTipo = {};
  for (const r of regras) porTipo[r.connectorType ?? 'NULL'] = (porTipo[r.connectorType ?? 'NULL'] ?? 0) + 1;
  const contagem = areas.map((a) => `${a.nome}=${regras.filter((r) => r.pack_packId === a.id).length}`).join(' ');
  resultado('E4c', esperadas > 0 && regras.length === esperadas && semTipo.length === 0,
    `${regras.length} regra(s) das 4 áreas (${contagem}; catálogo ${esperadas}), por conector: `
    + `${Object.entries(porTipo).map(([k, v]) => `${k}=${v}`).join(' ')}, ${semTipo.length} com conector diferente do catálogo`
    + (semTipo.length ? `: ${semTipo.slice(0, 6).map((r) => `${r.pack_packId}/${r.ruleKey}=${r.connectorType ?? 'NULL'}`).join(', ')}` : ''));

  // E4d — a compliance é protegida
  const daCompliance = regras.filter((r) => r.pack_packId === COMPLIANCE);
  const desprotegidas = daCompliance.filter((r) => !ligado(r.baselineProtected));
  resultado('E4d', daCompliance.length > 0 && desprotegidas.length === 0, daCompliance.length
    ? `${daCompliance.length - desprotegidas.length} de ${daCompliance.length} regra(s) da compliance com baselineProtected=true`
      + (desprotegidas.length ? `; desprotegida(s): ${desprotegidas.map((r) => r.ruleKey).join(', ')}` : '')
    : 'nenhuma regra da compliance em Rules — a proteção seria medida sobre vácuo');
  return areas;
}

// ── E5/E6 — detecção no motor real, com escrita sintética ──────────────────

const P = 'PROBE-AREA';
// UUID não carrega texto: IDs fixos e reconhecíveis; o prefixo vai em
// `destinationName`, `nativeEventId` e `payloadHash`.
const FONTE_E5 = '00000000-0000-4000-8000-00000000a5e5';
const FONTE_E6 = '00000000-0000-4000-8000-00000000a5e6';
const FONTES = [FONTE_E5, FONTE_E6];
const USUARIO_E5 = `${P}-usuario`;
const CLIENTE_E6 = `sb-${P}-cliente`;
const RAJADA = 100;
const GRANT_SELF = 'access-principal-grant-self';
const GRANT = 'access-principal-grant';
const BURST = 'auth-client-auth-failed-burst';
const SEVERE = 'auth-client-auth-failed-burst-severe';

async function medirDeteccao({ asT, tenant, areas, placar }) {
  const { resultado, emitidas, falhas } = placar;
  const matriz = Object.fromEntries(areas.map((a) => [a.id, a.m.ID]));
  const nomeDaMatriz = new Map(areas.map((a) => [a.m.ID, a.nome]));
  const { affectedRows } = require(path.join(APP, 'srv/lib/job-queue.js'));
  const classifier = require(path.join(APP, 'srv/lib/classifier.js'));
  // info/debug calados (volume); aviso e erro do motor aparecem — são diagnóstico.
  const logger = {
    info() {}, debug() {},
    warn: (...m) => diga(`  (classifier) ${m.join(' ')}`),
    error: (...m) => diga(`  (classifier) ${m.join(' ')}`),
  };

  let main;
  try {
    // ARMADILHA 4 do probe irmão: `MainService` é serviço PROVIDO por este app,
    // não required — `setMatrixActive` só existe servido, com a trilha dele.
    main = await cds.serve('MainService').from(cds.model);
  } catch (e) {
    const txt = `sem escrever: o MainService não subiu neste processo — ${motivoDe(e)}`;
    resultado('E5', false, txt);
    resultado('E6', false, txt);
    return;
  }
  const asSrv = (fn) => main.tx({ tenant, user: new cds.User.Privileged() }, fn);

  const activeOriginal = new Map();   // matriz → active lido antes da 1ª ativação
  const pendentes = new Set();        // matrizes ativadas e ainda não restauradas
  const ativadaEm = new Map();        // matriz que o PROBE ligou → Date.now() da ativação
  const ativaPor = new Map();         // matriz → ms entre a ativação e a restauração
  const chavesDoLivro = new Map();    // chave de AggregateStates lida no livro → { chave, compartilhada }
  const eventosCriados = [];

  async function lerActive(matrixId) {
    const m = await asT((tx) => tx.run(SELECT.one.from(E.matrices).columns('active').where({ ID: matrixId })));
    return m ? ligado(m.active) : null;
  }

  async function ativar(matrixId) {
    const antes = await lerActive(matrixId);
    if (antes === null) throw new Error(`matriz ${matrixId} não existe`);
    if (!activeOriginal.has(matrixId)) activeOriginal.set(matrixId, antes);
    if (antes) return;                // já ativa: nada a escrever nem a restaurar
    pendentes.add(matrixId);          // ANTES do send: commit seguido de exceção ainda é restaurado
    if (!ativadaEm.has(matrixId)) ativadaEm.set(matrixId, Date.now());
    await asSrv((tx) => tx.send('setMatrixActive', { matrix: matrixId, active: true }));
  }

  async function restaurar() {
    for (const matrixId of [...pendentes]) {
      const antes = activeOriginal.get(matrixId);
      const agora = await lerActive(matrixId);
      if (agora !== null && agora !== antes) {
        await asSrv((tx) => tx.send('setMatrixActive', { matrix: matrixId, active: antes }));
      }
      pendentes.delete(matrixId);
      if (ativadaEm.has(matrixId)) ativaPor.set(matrixId, Date.now() - ativadaEm.get(matrixId));
    }
  }

  // Pelo `db`, `enabled=false`: o CREATE pelo serviço enfileiraria SCAN de uma
  // destination que não existe, e scan-recovery/watchdog só olham enabled=true.
  async function criarFonte(id, nome) {
    await asT((tx) => tx.run(INSERT.into(E.sources).entries({
      ID: id, destinationName: nome, connectorType: 'AUDITLOG', enabled: false, scanEveryMinutes: 60,
    })));
  }

  // Matriz sem linha em MatrixSources vale para todas as fontes; escopada, só
  // enxerga a fonte sintética com o vínculo. Pelo `db`: pelo serviço, o vínculo
  // viraria a matriz para rascunho.
  async function escopar(matrixId, sourceId) {
    const escopos = await asT((tx) => tx.run(
      SELECT.from(E.scopes).columns('source_ID').where({ matrix_ID: matrixId })
    ));
    if (!escopos.length) return 'sem escopo por fonte';
    await asT((tx) => tx.run(INSERT.into(E.scopes).entries({
      matrix_ID: matrixId, source_ID: sourceId, active: true, processingOrder: 0,
    })));
    return `escopada em ${escopos.length} fonte(s), vínculo sintético criado`;
  }

  async function classificar(sourceId, rotulo) {
    const out = await asT((tx) => classifier.classifyPending(tx, {
      cds, sourceId, tenant, connectorType: 'AUDITLOG', logger,
    }));
    diga(`  ${rotulo} classifyPending: scanned=${out?.scanned} matrices=${out?.matrices} rules=${out?.rules}`
      + ` matched=${out?.matched} suppressed=${out?.suppressed} skippedByType=${out?.skippedByType}`
      + (out?.aggregateFires ? ` aggregateFires=${out.aggregateFires}` : '')
      + (out?.deferred ? ' ADIADA' : '') + (out?.skippedByLease ? ' PULADA-POR-LEASE' : ''));
    return out;
  }

  async function achadosDe(eventIds) {
    if (!eventIds.length) return [];
    return asT(async (tx) => {
      const achados = await tx.run(
        SELECT.from(E.findings).columns('ID', 'rule_ID', 'matrix_ID', 'status').where({ event_ID: { in: eventIds } })
      );
      if (!achados.length) return [];
      const regras = await tx.run(
        SELECT.from(E.rules).columns('ID', 'ruleKey', 'pack_packId')
          .where({ ID: { in: [...new Set(achados.map((a) => a.rule_ID))] } })
      );
      const porId = new Map(regras.map((r) => [r.ID, r]));
      return achados.map((a) => ({
        ...a, ruleKey: porId.get(a.rule_ID)?.ruleKey ?? null, packId: porId.get(a.rule_ID)?.pack_packId ?? null,
      }));
    });
  }

  const rotuloDo = (a) => `${semPrefixo(a.packId)}/${a.ruleKey ?? a.rule_ID}@${nomeDaMatriz.get(a.matrix_ID) ?? curto(a.matrix_ID)}(${a.status})`;

  // Apaga TUDO que é sintético, filhos antes dos pais. As chaves de estado de
  // agregação saem do LIVRO destes eventos, nunca de palpite — e ficam em
  // `chavesDoLivro`, para a conferência reler o estado depois de apagar.
  async function limpar() {
    return asT(async (tx) => {
      const n = {
        fontes: 0, eventos: 0, achados: 0, noDigest: 0, cooldowns: 0, contribuicoes: 0,
        estados: 0, estadosCompartilhados: 0, leases: 0, escopos: 0,
      };
      const ids = (await tx.run(SELECT.from(E.events).columns('ID').where({ source_ID: { in: FONTES } }))).map((e) => e.ID);
      if (ids.length) {
        const chaves = await tx.run(
          SELECT.distinct.from(E.contributions).columns('matrix_ID', 'rule_ID', 'windowStart', 'groupHash')
            .where({ event_ID: { in: ids } })
        );
        n.contribuicoes = affectedRows(await tx.run(DELETE.from(E.contributions).where({ event_ID: { in: ids } })));
        for (const k of chaves) {
          const chave = { matrix_ID: k.matrix_ID, rule_ID: k.rule_ID, windowStart: k.windowStart, groupHash: k.groupHash };
          // Chave que ainda tem contribuição de evento REAL (outra matriz ativa,
          // groupBy grosso) fica: apagá-la zeraria a janela de outro público.
          const compartilhada = Boolean(await tx.run(SELECT.one.from(E.contributions).columns('event_ID').where(chave)));
          chavesDoLivro.set([chave.matrix_ID, chave.rule_ID, iso(chave.windowStart), chave.groupHash].join('|'), { chave, compartilhada });
          if (compartilhada) {
            n.estadosCompartilhados++;
            continue;
          }
          n.estados += affectedRows(await tx.run(DELETE.from(E.states).where(chave)));
        }
        const achados = await tx.run(SELECT.from(E.findings).columns('ID', 'notification_ID').where({ event_ID: { in: ids } }));
        n.noDigest = achados.filter((a) => a.notification_ID).length;
        n.achados = affectedRows(await tx.run(DELETE.from(E.findings).where({ event_ID: { in: ids } })));
      }
      n.cooldowns = affectedRows(await tx.run(DELETE.from(E.cooldowns).where({ source_ID: { in: FONTES } })));
      // Em HANA o classificador grava o lease da fonte sintética.
      n.leases = affectedRows(await tx.run(DELETE.from(E.leases).where({ source_ID: { in: FONTES } })));
      n.escopos = affectedRows(await tx.run(DELETE.from(E.scopes).where({ source_ID: { in: FONTES } })));
      n.eventos = affectedRows(await tx.run(DELETE.from(E.events).where({ source_ID: { in: FONTES } })));
      n.fontes = affectedRows(await tx.run(DELETE.from(E.sources).where({ ID: { in: FONTES } })));
      return n;
    });
  }

  // Leitura DEPOIS da limpeza: nada sintético sobrou e o active é o de antes.
  async function conferirLimpeza() {
    const problemas = [];
    const sobra = async (nome, entity, coluna, where) => {
      const linhas = await asT((tx) => tx.run(SELECT.from(entity).columns(coluna).where(where)));
      if (linhas.length) problemas.push(`${linhas.length} linha(s) em ${nome}`);
    };
    await sobra('Sources', E.sources, 'ID', { ID: { in: FONTES } });
    await sobra('Events', E.events, 'ID', { source_ID: { in: FONTES } });
    await sobra('CooldownStates', E.cooldowns, 'rule_ID', { source_ID: { in: FONTES } });
    await sobra('ClassifyLeases', E.leases, 'holder', { source_ID: { in: FONTES } });
    await sobra('MatrixSources', E.scopes, 'matrix_ID', { source_ID: { in: FONTES } });
    await sobra('Jobs', E.jobs, 'ID', { source_ID: { in: FONTES } });
    if (eventosCriados.length) {
      await sobra('Findings', E.findings, 'ID', { event_ID: { in: eventosCriados } });
      await sobra('AggregateContributions', E.contributions, 'rule_ID', { event_ID: { in: eventosCriados } });
    }
    // Estado de agregação, pelas chaves que `limpar` leu no livro. A compartilhada
    // com evento real já derruba a linha pela contagem própria; qualquer outra
    // que ainda exista é estado sintético que o DELETE não levou — e, com
    // `fired=true`, cala o E6 da execução seguinte na mesma janela.
    const estados = [];
    for (const { chave, compartilhada } of chavesDoLivro.values()) {
      if (compartilhada) continue;
      const linha = await asT((tx) => tx.run(SELECT.one.from(E.states).columns('count', 'fired').where(chave)));
      if (linha) {
        estados.push(`matriz ${nomeDaMatriz.get(chave.matrix_ID) ?? chave.matrix_ID} rule_ID=${chave.rule_ID}`
          + ` windowStart=${iso(chave.windowStart)} groupHash=${chave.groupHash} count=${linha.count} fired=${ligado(linha.fired)}`);
      }
    }
    if (estados.length) problemas.push(`${estados.length} linha(s) em AggregateStates de chave do livro sintético: ${estados.join('; ')}`);
    for (const [matrixId, antes] of activeOriginal) {
      const agora = await lerActive(matrixId);
      if (agora !== antes) problemas.push(`matriz ${nomeDaMatriz.get(matrixId) ?? matrixId} active=${agora ?? 'sumiu'} (antes ${antes})`);
    }
    return problemas;
  }

  // Efeito colateral MEDIDO (cabeçalho): quanto tempo cada matriz que o probe
  // ligou ficou ativa, e quantos achados de evento NÃO sintético nasceram nelas
  // — detecção real, que a limpeza não apaga. A margem existe porque o
  // `detectedAt` é o `now` da ENTRADA do `classifyPending` do worker, tomado
  // antes de carregar as matrizes e no relógio de outro contêiner.
  const MARGEM_DETECTED_AT_MS = 60_000;
  async function intervaloAtivo() {
    const tempos = [...ativadaEm.keys()].map((id) => `${nomeDaMatriz.get(id) ?? curto(id)} `
      + (ativaPor.has(id) ? `${(ativaPor.get(id) / 1000).toFixed(1)}s` : 'sem restauração medida')).join(', ');
    let reais;
    try {
      const desde = new Date(Math.min(...ativadaEm.values()) - MARGEM_DETECTED_AT_MS).toISOString();
      const sinteticos = new Set(eventosCriados);
      const achados = (await asT((tx) => tx.run(
        SELECT.from(E.findings).columns('matrix_ID', 'event_ID')
          .where({ matrix_ID: { in: [...ativadaEm.keys()] }, detectedAt: { '>=': desde } })
      ))).filter((f) => !sinteticos.has(f.event_ID));
      const porMatriz = {};
      for (const f of achados) somar(porMatriz, nomeDaMatriz.get(f.matrix_ID) ?? curto(f.matrix_ID));
      reais = `${achados.length} achado(s) de evento REAL nelas desde a 1ª ativação`
        + (achados.length ? ` (${Object.entries(porMatriz).map(([k, v]) => `${k}=${v}`).join(' ')}) — não são sintéticos e ficam` : '');
    } catch (e) {
      reais = `achados de evento real NÃO medidos — ${motivoDe(e)}`;
    }
    return `${tempos}; ${reais}`;
  }

  const medir = async (id, fn) => {
    try {
      await fn();
    } catch (e) {
      if (!emitidas.has(id)) resultado(id, false, `exceção — ${motivoDe(e)}`);
    } finally {
      try { await restaurar(); }
      catch (e) { diga(`  (active não restaurado depois do ${id}: ${motivoDe(e)} — nova tentativa na limpeza)`); }
    }
  };

  try {
    const residuo = await limpar();
    const apagouResiduo = Object.entries(residuo).filter(([, v]) => v > 0);
    if (apagouResiduo.length) {
      diga(`  (resíduo de execução anterior apagado: ${apagouResiduo.map(([k, v]) => `${k}=${v}`).join(' ')}`
        + ' — a execução anterior caiu antes do finally? se a E4a acusar active=true, desative a área pela API antes de re-rodar)');
    }

    // ── E5 — gêmea = 2 públicos ────────────────────────────────────────────
    await medir('E5', async () => {
      const ident = matriz[IDENTITY];
      const compl = matriz[COMPLIANCE];
      // Ativar ANTES de semear (P9): semeado antes, o evento seria avaliado sem
      // as duas matrizes e o probe mediria vácuo.
      await ativar(ident);
      await ativar(compl);
      await criarFonte(FONTE_E5, `${P}-fonte-e5`);
      diga(`  E5 escopo: identity ${await escopar(ident, FONTE_E5)}; compliance ${await escopar(compl, FONTE_E5)}`);
      const idEvento = cds.utils.uuid();
      eventosCriados.push(idEvento);
      await asT((tx) => tx.run(INSERT.into(E.events).entries({
        ID: idEvento, source_ID: FONTE_E5, nativeEventId: `${P}-e5-autoatribuicao`, payloadHash: `${P}-e5-h`,
        occurredAt: new Date().toISOString(),
        normalized: JSON.stringify({
          category: 'audit.configuration', objectTypeNorm: 'xsrolecollection2user', crudType: 'CREATE',
          isSystemUser: 'false', onBehalfOf: USUARIO_E5, targetUserId: USUARIO_E5,
        }),
      })));
      await classificar(FONTE_E5, 'E5');

      const achados = await achadosDe([idEvento]);
      const nasDuas = achados.filter((a) => a.matrix_ID === ident || a.matrix_ID === compl);
      const deOutras = achados.filter((a) => a.matrix_ID !== ident && a.matrix_ID !== compl);
      if (deOutras.length) diga(`  E5 achados de OUTRAS matrizes ativas (fora da asserção; apagados na limpeza): ${deOutras.map(rotuloDo).join(', ')}`);
      const selfIdent = nasDuas.filter((a) => a.ruleKey === GRANT_SELF && a.matrix_ID === ident);
      const selfCompl = nasDuas.filter((a) => a.ruleKey === GRANT_SELF && a.matrix_ID === compl);
      const grant = nasDuas.filter((a) => a.ruleKey === GRANT);
      const cooldowns = (await asT((tx) => tx.run(
        SELECT.from(E.cooldowns).columns('rule_ID', 'matrix_ID').where({ source_ID: FONTE_E5 })
      ))).filter((c) => c.matrix_ID === ident || c.matrix_ID === compl);
      const passou = selfIdent.length === 1 && selfCompl.length === 1
        && selfIdent[0].packId === IDENTITY && selfCompl[0].packId === COMPLIANCE
        && selfIdent[0].rule_ID !== selfCompl[0].rule_ID
        && grant.length === 1 && grant[0].matrix_ID === ident && grant[0].packId === IDENTITY
        && nasDuas.length === 3 && nasDuas.every((a) => a.status === 'NEW')
        && cooldowns.length === 3;
      resultado('E5', passou,
        `achados em identity+compliance: ${nasDuas.length ? nasDuas.map(rotuloDo).sort().join(', ') : 'nenhum'}; CooldownStates=${cooldowns.length}`
        + (passou
          ? ` — ${GRANT_SELF} nas 2 matrizes com regras distintas, co-disparo ${GRANT} em identity`
          : ` (esperado: ${GRANT_SELF} em identity e em compliance com regras distintas, ${GRANT} em identity, todos NEW; 3 CooldownStates)`));
    });

    // ── E6 — limiar novo ───────────────────────────────────────────────────
    await medir('E6', async () => {
      const sec = matriz[SECURITY];
      await ativar(sec);
      await criarFonte(FONTE_E6, `${P}-fonte-e6`);
      diga(`  E6 escopo: security ${await escopar(sec, FONTE_E6)}`);
      // Todos no MESMO instante: a janela é tumbling (ADR-0035) e um instante só
      // cai numa janela só — a rajada não se reparte entre duas.
      const instante = new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString();
      const linhas = [];
      for (let i = 0; i < RAJADA; i++) {
        const ID = cds.utils.uuid();
        eventosCriados.push(ID);
        linhas.push({
          ID, source_ID: FONTE_E6, nativeEventId: `${P}-e6-${i}`, payloadHash: `${P}-e6-h-${i}`, occurredAt: instante,
          normalized: JSON.stringify({
            category: 'audit.security-events', eventName: 'PrincipalAuthenticationFailure',
            principalRef: CLIENTE_E6, eventType: 'authentication.failed',
          }),
        });
      }
      await asT((tx) => tx.run(INSERT.into(E.events).entries(linhas)));
      await classificar(FONTE_E6, 'E6');

      const ids = linhas.map((l) => l.ID);
      const achados = await achadosDe(ids);
      const naSec = achados.filter((a) => a.matrix_ID === sec);
      const deOutras = achados.filter((a) => a.matrix_ID !== sec);
      if (deOutras.length) diga(`  E6 achados de OUTRAS matrizes ativas (fora da asserção; apagados na limpeza): ${deOutras.map(rotuloDo).join(', ')}`);
      const regras = await asT((tx) => tx.run(
        SELECT.from(E.rules).columns('ID', 'ruleKey').where({ pack_packId: SECURITY, ruleKey: { in: [BURST, SEVERE] } })
      ));
      const idDe = new Map(regras.map((r) => [r.ruleKey, r.ID]));
      const contribuicoes = (await asT((tx) => tx.run(
        SELECT.from(E.contributions).columns('matrix_ID', 'rule_ID').where({ event_ID: { in: ids } })
      ))).filter((c) => c.matrix_ID === sec);
      const livro = (k) => (idDe.has(k) ? contribuicoes.filter((c) => c.rule_ID === idDe.get(k)).length : 0);
      const deRegra = (k) => naSec.filter((a) => a.ruleKey === k && a.packId === SECURITY);
      const passou = naSec.length === 2 && deRegra(BURST).length === 1 && deRegra(SEVERE).length === 1
        && naSec.every((a) => a.status === 'NEW')
        && livro(BURST) === RAJADA && livro(SEVERE) === RAJADA && contribuicoes.length === 2 * RAJADA;
      resultado('E6', passou,
        `achados em security: ${naSec.length ? naSec.map(rotuloDo).sort().join(', ') : 'nenhum'};`
        + ` AggregateContributions em security: ${BURST}=${livro(BURST)} ${SEVERE}=${livro(SEVERE)} total=${contribuicoes.length}`
        + ` (${RAJADA} eventos de ${CLIENTE_E6} em ${instante})`
        + (passou ? '' : ` (esperado: 1 achado NEW de cada rajada; ${RAJADA} contribuições por regra, ${2 * RAJADA} no total)`));
    });
  } catch (e) {
    for (const id of ['E5', 'E6']) {
      if (!emitidas.has(id)) resultado(id, false, `exceção antes da medição — ${motivoDe(e)}`);
    }
  } finally {
    const problemas = [];
    try { await restaurar(); } catch (e) { problemas.push(`active não restaurado: ${motivoDe(e)}`); }
    let n = null;
    try { n = await limpar(); } catch (e) { problemas.push(`limpeza lançou: ${motivoDe(e)}`); }
    try { problemas.push(...await conferirLimpeza()); } catch (e) { problemas.push(`conferência lançou: ${motivoDe(e)}`); }
    if (n?.estadosCompartilhados) {
      problemas.push(`${n.estadosCompartilhados} estado(s) de agregação dividido(s) com evento real — contagem sintética ficou neles`);
    }
    if (n?.noDigest) diga(`  (aviso: ${n.noDigest} achado(s) sintético(s) já estavam num digest — a linha de Notifications fica)`);
    if (ativadaEm.size) diga(`  intervalo ativo: ${await intervaloAtivo()}`);
    const voltou = [...activeOriginal].map(([id, antes]) => `${nomeDaMatriz.get(id) ?? curto(id)}=${antes}`).join(' ');
    if (problemas.length) {
      falhas.push('limpeza');
      diga(`limpeza FALHA — ${problemas.join(' · ')}`);
    } else {
      diga(`limpeza ok — apagado: ${n.fontes} fonte(s), ${n.eventos} evento(s), ${n.achados} achado(s), ${n.cooldowns} CooldownStates,`
        + ` ${n.contribuicoes} contribuição(ões), ${n.estados} estado(s) de agregação, ${n.leases} lease(s), ${n.escopos} escopo(s);`
        + ` nada sintético sobrou; active igual ao de antes: ${voltou || '(nenhuma matriz ativada)'}`);
    }
  }
}

/**
 * Exceção de banco no meio de um bloco vira FALHA nas asserções que ele ainda
 * não imprimiu: o contrato é uma linha por asserção, não um stack no fim.
 * Devolve o retorno do bloco, ou `null` quando ele lançou.
 */
async function blindado(placar, ids, fn) {
  try {
    return await fn();
  } catch (e) {
    const txt = `exceção — ${motivoDe(e)}`;
    for (const id of ids) if (!placar.emitidas.has(id)) placar.resultado(id, false, txt);
    return null;
  }
}

async function modoCadeia({ asT, tenant }) {
  const placar = novoPlacar();
  const instalados = await lerContentPacks(asT);
  if (!instalados) {
    diga('FALHA — ContentPacks voltou sem `packId` em minúsculas: o modelo não foi linkado antes do connect');
    return 1;
  }
  const porId = new Map(instalados.map((p) => [p.packId, p]));
  diga(`  ContentPacks: ${instalados.map((p) => `${p.packId}@${p.version}`).sort().join(', ') || '(nenhum)'}`);

  await blindado(placar, ['E2a', 'E2b', 'E2c', 'E2d'], () => medirRetirada({ asT, porId, placar }));
  const areas = await blindado(placar, ['E4a', 'E4b', 'E4c', 'E4d'], () => medirAreas({ asT, porId, placar }));

  // E5/E6 só com as 4 áreas medidas, instaladas e publicadas — senão, FALHA sem escrever.
  const faltas = areas ? areas.filter((a) => !a.m || a.m.publishedVersion === null || a.m.publishedVersion === undefined) : null;
  if (!areas || faltas.length) {
    const txt = !areas
      ? 'sem escrever: E4 não terminou (exceção acima) — as áreas não foram conferidas'
      : `sem escrever: área(s) sem matriz publicada — ${faltas.map((a) => a.id).join(', ')}`
        + ' (o probe não instala pack: installContentPack pela API)';
    placar.resultado('E5', false, txt);
    placar.resultado('E6', false, txt);
  } else {
    await blindado(placar, ['E5', 'E6'], () => medirDeteccao({ asT, tenant, areas, placar }));
  }

  diga('');
  if (placar.falhas.length) {
    diga(`FALHA — ${placar.falhas.length} conferência(s) quebrada(s): ${placar.falhas.join(', ')}`);
    return 1;
  }
  diga('OK — E2a..E2d, E4a..E4d, E5 e E6 verdes: packs antigos retirados sem tocar o active, 4 áreas instaladas,'
    + ' gêmea com 2 públicos e limiar novo no motor real; limpeza conferida.');
  return 0;
}

(async () => {
  const args = process.argv.slice(2);
  const MODOS = { '--gates': modoGates, '--before': modoAntes };
  if (args.length > 1 || (args.length === 1 && !MODOS[args[0]])) {
    diga(`FALHA — argumento desconhecido: ${args.join(' ')}`);
    diga(`        ${USO}`);
    process.exit(1);
  }
  const modo = args.length ? MODOS[args[0]] : modoCadeia;

  cds.model = await cds.load(path.join(APP, 'srv'));
  cds.model = cds.compile.for.nodejs(cds.model);
  await cds.connect.to('db');

  const tenant = process.env.PROBE_TENANT;
  if (!tenant) {
    diga('FALHA — informe PROBE_TENANT=<uuid do tenant assinado>');
    diga('        cf logs mav-ctx-worker --recent | grep -oE \'"tenant_id":"[0-9a-f-]{36}"\'');
    process.exit(1);
  }
  diga(`  tenant: ${tenant}`);
  diga(`  modo: ${args[0] || '(default — cadeia pós-deploy)'}`);
  await aquecer(tenant);

  const asT = (fn) => cds.tx({ tenant }, fn);
  let codigo;
  try {
    codigo = await modo({ asT, tenant });
  } catch (e) {
    diga(`FALHA — exceção não tratada: ${e.stack || e.message}`);
    codigo = 1;
  }
  process.exit(codigo);
})().catch((e) => { diga(`FALHA — ${e.stack || e.message}`); process.exit(1); });
