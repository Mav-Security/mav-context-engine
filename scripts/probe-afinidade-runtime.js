#!/usr/bin/env node
'use strict';

/**
 * probe-afinidade-runtime.js — a cadeia de observação da afinidade de conector
 * POR REGRA, contra o HANA REAL do tenant.
 *
 * POR QUE ESTE ARQUIVO EXISTE VERSIONADO
 * ──────────────────────────────────────
 * Instrumento de prova é entrega, não rascunho: um probe que vive no scratchpad
 * some, e a próxima tentativa de provar a mesma coisa recomeça do zero. Mesmo
 * motivo do `probe-exa-runtime.js`, cuja receita de execução esta aqui repete.
 *
 * O QUE ELE PROVA — e o que NÃO prova
 * ───────────────────────────────────
 * A suíte cobre o comportamento em SQLite. O que só o HANA responde:
 *
 *   E1 — A COLUNA CHEGOU AO ASSINANTE. `Rules.connectorType` existe no container
 *        do tenant. É o elo que o `resources.tgz` já quebrou em silêncio antes
 *        (build, deploy e upgrade todos verdes, coluna nenhuma no container).
 *   E2 — O SYNC CONVERGIU O DEFAULT DO PACK. As regras do corpus ficam com
 *        `AUDITLOG` na coluna, e o snapshot publicado da matriz carrega o tipo.
 *   E3 — A VERSÃO PUBLICADA CARREGA O TIPO. Uma regra criada agora, publicada,
 *        tem `"connectorType"` dentro de `RuleVersions.definition`.
 *   E4 — O FILTRO POR ENTRADA FUNCIONA NO MOTOR REAL. Uma matriz SEM afinidade
 *        própria, com duas regras de MESMA condição e conectores diferentes:
 *        na fonte de um tipo, só a entrada daquele tipo é avaliada. É o elo
 *        central — o resto é contabilidade.
 *   E5 — A GUARDA DE VÍNCULO RECUSA. Regra tipada em matriz de outro conector
 *        → `rule_connector_mismatch`.
 *   E6 — A GUARDA VALE PELO ENDEREÇO. O `bindings` no corpo da matriz (o
 *        deep-update) é a mesma mudança por outra porta, e é recusado NA
 *        ESCRITA — sem gravar e desfazer depois.
 *   E7 — A AFINIDADE DA MATRIZ É APARADA. Espaço de borda cala a matriz inteira
 *        sem erro, porque o filtro compara por igualdade.
 *   E8 — PUBLICAR SÓ A MATRIZ NÃO PROMOVE O RASCUNHO DA REGRA. Cada entrada do
 *        snapshot tira o tipo da MESMA versão congelada de onde tira a condição.
 *
 * NÃO prova: a tela do app (elo manual, no navegador).
 *
 * COMO RODAR — a linha inteira, porque cada pedaço dela custou uma tentativa:
 *
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *   cat scripts/probe-afinidade-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT \
 *      /home/vcap/deps/0/bin/node /tmp/probe.js"
 *
 * Os detalhes que NÃO são opcionais (idênticos aos do probe irmão):
 *   • `scripts/` NÃO viaja no pacote — o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: `/home/vcap/deps/0/bin/node`;
 *   • sem `CDS_ENV=production` o CAP resolve `db` para SQLite e o probe mede um
 *     banco vazio em memória achando que mediu o HANA;
 *   • `cds.model` LINKADO antes do `connect`, senão as colunas voltam em
 *     MAIÚSCULAS e toda leitura vem `undefined` — verde sem ter olhado nada;
 *   • toda leitura/escrita dentro de `cds.tx({ tenant })`: `db.run` cru resolve
 *     tenant `undefined` no HANA.
 *
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1.
 * O probe LIMPA o que criou, inclusive quando falha.
 */

const path = require('node:path');
const APP = process.env.APP_HOME || '/home/vcap/app';
const cds = require(path.join(APP, 'node_modules/@sap/cds'));

const diga = (s) => process.stdout.write(s + '\n');
const AGUARDE = (ms) => new Promise((r) => setTimeout(r, ms));

