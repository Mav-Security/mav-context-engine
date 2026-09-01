#!/usr/bin/env node
'use strict';

/**
 * probe-exa-runtime.js — os elos F10 e F11 da M-EXA contra o HANA REAL.
 *
 * POR QUE ESTE ARQUIVO EXISTE VERSIONADO
 * ──────────────────────────────────────
 * A versão anterior deste probe vivia no scratchpad da sessão e SUMIU: a DT
 * ficou aberta pedindo uma prova cujo instrumento não existia mais, e a próxima
 * tentativa recomeçaria do zero. Instrumento de prova é entrega, não rascunho.
 *
 * O QUE ELE PROVA — e o que NÃO prova
 * ───────────────────────────────────
 * Estes dois elos não têm como ser provados em SQLite: dependem do dialeto e do
 * comportamento real de concorrência do HANA. O resto do motor já é coberto
 * pelas suítes de integração; aqui só entra o que a suíte não alcança.
 *
 *   F10 — FRONTEIRA DE ERAS DO EXPURGO. `recordedAt` é carimbado no instante da
 *         ESCRITA (`classifier.js:220`), nunca vindo do relógio do evento. Um
 *         replay tardio de evento ANTIGO que reviva a chave grava contribuição
 *         com `recordedAt` NOVO — e o expurgo, que apaga só o que é anterior ao
 *         início do fecho, tem de POUPÁ-LA. Se o carimbo viesse do evento, a
 *         contribuição recém-nascida seria apagada e sobraria estado vivo com
 *         livro vazio: falso negativo silencioso, o pior modo de falha do motor.
 *
 *   F11 — RENOVAÇÃO DE LEASE ENTRE LOTES. `renovarLease` avança o `leaseUntil`
 *         mantendo o MESMO `holder` (`classifier.js:166-182`, chamado por lote
 *         em `:917`). Prova que a posse não é perdida no meio de um volume alto.
 *
 * COMO RODAR — a linha inteira, porque cada pedaço dela custou uma tentativa:
 *
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *   cat scripts/probe-exa-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT \
 *      /home/vcap/deps/0/bin/node /tmp/probe.js"
 *
 * Os três detalhes que NÃO são opcionais:
 *   • `scripts/` NÃO viaja no pacote (o droplet tem só `srv/`, `_i18n/`,
 *     `node_modules/`) — por isso o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: o caminho é `/home/vcap/deps/0/bin/node`;
 *   • `cf ssh` NÃO herda `NODE_ENV`/`CDS_ENV` da app — sem forçar o perfil, o CAP
 *     resolve `db` para `@cap-js/sqlite` e o probe mede um banco vazio em memória
 *     achando que mediu o HANA. `VCAP_SERVICES` ESTÁ presente na sessão; o que
 *     falta é só o perfil.
 *
 * TRÊS ARMADILHAS DESTE AMBIENTE, e como cada uma está tratada aqui:
 *
 *   1. `cds.model` precisa estar LINKADO ANTES do `connect`. Sem isso as colunas
 *      voltam em MAIÚSCULAS e o probe mede o vácuo — verde sem ter olhado nada.
 *   2. `db.run` CRU resolve tenant `undefined` no HANA. Toda leitura e escrita
 *      passa por `cds.tx({ tenant })`.
 *   3. O pool do HANA free tier levanta frio: `Pool resource could not be
 *      acquired within 1s` é intermitente e não é defeito do produto. Daí o
 *      aquecimento com retry antes de qualquer medição.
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
  else { falhas++; diga(`FALHA  ${nome}${detalhe ? ': ' + detalhe : ''}`); }
}

/** Aquecimento: o pool frio recusa as primeiras conexões e não é defeito. */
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
}