let falhas = 0;
function conferir(nome, cond, detalhe) {
  if (cond) { diga(`  ok   ${nome}`); }
  else { falhas++; diga(`FALHA  ${nome}${detalhe ? ' — ' + detalhe : ''}`); }
}

async function aquecer(db, tenant, tentativas = 8) {
  for (let i = 1; i <= tentativas; i++) {
    try {
      await cds.tx({ tenant }, (tx) => tx.run(cds.ql.SELECT.one.from('mav.context.Sources').columns('ID')));
      diga(`  (pool aquecido na tentativa ${i})`);
      return true;
    } catch (e) {
      if (i === tentativas) throw new Error(`pool não aqueceu em ${tentativas} tentativas`, { cause: e });
      await AGUARDE(1500 * i);
    }
  }
  return false;
}

(async () => {
  cds.model = await cds.load(path.join(APP, 'srv'));
  cds.model = cds.compile.for.nodejs(cds.model);
  const db = await cds.connect.to('db');
  // ── ARMADILHA 4: `MainService` é serviço PROVIDO por este app, não required.
  // `cds.connect.to('MainService')` num processo separado falha com
  // "Didn't find a configuration for 'cds.requires.MainService'" — não há o que
  // conectar, há o que SERVIR. `cds.serve(...).from(model)` instancia o serviço
  // COM os handlers (que é o ponto: as guardas desta entrega vivem neles).
  const main = await cds.serve('MainService').from(cds.model);
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;

  const tenant = process.env.PROBE_TENANT;
  if (!tenant) {
    diga('FALHA — informe PROBE_TENANT=<uuid do tenant assinado>');
    diga('        cf logs mav-ctx-worker --recent | grep -oE \'"tenant_id":"[0-9a-f-]{36}"\'');
    process.exit(1);
  }
  diga(`  tenant: ${tenant}`);
  await aquecer(db, tenant);

  const asT = (fn) => cds.tx({ tenant }, fn);
  const asSrv = (fn) => main.tx({ tenant, user: new cds.User.Privileged() }, fn);

  // Chaves sintéticas — prefixo próprio, nunca colidem com dado real.
  const P = 'PROBE-AFN';
  const idMatriz = '00000000-0000-4000-8000-0000000000f1';
  const idMatrizTipada = '00000000-0000-4000-8000-0000000000f5';
  const idRegraA = '00000000-0000-4000-8000-0000000000f2';
  const idRegraC = '00000000-0000-4000-8000-0000000000f3';
  const idFonte = '00000000-0000-4000-8000-0000000000f4';
  const CONDICAO = JSON.stringify({ when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } });

  async function limpar() {
    await asT(async (tx) => {
      await tx.run(DELETE.from('mav.context.Findings').where({ rule_ID: { in: [idRegraA, idRegraC] } }));
      await tx.run(DELETE.from('mav.context.Events').where({ source_ID: idFonte }));
      await tx.run(DELETE.from('mav.context.CooldownStates').where({ source_ID: idFonte }));
      await tx.run(DELETE.from('mav.context.MatrixRules').where({ matrix_ID: { in: [idMatriz, idMatrizTipada] } }));
      await tx.run(DELETE.from('mav.context.MatrixVersions').where({ matrix_ID: { in: [idMatriz, idMatrizTipada] } }));
      await tx.run(DELETE.from('mav.context.RuleMatrices').where({ ID: { in: [idMatriz, idMatrizTipada] } }));
      await tx.run(DELETE.from('mav.context.RuleVersions').where({ rule_ID: { in: [idRegraA, idRegraC] } }));
      await tx.run(DELETE.from('mav.context.Rules').where({ ID: { in: [idRegraA, idRegraC] } }));
      await tx.run(DELETE.from('mav.context.Sources').where({ ID: idFonte }));
    });
  }

  try {
    await limpar();

    // ── E1 — a coluna existe no container do tenant ───────────────────────
    // SQL cru: colunas voltam em MINÚSCULAS neste caminho (pitfall conhecido),
    // então a leitura aceita as duas grafias.
    const cols = await asT((tx) => tx.run(
      "SELECT COLUMN_NAME FROM SYS.TABLE_COLUMNS WHERE SCHEMA_NAME = CURRENT_SCHEMA "
      + "AND TABLE_NAME = 'MAV_CONTEXT_RULES' AND COLUMN_NAME = 'CONNECTORTYPE'"
    ));
    conferir('E1 — Rules.CONNECTORTYPE existe no container do tenant',
      Array.isArray(cols) && cols.length === 1,
      `TABLE_COLUMNS devolveu ${Array.isArray(cols) ? cols.length : '?'} linha(s) — o resources.tgz não levou a coluna`);

    // ── E2 — o sync converteu o default do cabeçalho do pack ──────────────
    const doCorpus = await asT((tx) => tx.run(
      SELECT.from('mav.context.Rules').columns('ID', 'ruleKey', 'connectorType')
        .where({ pack_packId: 'btp-auditlog-corpus' })
    ));
    if (!doCorpus.length) {
      diga('  --   E2 pulado: o corpus não está instalado neste tenant (installContentPack btp-auditlog-corpus)');
    } else {
      const semTipo = doCorpus.filter((r) => r.connectorType !== 'AUDITLOG');
      conferir(`E2a — as ${doCorpus.length} regras do corpus com connectorType='AUDITLOG'`,
        semTipo.length === 0,
        `${semTipo.length} sem o tipo: ${semTipo.slice(0, 5).map((r) => r.ruleKey).join(', ')}`);

      const pack = await asT((tx) => tx.run(
        SELECT.one.from('mav.context.ContentPacks').columns('packId', 'version', 'matrix_ID')
          .where({ packId: 'btp-auditlog-corpus' })
      ));
      conferir('E2b — ContentPacks na versão 1.0.1 (o sync entrou no diff)',
        pack?.version === '1.0.1', `version='${pack?.version}'`);

      if (pack?.matrix_ID) {
        const m = await asT((tx) => tx.run(
          SELECT.one.from('mav.context.RuleMatrices').columns('ID', 'publishedVersion').where({ ID: pack.matrix_ID })
        ));
        const mv = await asT((tx) => tx.run(
          SELECT.one.from('mav.context.MatrixVersions').columns('snapshotRules')
            .where({ matrix_ID: pack.matrix_ID, version: m?.publishedVersion })
        ));
        const ocorrencias = (String(mv?.snapshotRules || '').match(/"connectorType":"AUDITLOG"/g) || []).length;
        conferir(`E2c — o snapshot v${m?.publishedVersion} da matriz do corpus carrega o tipo nas entradas`,
          ocorrencias >= 32, `${ocorrencias} ocorrência(s) de "connectorType":"AUDITLOG" no snapshot`);
      }
    }

    // ── E3 + E4 — versão publicada e filtro por entrada no motor real ─────
    // Duas regras com a MESMA condição, na MESMA matriz (sem afinidade
    // própria), separadas só pelo conector: se o filtro não existisse, as duas
    // casariam o mesmo evento.
    await asT(async (tx) => {
      await tx.run(INSERT.into('mav.context.Rules').entries([
        { ID: idRegraA, name: `${P} — Audit Log`, definition: CONDICAO, criticality: 'LOW', cooldownMinutes: 0, notify: false, enabled: true, origin: 'USER', connectorType: 'AUDITLOG' },
        { ID: idRegraC, name: `${P} — CF`, definition: CONDICAO, criticality: 'LOW', cooldownMinutes: 0, notify: false, enabled: true, origin: 'USER', connectorType: 'CF_EVENTS' },
      ]));
    });
    await asSrv(async (tx) => {
      await tx.send('publishRule', { rule: idRegraA });
      await tx.send('publishRule', { rule: idRegraC });
    });

    const vA = await asT((tx) => tx.run(
      SELECT.one.from('mav.context.RuleVersions').columns('definition').where({ rule_ID: idRegraA, versionNo: 1 })
    ));
    conferir('E3 — a versão publicada carrega "connectorType":"AUDITLOG"',
      String(vA?.definition || '').includes('"connectorType":"AUDITLOG"'),
      `definition=${String(vA?.definition || '').slice(0, 160)}`);

    await asT((tx) => tx.run(INSERT.into('mav.context.RuleMatrices').entries({
      ID: idMatriz, name: `${P} — área sem afinidade`, active: false, status: 'draft', origin: 'USER',
    })));
    await asT((tx) => tx.run(INSERT.into('mav.context.MatrixRules').entries([
      { matrix_ID: idMatriz, rule_ID: idRegraA, sortOrder: 0 },
      { matrix_ID: idMatriz, rule_ID: idRegraC, sortOrder: 1 },
    ])));
    await asSrv(async (tx) => {
      await tx.send('publishMatrix', { matrix: idMatriz });
      await tx.send('setMatrixActive', { matrix: idMatriz, active: true });
    });

    // Fonte com o tipo na coluna (o pin que o 1º scan grava) e um evento.
    await asT((tx) => tx.run(INSERT.into('mav.context.Sources').entries({
      ID: idFonte, destinationName: `${P.toLowerCase()}-fonte`, scanEveryMinutes: 60,
      enabled: false, connectorType: 'AUDITLOG',
    })));
    await asT((tx) => tx.run(INSERT.into('mav.context.Events').entries({
      source_ID: idFonte, nativeEventId: `${P}-evt-1`, payloadHash: `${P}-h-1`,
      occurredAt: '2026-09-09T12:00:00.000Z', eventType: 'user.created',
      normalized: JSON.stringify({ category: 'audit.configuration', eventType: 'user.created' }),
    })));

    const classifier = require(path.join(APP, 'srv/lib/classifier.js'));
    const mudo = { info() {}, warn() {}, error() {}, debug() {} };
    const out = await asT((tx) => classifier.classifyPending(tx, {
      cds, sourceId: idFonte, tenant, connectorType: 'AUDITLOG', logger: mudo,
    }));

    conferir('E4a — só 1 entrada compilada (a do conector da fonte)',
      out?.rules === 1, `rules=${out?.rules} matrices=${out?.matrices} skippedByType=${out?.skippedByType}`);
    conferir('E4b — skippedByType contabiliza a entrada descartada',
      out?.skippedByType === 1, `skippedByType=${out?.skippedByType}`);

    const achados = await asT((tx) => tx.run(
      SELECT.from('mav.context.Findings').columns('rule_ID').where({ rule_ID: { in: [idRegraA, idRegraC] } })
    ));
    const deA = achados.filter((f) => f.rule_ID === idRegraA).length;
    const deC = achados.filter((f) => f.rule_ID === idRegraC).length;
    conferir('E4c — o achado é da regra do conector certo, e SÓ dela',
      deA === 1 && deC === 0,
      `achados: AUDITLOG=${deA}, CF_EVENTS=${deC} (o evento casa a condição das duas — só o filtro as separa)`);

    // ── E5 — a guarda de vínculo recusa a combinação impossível ───────────
    await asT((tx) => tx.run(INSERT.into('mav.context.RuleMatrices').entries({
      ID: idMatrizTipada, name: `${P} — matriz AUDITLOG`, active: false, status: 'draft',
      origin: 'USER', connectorType: 'AUDITLOG',
    })));
    let code = null;
    try {
      await asSrv((tx) => tx.run(INSERT.into(main.entities.MatrixRules).entries({
        matrix_ID: idMatrizTipada, rule_ID: idRegraC, sortOrder: 0,
      })));
    } catch (e) {
      code = e.code ?? e.error?.code ?? e.reason?.code ?? null;
    }
    conferir('E5 — vínculo de conectores incompatíveis → rule_connector_mismatch',
      String(code) === 'rule_connector_mismatch', `code='${code}'`);

    // ── E6 — a guarda vale pelo ENDEREÇO, não pela entidade ───────────────
    // O `bindings` no corpo da matriz é a MESMA mudança de composição por outra
    // porta. Passando por aqui, o vínculo impossível é GRAVADO com 200 e a
    // matriz fica travada em rascunho — só a publicação recusaria.
    let codeDeep = null;
    try {
      await asSrv((tx) => tx.run(UPDATE(main.entities.RuleMatrices, idMatrizTipada).with({
        bindings: [{ matrix_ID: idMatrizTipada, rule_ID: idRegraC, sortOrder: 0 }],
      })));
    } catch (e) {
      codeDeep = e.code ?? e.error?.code ?? e.reason?.code ?? null;
    }
    const vinculosDeep = await asT((tx) => tx.run(
      SELECT.from('mav.context.MatrixRules').columns('rule_ID').where({ matrix_ID: idMatrizTipada })
    ));
    conferir('E6 — o endereço DEEP (`bindings` no corpo) é recusado NA ESCRITA',
      String(codeDeep) === 'rule_connector_mismatch' && vinculosDeep.length === 0,
      `code='${codeDeep}', vínculos gravados=${vinculosDeep.length}`);

    // ── E7 — a afinidade da MATRIZ é aparada ──────────────────────────────
    // Gravada com espaço de borda, ela deixa de casar QUALQUER fonte por
    // igualdade e cala a matriz inteira sem um erro.
    await asSrv((tx) => tx.run(UPDATE(main.entities.RuleMatrices, idMatrizTipada)
      .with({ connectorType: '  CF_EVENTS  ' })));
    const mAparada = await asT((tx) => tx.run(
      SELECT.one.from('mav.context.RuleMatrices').columns('connectorType').where({ ID: idMatrizTipada })
    ));
    conferir('E7 — RuleMatrices.connectorType é aparado na escrita',
      mAparada?.connectorType === 'CF_EVENTS', `persistido=${JSON.stringify(mAparada?.connectorType)}`);

    // ── E8 — publicar SÓ a matriz não promove o rascunho da regra ─────────
    // O elo que o defeito do snapshot quebrava: a entrada tirava a condição da
    // versão congelada e o tipo da linha viva, então bastava republicar a
    // matriz para um rascunho nunca publicado passar a valer.
    await asT((tx) => tx.run(UPDATE('mav.context.Rules')
      .set({ connectorType: 'CF_EVENTS' }).where({ ID: idRegraA })));
    await asSrv((tx) => tx.send('publishMatrix', { matrix: idMatriz }));
    const mAtual = await asT((tx) => tx.run(
      SELECT.one.from('mav.context.RuleMatrices').columns('publishedVersion').where({ ID: idMatriz })
    ));
    const snapNovo = await asT((tx) => tx.run(
      SELECT.one.from('mav.context.MatrixVersions').columns('snapshotRules')
        .where({ matrix_ID: idMatriz, version: mAtual?.publishedVersion })
    ));
    let tipoNoSnap = null;
    try {
      tipoNoSnap = (JSON.parse(String(snapNovo?.snapshotRules || '[]'))
        .find((e) => e.rule_ID === idRegraA) || {}).connectorType ?? null;
    } catch { /* snapshot ilegível cai como null e o conferir acusa */ }
    conferir('E8 — o snapshot lê a versão CONGELADA, não a linha viva',
      tipoNoSnap === 'AUDITLOG',
      `tipo no snapshot v${mAtual?.publishedVersion}='${tipoNoSnap}' (a linha viva diz CF_EVENTS, sem publishRule)`);
  } catch (e) {
    falhas++;
    diga(`FALHA  exceção não tratada: ${e.stack || e.message}`);
  } finally {
    try { await limpar(); diga('  (limpeza concluída)'); }
    catch (e) { diga(`  AVISO: limpeza falhou — ${e.message}`); }
  }

  diga('');
  diga(falhas === 0 ? 'OK — a cadeia de afinidade fecha no HANA real.' : `FALHA — ${falhas} elo(s) quebrado(s).`);
  process.exit(falhas === 0 ? 0 : 1);
})().catch((e) => { diga(`FALHA — ${e.stack || e.message}`); process.exit(1); });