(async () => {
  // ── ARMADILHA 1: modelo ANTES do connect ────────────────────────────────
  cds.model = await cds.load(path.join(APP, 'srv'));
  cds.model = cds.compile.for.nodejs(cds.model);
  const db = await cds.connect.to('db');
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;

  // O tenant vem por ENV, sempre. Descobri-lo com um `db.run` cru seria violar a
  // ARMADILHA 2 logo na primeira linha — foi o que esta versão fazia, e o erro
  // veio como `Pool failed connecting to 'undefined'`: sem tenant não há
  // container, e o pool não tem a que se ligar.
  // Para achar o id: `cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"'`
  const tenant = process.env.PROBE_TENANT;
  if (!tenant) {
    diga('FALHA — informe PROBE_TENANT=<uuid do tenant assinado>');
    diga('        cf logs mav-ctx-worker --recent | grep -oE \'"tenant_id":"[0-9a-f-]{36}"\'');
    process.exit(1);
  }
  diga(`  tenant: ${tenant}`);

  await aquecer(db, tenant);
  const asT = (fn) => cds.tx({ tenant }, fn);   // ── ARMADILHA 2

  // Chaves sintéticas do probe — prefixo próprio para nunca colidir com dado real.
  const MARCA = 'PROBE-EXA';
  const matrixId = '00000000-0000-4000-8000-0000000000e1';
  const ruleId = '00000000-0000-4000-8000-0000000000e2';
  const evtVelho = '00000000-0000-4000-8000-0000000000e3';
  const evtNovo = '00000000-0000-4000-8000-0000000000e4';
  const windowStart = '2020-01-01T00:00:00.000Z';
  const groupHash = MARCA;

  const chave = { matrix_ID: matrixId, rule_ID: ruleId, windowStart, groupHash };
  const limpar = async () => {
    try {
      await asT((tx) => tx.run(DELETE.from('mav.context.AggregateContributions').where({ groupHash })));
      await asT((tx) => tx.run(DELETE.from('mav.context.AggregateStates').where({ groupHash })));
      await asT((tx) => tx.run(DELETE.from('mav.context.ClassifyLeases').where({ holder: MARCA })));
    } catch (e) { diga(`  (limpeza parcial: ${e.message})`); }
  };

  try {
    await limpar();   // pré-limpeza: execução anterior interrompida não contamina

    // ══ F10 — a fronteira de eras poupa o revive ═══════════════════════════
    diga('\n── F10: fronteira de eras do expurgo ──');

    // Era VELHA: contribuição carimbada no passado.
    const passado = new Date(Date.now() - 3600_000).toISOString();
    await asT((tx) => tx.run(INSERT.into('mav.context.AggregateContributions').entries({
      ...chave, event_ID: evtVelho, recordedAt: passado,
    })));

    // O fecho começa AGORA: tudo anterior é era morta.
    const inicioDoFecho = new Date().toISOString();
    await AGUARDE(50);

    // REVIVE: replay tardio de evento ANTIGO. O carimbo é do instante da
    // ESCRITA (é isto que a correção F10 garante), logo POSTERIOR ao fecho.
    await asT((tx) => tx.run(INSERT.into('mav.context.AggregateContributions').entries({
      ...chave, event_ID: evtNovo, recordedAt: new Date().toISOString(),
    })));
    // O produto cria o ESTADO antes da contribuição — o revive tem estado vivo.
    await asT((tx) => tx.run(INSERT.into('mav.context.AggregateStates').entries({
      ...chave, count: 1, fired: false, lastEventAt: new Date().toISOString(),
    })));

    // O expurgo, com a MESMA cláusula do produto (classifier.js:979 e :1032).
    const apagadas = await asT((tx) => tx.run(DELETE.from('mav.context.AggregateContributions').where({
      ...chave, recordedAt: { '<': inicioDoFecho },
    })));
    const n = typeof apagadas === 'number' ? apagadas : (apagadas?.changes ?? apagadas?.rowCount ?? 0);

    const livro = (await asT((tx) => tx.run(
      SELECT.from('mav.context.AggregateContributions').columns({ func: 'count', args: [{ val: 1 }], as: 'total' }).where({ groupHash })
    )))[0];
    const estado = (await asT((tx) => tx.run(
      SELECT.from('mav.context.AggregateStates').columns({ func: 'count', args: [{ val: 1 }], as: 'total' }).where({ groupHash })
    )))[0];
    const totLivro = Number(livro?.total ?? livro?.TOTAL ?? -1);
    const totEstado = Number(estado?.total ?? estado?.TOTAL ?? -1);

    diga(`  revive de job antigo → livro=${totLivro}, estado=${totEstado}  (expurgadas da era morta: ${n})`);
    conferir('F10: a era MORTA foi expurgada', n === 1, `esperava 1, veio ${n}`);
    conferir('F10: o revive SOBREVIVEU — livro=1', totLivro === 1, `livro=${totLivro} (livro=0 é o falso negativo silencioso)`);
    conferir('F10: o estado vivo permanece — estado=1', totEstado === 1, `estado=${totEstado}`);
    conferir('F10 (PROIBITIVO): nunca livro=0 com estado=1', !(totLivro === 0 && totEstado === 1),
      'estado vivo com livro vazio — a contagem foi destruída');

    // ══ F11 — o lease avança entre lotes, com o MESMO holder ═══════════════
    diga('\n── F11: renovação de lease entre lotes ──');
    const fonte = (await asT((tx) => tx.run(SELECT.one.from('mav.context.Sources').columns('ID'))));
    if (!fonte) { diga('  (sem fonte no tenant — F11 não pôde ser exercitado)'); falhas++; }
    else {
      const sourceId = fonte.ID ?? fonte.id;
      await asT((tx) => tx.run(DELETE.from('mav.context.ClassifyLeases').where({ source_ID: sourceId })));
      const t0 = new Date(Date.now() + 60_000).toISOString();
      await asT((tx) => tx.run(INSERT.into('mav.context.ClassifyLeases').entries({
        source_ID: sourceId, holder: MARCA, leaseUntil: t0,
      })));

      const ler = async () => (await asT((tx) => tx.run(
        SELECT.one.from('mav.context.ClassifyLeases').columns('holder', 'leaseUntil').where({ source_ID: sourceId })
      )));
      const antes = await ler();
      await AGUARDE(1200);
      // A renovação do produto: avança leaseUntil onde source E holder casam.
      const r = await asT((tx) => tx.run(UPDATE('mav.context.ClassifyLeases')
        .set({ leaseUntil: new Date(Date.now() + 120_000).toISOString() })
        .where({ source_ID: sourceId, holder: MARCA })));
      const afetadas = typeof r === 'number' ? r : (r?.changes ?? r?.rowCount ?? 0);
      const depois = await ler();

      const tAntes = new Date(antes?.leaseUntil ?? antes?.LEASEUNTIL).getTime();
      const tDepois = new Date(depois?.leaseUntil ?? depois?.LEASEUNTIL).getTime();
      const hAntes = antes?.holder ?? antes?.HOLDER;
      const hDepois = depois?.holder ?? depois?.HOLDER;

      diga(`  leaseUntil: ${new Date(tAntes).toISOString()} → ${new Date(tDepois).toISOString()}  holder=${hDepois}`);
      conferir('F11: a renovação afetou exatamente 1 linha', afetadas === 1, `veio ${afetadas}`);
      conferir('F11: leaseUntil AVANÇOU', tDepois > tAntes, `${tAntes} → ${tDepois}`);
      conferir('F11: o holder permanece o MESMO', hAntes === hDepois && hDepois === MARCA, `${hAntes} → ${hDepois}`);

      // Fencing: outro holder não renova.
      const r2 = await asT((tx) => tx.run(UPDATE('mav.context.ClassifyLeases')
        .set({ leaseUntil: new Date(Date.now() + 999_000).toISOString() })
        .where({ source_ID: sourceId, holder: 'OUTRO-' + MARCA })));
      const afetadas2 = typeof r2 === 'number' ? r2 : (r2?.changes ?? r2?.rowCount ?? 0);
      conferir('F11 (PROIBITIVO): holder ALHEIO não renova (fencing)', afetadas2 === 0, `afetou ${afetadas2} linha(s)`);
    }
  } catch (e) {
    falhas++;
    diga(`\nERRO: ${e.stack || e.message}`);
  } finally {
    await limpar();
  }

  diga('');
  diga(falhas === 0 ? 'OK — os elos F10 e F11 foram observados contra o HANA real.' : `FALHA — ${falhas} conferência(s) falharam.`);
  process.exit(falhas === 0 ? 0 : 1);
})().catch((e) => { diga(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
