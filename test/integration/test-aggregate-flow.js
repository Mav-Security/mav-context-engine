#!/usr/bin/env node
'use strict';
const { falhaDeBoot } = require('../_harness/boot.js');

// TC-AGG-7..13 — o FLUXO da agregação (ADR-0035) contra o SERVIÇO REAL
// (cds.test, perfil test/sqlite; contrato 0/42/FAIL).
//
// O que só ESTA suíte prova:
//   • TC-AGG-7 PARTIÇÃO: janela repartida entre LOTES soma — é o defeito
//     estrutural do estado em memória que a ADR-0035 rejeitou.
//   • TC-AGG-8 FIRE-ONCE entre execuções: o estado persistido impede o
//     segundo alarme da mesma janela/grupo.
//   • TC-AGG-9 CORRIDA: dois flushes disputando a mesma chave produzem
//     exatamente UM vencedor (o UPDATE condicional é o árbitro).
//   • TC-AGG-10 o achado do disparo é um Finding normal, com o EVENTO-GATILHO.
//   • TC-AGG-11 matriz mista não muda o comportamento das regras de evento.
//   • TC-AGG-12 expurgo apaga estado INATIVO (mesmo de janela recente) e
//     preserva estado ativo — o critério é a inatividade, não a idade da janela.
//
// TC-POL-17 (TC-MRA-19) — a entrega E2 (supressão por atributos) NÃO cria caso
// novo aqui: ela se compromete a deixar este fecho intacto, e o compromisso é
// verificado RE-EXECUTANDO os seis casos que já o cobrem — TC-AGG-12, TC-AGG-16,
// TC-AGG-18, TC-EXA-6, TC-EXA-7 e TC-EXA-7b. É aqui que o id TC-POL-17 mora,
// para que procurá-lo no repositório leve ao que de fato o prova.
//   • TC-AGG-13 dry-run simula sem tocar o estado persistido.
//   • TC-AGG-18 expurgo alcança estado de matriz DESATIVADA (órfão não é imortal).
//   • TC-AGG-15..17, 20 nasceram das duas revisões adversariais da M3: decisão
//     pelo total do banco, evento atrasado, reversão do disparo e merge de
//     distintos sob concorrência.
//   • TC-EXA-* provam a contagem exactly-once pelo LIVRO (ADR-0036): o total
//     que decide vem de `AggregateContributions`, a contribuição nunca se
//     desfaz, a decisão é por TRAVESSIA e o livro morre com o estado.
//
// Mutações que esta suíte discrimina:
//   M-AGG-1  remover `AND fired = false` do UPDATE de disparo   → TC-AGG-8/9
//   M-AGG-4  decidir o fire pelo cache em memória               → TC-AGG-9
//   M-AGG-5  remover o expurgo do fecho                         → TC-AGG-12
//   M-AGG-6  decidir o limiar pela parcela da execução          → TC-AGG-15
//   M-AGG-7  expurgar pela idade da JANELA                      → TC-AGG-16 (e 12)
//   M-AGG-8  não reverter o DISPARO sem achado                  → TC-AGG-17
//   M-AGG-10 expurgo filtrado pelas matrizes elegíveis          → TC-AGG-18
//   M-AGG-11 sobrescrever o conjunto de distintos (sem CAS)     → TC-AGG-20
//   M-EXA-1  decidir sem registrar a contribuição               → TC-EXA-1/2
//   M-EXA-2  decidir pelo contador materializado                → TC-AGG-15
//            (medido em 2026-09-12: derruba TC-AGG-7/8/9/10/15; o TC-EXA-3,
//            que este mapa nomeava, fica VERDE sob ela — A147)
//   M-EXA-3  purgar só o estado (livro sobrevive)               → TC-EXA-6
//   M-EXA-4  duplicata não reavalia o limiar                    → TC-EXA-4
//   M-EXA-6  remover a escrita de serialização                  → TC-EXA-2
//   M-EXA-7  igualdade estrita no lugar da travessia            → TC-EXA-3b
//   M-EXA-8  restaurar o `continue` do veredito `repetido`      → TC-EXA-4b
//   M-EXA-9  fases do fecho sem re-qualificação                 → TC-EXA-7b
//
// cds.test captura console.* (pitfall §6.5) → saída direta no fd 2.

process.env.NODE_ENV = 'test';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const say = (s) => fs.writeSync(2, s + '\n');
const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; say(`  ok  ${name}`); }
  catch (e) { failures++; say(`FAIL  ${name}: ${e.message}`); }
}

(async () => {
  const cds = require('@sap/cds');

  let CAO_BOOT;
  try {
    await Promise.race([
      cds.test(ROOT),
      new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
    ]);
  } catch (e) {
    falhaDeBoot(e, say, 'MainService');
  }
  clearTimeout(CAO_BOOT);

  const srv = await cds.connect.to('MainService');
  const db = await cds.connect.to('db');
  const { Sources, Rules, RuleMatrices, MatrixRules } = srv.entities;
  const EVENTOS = 'mav.context.Events';
  const FINDINGS = 'mav.context.Findings';
  const ESTADOS = 'mav.context.AggregateStates';
  const LIVRO = 'mav.context.AggregateContributions';

  const as = (fn) => srv.tx({ user: new cds.User.Privileged() }, fn);
  const call = (action, data) => as((tx) => tx.send(action, data));
  const classifier = require('../../srv/lib/classifier.js');
  const silencioso = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} };
  const classificar = (sourceId, opts = {}) => classifier.classifyPending(db, { cds, sourceId, logger: silencioso, ...opts });

  const BASE = Date.parse('2026-08-21T10:01:00Z');
  let seq = 0;

  /** Cria fonte + regra publicada + matriz ativa; devolve os ids. */
  async function cenario(nome, definicao, { notify = false } = {}) {
    const dest = `agg-${nome}`;
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: dest, scanEveryMinutes: 60 })));
    const fonte = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: dest })));
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: `regra-${nome}`, definition: JSON.stringify(definicao), criticality: 'HIGH', notify,
    })));
    const regra = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: `regra-${nome}` })));
    await call('publishRule', { rule: regra.ID, note: nome });
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: `matriz-${nome}` })));
    const matriz = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: `matriz-${nome}` })));
    await as((tx) => tx.run(INSERT.into(MatrixRules).entries({ matrix_ID: matriz.ID, rule_ID: regra.ID, enabled: true })));
    // Escopo por fonte: sem MatrixSources a matriz vale para TODAS as fontes
    // (ADR-0024) e os cenários desta suíte avaliariam os eventos uns dos outros.
    await as((tx) => tx.run(INSERT.into(srv.entities.MatrixSources).entries({ matrix_ID: matriz.ID, source_ID: fonte.ID })));
    await call('publishMatrix', { matrix: matriz.ID });
    await call('setMatrixActive', { matrix: matriz.ID, active: true });
    return { fonte, regra, matriz };
  }

  /** Semeia eventos na fonte; `minuto` posiciona o evento na janela. */
  async function semear(fonteId, eventos) {
    await db.run(INSERT.into(EVENTOS).entries(eventos.map((e) => {
      seq += 1;
      return {
        source_ID: fonteId,
        nativeEventId: `agg-evt-${seq}`,
        payloadHash: `agg-h-${seq}`,
        occurredAt: new Date(BASE + (e.minuto ?? 0) * 60_000).toISOString(),
        normalized: JSON.stringify(e.normalized),
      };
    })));
  }

  const BURST = (over = {}) => ({
    when: { field: 'eventType', op: 'eq', value: 'authentication.failed' },
    aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 3 }, ...over },
  });
  const falha = (principal, minuto) => ({ minuto, normalized: { eventType: 'authentication.failed', principalRef: principal } });

  // ═════════════════════════════════════════════════════════════════════════
  // ══ ONDA 3.1 — ordem em firstMatchWins e livro de distintos ═══════════════

  await check('TC-AJ-CLS-1: evento consumido como MATERIAL encerra a ordem em firstMatchWins (A67)', async () => {
    // O invariante declarado no classificador é "material conta como match para
    // a ordem", e os vizinhos o cumprem com `break`. Os cinco ramos do bloco de
    // agregação saem por `continue`: a regra seguinte da matriz avalia o MESMO
    // evento e produz um achado que a matriz diz não existir.
    const dest = 'agg-fmw-a67';
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: dest, scanEveryMinutes: 60 })));
    const fonte = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: dest })));

    // (1) agregação por distintos cujo evento traz o campo VAZIO: cai num dos
    //     cinco ramos que saem por `continue` — o evento foi consumido como
    //     material (o `when` casou), mas não contou. O caminho feliz da
    //     agregação já encerra a ordem; são estes ramos de exceção que não.
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'a67-agregada', criticality: 'HIGH', notify: false,
      definition: JSON.stringify({
        when: { field: 'eventType', op: 'eq', value: 'authentication.failed' },
        aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'distinctCount', distinctField: 'actorId', threshold: { op: 'gte', value: 2 } },
      }),
    })));
    // (2) regra simples que casa o MESMO evento e dispararia sozinha.
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'a67-simples', criticality: 'LOW', notify: false,
      definition: JSON.stringify({ when: { field: 'eventType', op: 'eq', value: 'authentication.failed' } }),
    })));
    const agregada = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'a67-agregada' })));
    const simples = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'a67-simples' })));
    await call('publishRule', { rule: agregada.ID, note: 'a67' });
    await call('publishRule', { rule: simples.ID, note: 'a67' });

    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'matriz-a67', firstMatchWins: true })));
    const matriz = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'matriz-a67' })));
    await as((tx) => tx.run(INSERT.into(MatrixRules).entries([
      { matrix_ID: matriz.ID, rule_ID: agregada.ID, enabled: true, sortOrder: 0 },
      { matrix_ID: matriz.ID, rule_ID: simples.ID, enabled: true, sortOrder: 1 },
    ])));
    await as((tx) => tx.run(INSERT.into(srv.entities.MatrixSources).entries({ matrix_ID: matriz.ID, source_ID: fonte.ID })));
    await call('publishMatrix', { matrix: matriz.ID });
    await call('setMatrixActive', { matrix: matriz.ID, active: true });

    // `actorId` vazio: o `when` casa (é material), mas o valor não entra no
    // conjunto de distintos — o ramo sai por `continue`.
    await semear(fonte.ID, [{ minuto: 0, normalized: { eventType: 'authentication.failed', principalRef: 'a67-p', actorId: '' } }]);
    await classificar(fonte.ID);

    const daSimples = await db.run(SELECT.from(FINDINGS).where({ rule_ID: simples.ID }));
    assert.strictEqual(daSimples.length, 0,
      `a 2ª regra produziu ${daSimples.length} achado(s) para um evento que a 1ª consumiu como material — firstMatchWins não encerrou a ordem`);
  });

  await check('TC-AJ-CLS-2: tenant SEM matriz ativa também passa pelo fecho por inatividade (A68)', async () => {
    // `classifyPending` retorna no ramo deferido antes do fecho. Como
    // `AggregateStates` é ISENTA de retenção, ninguém mais apagaria essas
    // linhas: o estado órfão fica imortal — o oposto do que a isenção promete.
    const dest = 'agg-deferido-a68';
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: dest, scanEveryMinutes: 60 })));
    const fonte = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: dest })));

    // Desativa TODA matriz do tenant: é a condição do ramo deferido.
    const ativas = await db.run(SELECT.from('mav.context.RuleMatrices').columns('ID').where({ active: true }));
    await db.run(UPDATE('mav.context.RuleMatrices').set({ active: false }).where({ active: true }));
    try {
      const chave = {
        matrix_ID: cds.utils.uuid(), rule_ID: cds.utils.uuid(),
        windowStart: new Date(BASE - 400 * 60_000).toISOString(), groupHash: 'a68-grupo',
      };
      await db.run(INSERT.into(ESTADOS).entries({
        ...chave, count: 2, distinctJson: null, fired: false,
        // O corte é now - MAX_WINDOW_MINUTES(1440 min) - 1 h de folga: 48 h
        // está confortavelmente além dele.
        lastEventAt: new Date(Date.now() - 48 * 3600_000).toISOString(),
      }));
      await db.run(INSERT.into(LIVRO).entries({
        ...chave, event_ID: cds.utils.uuid(), recordedAt: new Date(Date.now() - 48 * 3600_000).toISOString(),
      }));

      const stats = await classificar(fonte.ID);
      assert.strictEqual(stats.deferred, true, 'fixture: o tenant deveria estar no ramo deferido');

      const estados = await db.run(SELECT.from(ESTADOS).where({ groupHash: 'a68-grupo' }));
      const livro = await db.run(SELECT.from(LIVRO).where({ groupHash: 'a68-grupo' }));
      assert.strictEqual(estados.length, 0,
        'estado de agregação inativo sobreviveu num tenant sem matriz ativa — e a entidade é isenta de retenção');
      assert.strictEqual(livro.length, 0, 'o livro do estado morto sobreviveu');
    } finally {
      for (const m of ativas) await db.run(UPDATE('mav.context.RuleMatrices').set({ active: true }).where({ ID: m.ID }));
    }
  });

  await check('TC-AJ-CLS-3: conjunto de distintos ilegível reinicia com AVISO e count coerente (A75)', async () => {
    // O caminho do `catch` é inalcançável pelo único escritor de hoje: o
    // conteúdo ilegível é semeado direto na linha, que é a injeção que a §5.3
    // do PLAN prevê para esta sonda.
    const avisos = [];
    const comAviso = { info: () => {}, error: () => {}, debug: () => {}, warn: (m) => avisos.push(String(m)) };

    const { fonte, regra } = await cenario('a75', {
      when: { field: 'eventType', op: 'eq', value: 'authentication.failed' },
      aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'distinctCount', distinctField: 'actorId', threshold: { op: 'gte', value: 99 } },
    });

    await semear(fonte.ID, [{ minuto: 0, normalized: { eventType: 'authentication.failed', principalRef: 'a75-g', actorId: 'ator-1' } }]);
    await classificar(fonte.ID, { logger: comAviso });
    const [estado0] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.ok(estado0, 'fixture: o estado da janela deveria existir');

    // Conteúdo ilegível com `count` alto: é a divergência que o defeito produz.
    await db.run(UPDATE(ESTADOS).set({ distinctJson: '{isto não é JSON', count: 7 }).where({ ...{ matrix_ID: estado0.matrix_ID, rule_ID: estado0.rule_ID, windowStart: estado0.windowStart, groupHash: estado0.groupHash } }));

    avisos.length = 0;
    await semear(fonte.ID, [{ minuto: 1, normalized: { eventType: 'authentication.failed', principalRef: 'a75-g', actorId: 'ator-2' } }]);
    await classificar(fonte.ID, { logger: comAviso });

    const [estado1] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const conjunto = JSON.parse(estado1.distinctJson || '[]');
    assert.ok(avisos.some((m) => /ilegível|reinici/i.test(m)),
      `o reinício do conjunto foi MUDO — nenhum aviso entre: ${JSON.stringify(avisos)}`);
    assert.strictEqual(Number(estado1.count), conjunto.length,
      `count=${estado1.count} contra conjunto de ${conjunto.length} — o contador deixou de ser o tamanho do conjunto`);
  });

  await check('TC-AGG-7: janela repartida entre LOTES soma — o 3º evento cruza no lote seguinte', async () => {
    const { fonte, regra } = await cenario('particao', BURST());
    await semear(fonte.ID, [falha('sb-a', 0), falha('sb-a', 1), falha('sb-a', 2)]);
    // batch:2 força o 3º evento a cair num segundo lote — com estado em memória
    // por lote (o desenho que a ADR rejeitou), o limiar jamais seria alcançado.
    const stats = await classificar(fonte.ID, { batch: 2 });
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(achados.length, 1, `esperava 1 achado, veio ${achados.length}`);
    assert.strictEqual(stats.aggregateFires, 1);
    assert.strictEqual(estados.length, 1);
    assert.strictEqual(estados[0].count, 3, 'o contador tem de ter somado os 3 eventos');
    assert.strictEqual(estados[0].fired, true);
  });

  await check('TC-AGG-8: fire-once atravessa EXECUÇÕES — 4º evento não gera achado novo (M-AGG-1)', async () => {
    const { fonte, regra } = await cenario('fireonce', BURST());
    await semear(fonte.ID, [falha('sb-a', 0), falha('sb-a', 1), falha('sb-a', 2)]);
    await classificar(fonte.ID);
    const depoisDaPrimeira = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(depoisDaPrimeira.length, 1);

    await semear(fonte.ID, [falha('sb-a', 3), falha('sb-a', 4)]);
    const stats = await classificar(fonte.ID);
    const depois = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(depois.length, 1, `a MESMA janela/grupo não pode alarmar de novo (veio ${depois.length})`);
    assert.strictEqual(stats.aggregateFires ?? 0, 0, 'nenhum disparo novo');
    assert.strictEqual(estados[0].count, 5, 'o contador continua subindo depois do disparo');

    // Janela NOVA (minuto 12 → outra janela de 10m) volta a poder disparar.
    await semear(fonte.ID, [falha('sb-a', 12), falha('sb-a', 13), falha('sb-a', 14)]);
    await classificar(fonte.ID);
    const comJanelaNova = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(comJanelaNova.length, 2, 'janela nova é outra contagem — tem de poder alarmar');
  });

  await check('TC-AGG-9: quem PERDE a corrida no banco não emite achado (M-AGG-1/M-AGG-4)', async () => {
    const { fonte, regra, matriz } = await cenario('corrida', BURST());
    await semear(fonte.ID, [falha('sb-a', 0), falha('sb-a', 1)]);
    await classificar(fonte.ID);                       // count=2, ainda não cruzou
    const [antes] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(antes.count, 2);
    assert.strictEqual(antes.fired, false);

    // ── A corrida, de forma determinística ────────────────────────────────
    // O cenário que o UPDATE condicional existe para resolver: DUAS execuções
    // carregaram o estado com `fired=false` e ambas cruzam o limiar. Aqui a
    // segunda é simulada por um `db` que, no instante EXATO em que o
    // classificador vai marcar o disparo, deixa a concorrente marcar primeiro.
    // Sem o `WHERE fired = false` (ou ignorando as linhas afetadas), os dois
    // emitiriam achado — alarme em dobro para o mesmo cruzamento.
    let concorrenteJaDisparou = false;
    const ehUpdateDeDisparo = (q) => {
      const cqn = q?.UPDATE;
      if (!cqn) return false;
      const alvo = JSON.stringify(cqn.entity ?? "");
      return alvo.includes("AggregateStates") && JSON.stringify(cqn.data ?? {}).includes("fired");
    };
    const dbComCorrida = {
      ...db,
      run: async (q, ...rest) => {
        if (!concorrenteJaDisparou && ehUpdateDeDisparo(q)) {
          concorrenteJaDisparou = true;
          // a "outra execução" vence a corrida um instante antes
          await db.run(UPDATE(ESTADOS).set({ fired: true }).where({
            matrix_ID: matriz.ID, rule_ID: regra.ID,
            windowStart: antes.windowStart, groupHash: antes.groupHash,
          }));
        }
        return db.run(q, ...rest);
      },
    };

    await semear(fonte.ID, [falha('sb-a', 2)]);       // o 3º evento cruza o limiar
    const stats = await classifier.classifyPending(dbComCorrida, { cds, sourceId: fonte.ID, logger: silencioso });
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.ok(concorrenteJaDisparou, 'a corrida não chegou a ser exercitada — o UPDATE de disparo não foi emitido');
    assert.strictEqual(achados.length, 0,
      'quem perde a corrida (0 linhas afetadas) NÃO pode emitir achado — o árbitro é o banco, não o cache');
    assert.strictEqual(stats.aggregateFires ?? 0, 0);
    // E a contagem foi somada de qualquer forma: perder a corrida não perde evento.
    const [depois] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(depois.count, 3);
    assert.strictEqual(depois.fired, true);
  });

  await check('TC-AGG-10: o achado do disparo é Finding normal, apontando o EVENTO-GATILHO', async () => {
    const { fonte, regra, matriz } = await cenario('gatilho', BURST());
    await semear(fonte.ID, [falha('sb-a', 0), falha('sb-a', 1), falha('sb-a', 2), falha('sb-b', 3)]);
    await classificar(fonte.ID);
    const [achado] = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.ok(achado, 'esperava o achado do disparo');
    const evento = await db.run(SELECT.one.from(EVENTOS).where({ ID: achado.event_ID }));
    const n = JSON.parse(evento.normalized);
    assert.strictEqual(n.principalRef, 'sb-a', 'o gatilho é do grupo que cruzou');
    // O gatilho é o TERCEIRO evento do grupo — o que cruzou —, não o primeiro.
    const doGrupo = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }).orderBy('occurredAt'));
    const terceiroDoGrupo = doGrupo.filter((e) => JSON.parse(e.normalized).principalRef === 'sb-a')[2];
    assert.strictEqual(achado.event_ID, terceiroDoGrupo.ID, 'o gatilho tem de ser o evento que CRUZOU o limiar');
    assert.strictEqual(achado.matrix_ID, matriz.ID);
    assert.strictEqual(achado.criticality, 'HIGH', 'criticidade efetiva do snapshot');
    assert.strictEqual(achado.status, 'NEW');
    assert.ok(achado.versionNo >= 1, 'aponta a versão publicada da regra');
    // O grupo que não cruzou não gera achado — e tem estado próprio.
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(estados.length, 2, 'dois grupos, dois estados');
    assert.deepStrictEqual(estados.map((e) => e.count).sort(), [1, 3]);
    assert.strictEqual(estados.filter((e) => e.fired).length, 1);
  });

  await check('TC-AGG-11: matriz mista — regra de evento continua com o veredito de sempre', async () => {
    const dest = 'agg-mista';
    await as((tx) => tx.run(INSERT.into(Sources).entries({ destinationName: dest, scanEveryMinutes: 60 })));
    const fonte = await as((tx) => tx.run(SELECT.one.from(Sources).where({ destinationName: dest })));
    // regra de EVENTO (árvore comum)
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'regra-evento-mista', definition: JSON.stringify({ when: { field: 'eventType', op: 'eq', value: 'user.created' } }),
      criticality: 'LOW', notify: false,
    })));
    const rEvento = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'regra-evento-mista' })));
    await call('publishRule', { rule: rEvento.ID });
    // regra de AGREGAÇÃO na MESMA matriz
    await as((tx) => tx.run(INSERT.into(Rules).entries({
      name: 'regra-agg-mista', definition: JSON.stringify(BURST()), criticality: 'HIGH', notify: false,
    })));
    const rAgg = await as((tx) => tx.run(SELECT.one.from(Rules).where({ name: 'regra-agg-mista' })));
    await call('publishRule', { rule: rAgg.ID });
    await as((tx) => tx.run(INSERT.into(RuleMatrices).entries({ name: 'matriz-mista' })));
    const matriz = await as((tx) => tx.run(SELECT.one.from(RuleMatrices).where({ name: 'matriz-mista' })));
    await as((tx) => tx.run(INSERT.into(MatrixRules).entries([
      { matrix_ID: matriz.ID, rule_ID: rEvento.ID, enabled: true, sortOrder: 1 },
      { matrix_ID: matriz.ID, rule_ID: rAgg.ID, enabled: true, sortOrder: 2 },
    ])));
    // Escopo por fonte, como no helper: esta matriz é montada à mão e, sem a
    // linha, ela avaliaria os eventos de TODOS os cenários seguintes (ADR-0024)
    // — sua regra de agregação dispararia junto e satisfaria asserções alheias.
    await as((tx) => tx.run(INSERT.into(srv.entities.MatrixSources).entries({ matrix_ID: matriz.ID, source_ID: fonte.ID })));
    await call('publishMatrix', { matrix: matriz.ID });
    await call('setMatrixActive', { matrix: matriz.ID, active: true });

    await semear(fonte.ID, [
      { minuto: 0, normalized: { eventType: 'user.created', actorId: 'joao' } },
      { minuto: 1, normalized: { eventType: 'user.created', actorId: 'maria' } },
      falha('sb-a', 2), falha('sb-a', 3),
    ]);
    await classificar(fonte.ID);
    const doEvento = await db.run(SELECT.from(FINDINGS).where({ rule_ID: rEvento.ID }));
    const daAgg = await db.run(SELECT.from(FINDINGS).where({ rule_ID: rAgg.ID }));
    assert.strictEqual(doEvento.length, 2, 'regra de evento gera 1 achado POR EVENTO, como sempre');
    assert.strictEqual(daAgg.length, 0, '2 falhas não cruzam o limiar de 3 — nenhum achado de agregação');
  });

  await check('TC-AGG-12: o fecho expurga janela MORTA e preserva janela VIVA (M-AGG-5)', async () => {
    const { fonte, regra, matriz } = await cenario('expurgo', BURST());
    await semear(fonte.ID, [falha('sb-viva', 0)]);
    await classificar(fonte.ID);
    const vivas = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(vivas.length, 1, 'a janela do evento recém-classificado está viva');

    // Estado INATIVO há muito tempo — mas de janela RECENTE. Os dois campos
    // precisam divergir: com `lastEventAt == windowStart` o caso passa tanto com
    // o critério certo (inatividade) quanto com o que F9 removeu (idade da
    // janela), e não fixa nada. Aqui a janela é de agora e só a inatividade
    // manda apagar — é a direção oposta à do TC-AGG-16.
    const inativoDesde = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    const janelaRecente = new Date(Math.floor(Date.now() / 600_000) * 600_000).toISOString();
    await db.run(INSERT.into(ESTADOS).entries({
      matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: janelaRecente,
      groupHash: 'f'.repeat(64), count: 7, fired: true, lastEventAt: inativoDesde,
    }));
    assert.strictEqual((await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }))).length, 2);

    await semear(fonte.ID, [falha('sb-viva', 1)]);
    await classificar(fonte.ID);
    const depois = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(depois.length, 1, 'o estado INATIVO tem de sumir no fecho, mesmo com janela recente');
    assert.strictEqual(depois[0].groupHash !== 'f'.repeat(64), true, 'sobrou o estado ERRADO');
    assert.strictEqual(depois[0].count, 2, 'a janela viva continua contando');
  });

  await check('TC-AGG-18: o expurgo alcança estado de matriz DESATIVADA — órfão não é imortal (M-AGG-10)', async () => {
    // A tabela é RETENTION_EXEMPT: se o fecho filtrasse pelas matrizes elegíveis
    // da fonte varrida, bastaria desativar a matriz para as linhas dela ficarem
    // fora do alcance de qualquer execução — e de qualquer faxina.
    const { regra, matriz } = await cenario('orfao', BURST());
    const inativoDesde = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    await db.run(INSERT.into(ESTADOS).entries({
      matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: inativoDesde,
      groupHash: 'e'.repeat(64), count: 9, fired: true, lastEventAt: inativoDesde,
    }));
    await call('setMatrixActive', { matrix: matriz.ID, active: false });
    assert.strictEqual((await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }))).length, 1);

    // Qualquer execução (de OUTRA fonte, inclusive) tem de varrer o órfão.
    const outra = await cenario('varredor', BURST());
    await semear(outra.fonte.ID, [falha('sb-x', 0)]);
    await classificar(outra.fonte.ID);
    const sobrou = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(sobrou.length, 0,
      'estado de matriz desativada não é alcançado por ninguém se o expurgo filtrar por matriz elegível');
  });

  await check('TC-AGG-13: dryRunRule simula a agregação SEM tocar o estado persistido', async () => {
    // O dry-run lê a base INTEIRA (é simulação global, não por fonte) — então a
    // fixture usa um tipo de evento exclusivo, senão contaria os grupos dos
    // cenários anteriores.
    const SO_DRYRUN = {
      when: { field: 'eventType', op: 'eq', value: 'dryrun.only' },
      aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 3 } },
    };
    const so = (principal, minuto) => ({ minuto, normalized: { eventType: 'dryrun.only', principalRef: principal } });
    const { fonte, regra } = await cenario('dryrun', SO_DRYRUN);
    await semear(fonte.ID, [so('sb-x', 0), so('sb-x', 1), so('sb-x', 2), so('sb-y', 3)]);
    const antes = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const r = await call('dryRunRule', { definition: JSON.stringify(SO_DRYRUN), maxEvents: 500 });
    const depois = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(r.matched, 1, `matched conta GRUPOS que cruzariam (veio ${r.matched})`);
    assert.ok(r.evaluated >= 4, `evaluated conta eventos lidos (veio ${r.evaluated})`);
    assert.strictEqual(r.sample.length, 1, 'a amostra traz o gatilho de cada grupo');
    assert.strictEqual(antes.length, depois.length, 'o dry-run NÃO pode criar estado');
    assert.strictEqual(depois.length, 0, 'nada foi classificado ainda — estado vazio');
    // E não gerou achado nenhum.
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 0);
  });

  // ── TC-AGG-14: o corte da base é REPRODUZÍVEL e VISÍVEL ───────────────────
  //
  // `.limit()` sem ordem entrega fatia arbitrária: o banco devolve o que quiser.
  // Para regra de AGREGAÇÃO isso subnotifica, porque o grupo só cruza o limiar
  // se estiver INTEIRO na amostra — medido no DEV, 667 eventos com
  // `maxEvents:500` deram `matched=0` e a base inteira deu `matched=1`.
  //
  // Duas propriedades, uma por caso: a ordem torna o corte REPRODUZÍVEL (e o faz
  // cair sobre os eventos mais antigos, não sobre quaisquer); e `truncated` o
  // torna VISÍVEL — sem ele, `matched: 0` sobre base cortada é indistinguível de
  // "a regra não casa nada", que é a leitura errada que o usuário faz.
  await check('TC-AGG-14a: o corte fica com os MAIS RECENTES — grupo antigo sai, grupo novo cruza', async () => {
    const SO = {
      when: { field: 'eventType', op: 'eq', value: 'corte.only' },
      aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 3 } },
    };
    const ev = (principal, minuto) => ({ minuto, normalized: { eventType: 'corte.only', principalRef: principal } });
    const { fonte } = await cenario('corte', SO);
    // Dois grupos completos e separados no tempo: o ANTIGO nos minutos 0-2, o
    // RECENTE nos minutos 100-102. Com `maxEvents: 3` só um deles cabe.
    await semear(fonte.ID, [ev('velho', 0), ev('velho', 1), ev('velho', 2)]);
    await semear(fonte.ID, [ev('novo', 100), ev('novo', 101), ev('novo', 102)]);

    const r = await call('dryRunRule', { definition: JSON.stringify(SO), maxEvents: 3 });
    assert.strictEqual(r.evaluated, 3, `a amostra devia ter exatamente 3 eventos (veio ${r.evaluated})`);
    assert.strictEqual(r.matched, 1, `o grupo RECENTE devia cruzar (veio matched=${r.matched})`);
    const gatilho = await db.run(SELECT.one.from(EVENTOS).where({ ID: r.sample[0].event }));
    assert.ok(/"principalRef":"novo"/.test(gatilho.normalized),
      `o corte trouxe o grupo errado — sem ORDER BY a fatia é arbitrária: ${gatilho.normalized}`);
  });

  await check('TC-AGG-14b: `truncated` distingue "não casa nada" de "não vi a base inteira"', async () => {
    const SO = {
      when: { field: 'eventType', op: 'eq', value: 'corte.only' },
      aggregate: { window: '10m', groupBy: ['principalRef'], metric: 'count', threshold: { op: 'gte', value: 3 } },
    };
    const cortado = await call('dryRunRule', { definition: JSON.stringify(SO), maxEvents: 2 });
    assert.strictEqual(cortado.truncated, true,
      'base cortada precisa vir marcada — senão `matched` é lido como total');
    const inteiro = await call('dryRunRule', { definition: JSON.stringify(SO), maxEvents: 5000 });
    assert.strictEqual(inteiro.truncated, false,
      'base inteira NÃO pode vir marcada como cortada — o aviso perderia o valor');
    assert.ok(inteiro.matched >= cortado.matched,
      `ver a base inteira não pode achar MENOS (inteiro=${inteiro.matched}, cortado=${cortado.matched})`);
  });

  // ═════════════════════════════════════════════════════════════════════════
  // Casos nascidos da REVISÃO ADVERSARIAL da entrega — cada um reproduz um
  // defeito real que os guards originais deixavam passar.
  // ═════════════════════════════════════════════════════════════════════════

  await check('TC-AGG-15: o limiar é decidido pelo total do BANCO, não pela parcela da execução (M-AGG-6)', async () => {
    // Duas EXECUÇÕES separadas contam parcelas da MESMA janela/grupo. Se a
    // decisão usasse um contador de memória carregado no início da execução,
    // cada uma enxergaria só a própria parcela (2 e 1) e o limiar de 3 nunca
    // seria alcançado — apesar de o banco somar 3. Falso negativo silencioso.
    const { fonte, regra } = await cenario('totalbanco', BURST());
    await semear(fonte.ID, [falha('sb-t', 0), falha('sb-t', 1)]);
    await classificar(fonte.ID);                       // execução 1: parcela 2
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 0, '2 eventos não cruzam gte 3');

    await semear(fonte.ID, [falha('sb-t', 2)]);
    const stats = await classificar(fonte.ID);          // execução 2: parcela 1
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(estado.count, 3, 'o banco tem de ter somado as duas parcelas');
    assert.strictEqual(achados.length, 1,
      'o 3º evento cruzou o limiar NO BANCO (2+1) — a decisão não pode olhar só a parcela desta execução');
    assert.ok((stats.aggregateFires ?? 0) >= 1, 'a execução tem de registrar o disparo');
  });

  await check('TC-AGG-16: evento ATRASADO (replay/backlog) conta e dispara UMA vez só (M-AGG-7)', async () => {
    // Eventos com occurredAt de dias atrás são caminho de primeira classe:
    // replay de arquivo e backlog de onboarding. Se o expurgo do fecho usasse a
    // idade da JANELA (relógio do processo) em vez da inatividade do ESTADO, a
    // linha criada nesta execução morreria no mesmo fecho: o contador voltaria
    // a zero e a MESMA janela alarmaria de novo a cada execução.
    const { fonte, regra } = await cenario('atrasado', BURST());
    // 3 dias atrás, ALINHADO ao início de uma janela de 10m: sem o alinhamento,
    // os 6 instantes (spread de 150s) caem ora numa janela, ora em duas,
    // conforme a hora em que a suíte roda — e o teste vira moeda.
    const antigo = Math.floor((Date.now() - 3 * 24 * 3600 * 1000) / 600_000) * 600_000;
    const evAntigo = (i) => ({
      source_ID: fonte.ID, nativeEventId: `agg-old-${i}`, payloadHash: `agg-oldh-${i}`,
      occurredAt: new Date(antigo + i * 30_000).toISOString(),   // mesma janela de 10m
      normalized: JSON.stringify({ eventType: 'authentication.failed', principalRef: 'sb-old' }),
    });
    await db.run(INSERT.into(EVENTOS).entries([evAntigo(1), evAntigo(2), evAntigo(3)]));
    const s1 = await classificar(fonte.ID);
    const estadosDepois = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(estadosDepois.length, 1,
      'o estado de uma janela ANTIGA mas ATIVA não pode ser expurgado no mesmo fecho que o criou');
    assert.strictEqual(estadosDepois[0].count, 3);
    assert.ok((s1.aggregateFires ?? 0) >= 1, 'a execução tem de registrar o disparo da janela antiga');

    // Mais eventos da MESMA janela antiga, execução seguinte: NÃO pode alarmar de novo.
    await db.run(INSERT.into(EVENTOS).entries([evAntigo(4), evAntigo(5), evAntigo(6)]));
    await classificar(fonte.ID);
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    // (aggregateFires é da execução inteira; o que importa é o total de achados DESTA regra)
    assert.strictEqual(achados.length, 1, `esperava 1 achado no total, veio ${achados.length}`);
    assert.strictEqual((await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID })))[0].count, 6);
  });

  await check('TC-AGG-17: achado que falha DESFAZ o disparo — a janela não fica queimada (M-AGG-8)', async () => {
    // Marcar `fired` antes de o achado existir é necessário (é a arbitragem),
    // mas sem compensação uma falha na gravação do achado deixaria a janela
    // marcada como alarmada sem nunca ter alarmado: nenhuma execução futura
    // conseguiria emitir o achado.
    const { fonte, regra } = await cenario('compensa', BURST());
    await semear(fonte.ID, [falha('sb-c', 0), falha('sb-c', 1), falha('sb-c', 2)]);

    let jaFalhou = false;
    const dbQueFalhaNoAchado = {
      ...db,
      run: async (q, ...rest) => {
        const alvo = JSON.stringify(q?.INSERT?.into ?? '');
        if (!jaFalhou && alvo.includes('Findings')) {
          jaFalhou = true;
          const err = new Error('falha transitória do banco ao gravar o achado');
          err.code = 'SQLITE_BUSY';
          throw err;
        }
        return db.run(q, ...rest);
      },
    };
    await assert.rejects(
      classifier.classifyPending(dbQueFalhaNoAchado, { cds, sourceId: fonte.ID, logger: silencioso }),
      /falha transitória/,
    );
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(estado.fired, false,
      'o disparo tem de ser DESFEITO quando o achado não é gravado — senão a janela fica queimada para sempre');

    // A execução seguinte (sem a falha) consegue emitir o achado.
    const stats = await classificar(fonte.ID);
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(achados.length, 1, 'depois da compensação, o achado tem de sair');
    assert.ok((stats.aggregateFires ?? 0) >= 1);
    assert.strictEqual((await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID })))[0].count, 3,
      'o contador tem de registrar 3 eventos reais — a tentativa que falhou não pode ter contado duas vezes');
  });

  await check('TC-EXA-3: falha no achado NÃO desfaz a contagem — a retomada emite com `eq` (M-EXA-2)', async () => {
    // O evento-gatilho continua PENDENTE quando a gravação do achado falha (a
    // marca de classificado só vem depois). A contagem NÃO se desfaz: o evento
    // contou de fato, e o livro impede que ele conte de novo na retomada. Com
    // `eq 3`, decidir pelo contador materializado (que a compensação antiga
    // teria decrementado) levaria a janela a nunca mais alarmar.
    const { fonte, regra } = await cenario('compensa-eq', BURST({ threshold: { op: 'eq', value: 3 } }));
    await semear(fonte.ID, [falha('sb-eq', 0), falha('sb-eq', 1), falha('sb-eq', 2)]);

    let jaFalhou = false;
    const dbQueFalhaNoAchado = {
      ...db,
      run: async (q, ...rest) => {
        if (!jaFalhou && JSON.stringify(q?.INSERT?.into ?? '').includes('Findings')) {
          jaFalhou = true;
          const err = new Error('falha transitória do banco ao gravar o achado');
          err.code = 'SQLITE_BUSY';
          throw err;
        }
        return db.run(q, ...rest);
      },
    };
    await assert.rejects(
      classifier.classifyPending(dbQueFalhaNoAchado, { cds, sourceId: fonte.ID, logger: silencioso }),
      /falha transitória/,
    );
    const [depoisDaFalha] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const livroDepoisDaFalha = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(depoisDaFalha.fired, false, 'o disparo tem de ser desfeito — é a única reversão do desenho');
    assert.strictEqual(livroDepoisDaFalha.length, 3,
      'a contribuição NÃO se desfaz: os 3 eventos contaram de fato, e o livro registra isso');

    await classificar(fonte.ID);
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 3, `o livro tem de bater com os 3 eventos reais, veio ${livro.length}`);
    assert.strictEqual(achados.length, 1,
      'a retomada emite o achado: a reapresentação do gatilho não reconta (unicidade) e a travessia ainda encontra o limiar cruzado');
  });

  await check('TC-EXA-3b: retomada com o total JÁ ALÉM do alvo ainda emite — travessia, não igualdade (M-EXA-7)', async () => {
    // A janela cruzou `eq 3` e seguiu recebendo eventos (livro em 4). O achado
    // se perde e o disparo é reposto. A reapresentação encontra o total em 4:
    // com igualdade estrita, `4 === 3` é falso e a janela fica MUDA para
    // sempre; com travessia, o livro provou ter PASSADO pelo 3 e o achado sai.
    const { fonte, regra } = await cenario('travessia-eq', BURST({ threshold: { op: 'eq', value: 3 } }));
    await semear(fonte.ID, [falha('sb-tv', 0), falha('sb-tv', 1), falha('sb-tv', 2), falha('sb-tv', 3)]);
    await classificar(fonte.ID);
    const livroInicial = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(livroInicial.length, 4, 'os 4 eventos contaram (o 4º entrou com a janela já disparada)');
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 1);

    // Disparo interrompido DEPOIS de o total passar do alvo: achado sumiu,
    // `fired` reposto, e o último evento volta a pendente.
    await db.run(DELETE.from(FINDINGS).where({ rule_ID: regra.ID }));
    await db.run(UPDATE(ESTADOS).set({ fired: false }).where({ rule_ID: regra.ID }));
    const doGrupo = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }).orderBy('nativeEventId'));
    await db.run(UPDATE(EVENTOS).set({ classifiedAt: null }).where({ ID: doGrupo[doGrupo.length - 1].ID }));

    await classificar(fonte.ID);
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 4, 'a reapresentação não reconta');
    assert.strictEqual(achados.length, 1,
      `com \`eq 3\` e total 4, só a TRAVESSIA emite — igualdade estrita deixaria a janela muda (veio ${achados.length})`);
  });

  await check('TC-EXA-2b: contador materializado INFLADO não decide — quem decide é o livro (M-EXA-2)', async () => {
    // O contador do estado é derivado e pode divergir: linha legada de antes do
    // livro, resíduo de migração, qualquer escritor futuro. O livro é o fato.
    // Aqui o display nasce em 5 sem uma única contribuição — decidir por ele
    // faria a regra alarmar com UM evento real.
    const { fonte, regra, matriz } = await cenario('display-inflado', BURST());
    const janela = new Date(Math.floor(BASE / 600_000) * 600_000).toISOString();
    const { chaveDoGrupo } = require('../../srv/lib/aggregate-matcher.js');
    await db.run(INSERT.into(ESTADOS).entries({
      matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: janela,
      groupHash: chaveDoGrupo({ eventType: 'authentication.failed', principalRef: 'sb-inf' }, ['principalRef']),
      count: 5, fired: false, lastEventAt: new Date().toISOString(),
    }));

    await semear(fonte.ID, [falha('sb-inf', 0)]);
    await classificar(fonte.ID);

    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 1, 'um evento real = uma contribuição');
    assert.strictEqual(achados.length, 0,
      `1 evento real não cruza gte 3 — decidir pelo display (5+1) seria alarme falso (veio ${achados.length} achado[s])`);
  });

  await check('TC-EXA-4: apresentação DUPLICADA ainda reavalia o limiar (M-EXA-4)', async () => {
    // "Já contou" não pode virar `continue`: a reapresentação de um evento que
    // já contribuiu pode ser exatamente a retomada de um disparo interrompido.
    const { fonte, regra } = await cenario('duplicata', BURST());
    await semear(fonte.ID, [falha('sb-dup', 0), falha('sb-dup', 1), falha('sb-dup', 2)]);
    await classificar(fonte.ID);
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 1);

    // Estado de "disparo interrompido": achado sumiu, `fired` reposto, gatilho
    // volta a pendente — o livro continua com as 3 contribuições.
    await db.run(DELETE.from(FINDINGS).where({ rule_ID: regra.ID }));
    await db.run(UPDATE(ESTADOS).set({ fired: false }).where({ rule_ID: regra.ID }));
    const doGrupo = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }).orderBy('nativeEventId'));
    await db.run(UPDATE(EVENTOS).set({ classifiedAt: null }).where({ ID: doGrupo[doGrupo.length - 1].ID }));

    await classificar(fonte.ID);
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 3, 'a duplicata não pode inflar o livro');
    assert.strictEqual(achados.length, 1, 'a duplicata TEM de reavaliar o limiar e retomar o disparo');
  });

  await check('TC-AGG-20: distinctCount SOMA sob concorrência — o conjunto não é sobrescrito (M-AGG-11)', async () => {
    // O ramo `count` incrementa dentro do banco (`+=`), então corrida soma
    // sozinha. O de distintos é read-modify-write: reescrever o conjunto lido
    // apagaria o que a execução vizinha gravou no intervalo (lost update), e a
    // releitura mediria o próprio estrago. Aqui a "outra execução" grava
    // exatamente entre a leitura e a escrita.
    const DISTINTA = {
      when: { field: 'eventType', op: 'eq', value: 'access.revoked' },
      aggregate: {
        window: '10m', groupBy: ['actorId'], metric: 'distinctCount',
        distinctField: 'targetUserId', threshold: { op: 'gte', value: 3 },
      },
    };
    const { fonte, regra, matriz } = await cenario('distinta', DISTINTA);
    const revoga = (alvo, minuto) => ({ minuto, normalized: { eventType: 'access.revoked', actorId: 'chefe', targetUserId: alvo } });
    await semear(fonte.ID, [revoga('u1', 0)]);
    await classificar(fonte.ID);
    const [inicial] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(JSON.parse(inicial.distinctJson).length, 1, 'o 1º valor entrou');

    // 2º evento, com uma execução CONCORRENTE gravando {u1,u2,u3} entre a
    // leitura da linha e a escrita do conjunto.
    await semear(fonte.ID, [revoga('u9', 1)]);
    let injetou = false;
    const dbComVizinha = {
      ...db,
      run: async (q, ...rest) => {
        const r = await db.run(q, ...rest);
        const lendoEstado = q?.SELECT?.from?.ref?.[0]?.id === ESTADOS || JSON.stringify(q?.SELECT?.from ?? '').includes('AggregateStates');
        if (!injetou && lendoEstado && r && !Array.isArray(r)) {
          injetou = true;
          // Escritor REAL: move `distinctJson` E `count` — `count` é o token do
          // compare-and-swap (NCLOB não se compara no HANA, pitfalls §3.1b), e
          // todo caminho que escreve o conjunto o move junto. Injetar só o LOB
          // emularia um escritor que não existe, e o caso mediria ficção.
          await db.run(UPDATE(ESTADOS)
            .set({ distinctJson: JSON.stringify(['"u1"', '"u2"', '"u3"']), count: 3 })
            .where({ matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: inicial.windowStart, groupHash: inicial.groupHash }));
        }
        return r;
      },
    };
    await classifier.classifyPending(dbComVizinha, { cds, sourceId: fonte.ID, logger: silencioso });

    const [final] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const valores = new Set(JSON.parse(final.distinctJson));
    assert.strictEqual(injetou, true, 'a execução vizinha precisa ter escrito para o caso significar algo');
    assert.ok(valores.has('"u2"') && valores.has('"u3"'),
      `os valores da execução vizinha não podem sumir — conjunto final: ${final.distinctJson}`);
    assert.ok(valores.has('"u9"'), 'o valor desta execução tem de estar no conjunto');
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(achados.length, 1,
      'com 4 valores distintos o limiar gte 3 cruza — se a sobrescrita tivesse apagado u2/u3, o achado não sairia');
  });

  // ═════════════════════════════════════════════════════════════════════════
  // Bateria TC-EXA — contagem exactly-once pelo livro (ADR-0036).
  // ═════════════════════════════════════════════════════════════════════════

  await check('TC-EXA-1: o livro é a evidência do achado — lista os eventos exatos do total (M-EXA-1)', async () => {
    const { fonte, regra, matriz } = await cenario('evidencia', BURST());
    await semear(fonte.ID, [falha('sb-ev', 0), falha('sb-ev', 1), falha('sb-ev', 2)]);
    await classificar(fonte.ID);

    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const eventosDaFonte = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }));
    assert.strictEqual(achados.length, 1);
    assert.strictEqual(livro.length, 3, 'uma contribuição por evento material');
    assert.strictEqual(livro.every((c) => c.matrix_ID === matriz.ID), true, 'a contribuição é POR MATRIZ');
    const idsLivro = new Set(livro.map((c) => c.event_ID));
    assert.strictEqual(eventosDaFonte.every((e) => idsLivro.has(e.ID)), true,
      'o livro tem de listar exatamente os eventos que compuseram o total');
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(estado.count, 3, 'o contador materializado acompanha (display)');
  });

  await check('TC-EXA-2: duas execuções sobre os MESMOS pendentes não inflam o total (M-EXA-1)', async () => {
    // O SELECT de pendentes não reserva nada: em produção duas execuções
    // sobrepostas leem os mesmos eventos. Aqui a 1ª execução roda com a marca
    // de classificado ENGOLIDA — os eventos continuam pendentes e a 2ª os
    // reprocessa, exatamente como a concorrência real faria.
    const { fonte, regra } = await cenario('dupla-contagem', BURST());
    await semear(fonte.ID, [falha('sb-2x', 0), falha('sb-2x', 1)]);

    const dbSemMarcar = {
      ...db,
      run: async (q, ...rest) => {
        const marcaDeClassificado = q?.UPDATE?.entity
          && JSON.stringify(q.UPDATE.entity).includes('Events')
          && JSON.stringify(q?.UPDATE?.data ?? q?.UPDATE?.with ?? {}).includes('classifiedAt');
        if (marcaDeClassificado) return { changes: 1 };   // engolida: evento segue pendente
        return db.run(q, ...rest);
      },
    };
    await classifier.classifyPending(dbSemMarcar, { cds, sourceId: fonte.ID, logger: silencioso });
    await classificar(fonte.ID);                          // 2ª execução vê os mesmos eventos

    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const achados = await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 2, `2 eventos reais = 2 contribuições, veio ${livro.length}`);
    assert.strictEqual(estado.count, 2, `o display não pode dobrar, veio ${estado.count}`);
    assert.strictEqual(achados.length, 0, '2 eventos não cruzam gte 3 — inflar o total viraria alarme falso');
  });

  await check('TC-EXA-5: reapresentação de evento com a janela VIVA não reconta', async () => {
    const { fonte, regra } = await cenario('reapresenta', BURST());
    await semear(fonte.ID, [falha('sb-re', 0), falha('sb-re', 1)]);
    await classificar(fonte.ID);
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 2);

    // O mesmo evento volta a pendente (replay de arquivo re-insere com o ID original).
    const [ev] = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }));
    await db.run(UPDATE(EVENTOS).set({ classifiedAt: null }).where({ ID: ev.ID }));
    await classificar(fonte.ID);

    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 2, 'o livro responde "já contou" — o total não se move');
    assert.strictEqual(estado.count, 2, 'o display também não se move');
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 0);
  });

  await check('TC-EXA-6: depois do expurgo, o replay recomeça do ZERO (M-EXA-3)', async () => {
    // Livro que sobrevivesse ao estado responderia "já contou" para uma
    // contagem que recomeçou — a janela ficaria muda para sempre.
    const { fonte, regra } = await cenario('pos-expurgo', BURST());
    await semear(fonte.ID, [falha('sb-px', 0), falha('sb-px', 1)]);
    await classificar(fonte.ID);
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 2);

    // Expurgo real: estado inativo + fecho de uma execução qualquer.
    await db.run(UPDATE(ESTADOS).set({ lastEventAt: new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString() })
      .where({ rule_ID: regra.ID }));
    const outra = await cenario('pos-expurgo-varredor', BURST());
    await semear(outra.fonte.ID, [falha('sb-vv', 0)]);
    await classificar(outra.fonte.ID);
    assert.strictEqual((await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }))).length, 0, 'estado expurgado');
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 0,
      'o livro morre COM o estado — senão a janela que recomeça fica muda');

    // Replay do mesmo evento (ID original) depois do expurgo.
    const [ev] = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }));
    await db.run(UPDATE(EVENTOS).set({ classifiedAt: null }).where({ ID: ev.ID }));
    await classificar(fonte.ID);
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 1, 'a contagem recomeça do zero');
    assert.strictEqual(estado.count, 1);
  });

  await check('TC-EXA-7: o fecho não deixa órfão em nenhuma direção (M-EXA-3)', async () => {
    const { fonte, regra, matriz } = await cenario('sem-orfao', BURST());
    await semear(fonte.ID, [falha('sb-so', 0), falha('sb-so', 1)]);
    await classificar(fonte.ID);

    // Órfã plantada: contribuição de uma chave que nunca teve estado (resíduo
    // de crash entre as fases de um fecho anterior).
    await db.run(INSERT.into(LIVRO).entries({
      matrix_ID: matriz.ID, rule_ID: regra.ID, event_ID: cds.utils.uuid(),
      windowStart: new Date(Date.parse('2020-01-01T00:00:00Z')).toISOString(),
      groupHash: '9'.repeat(64), recordedAt: new Date(Date.parse('2020-01-01T00:00:00Z')).toISOString(),
    }));
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 3);

    // A varredura de órfãos é a autocura de crash e roda quando alguma janela
    // MORRE — órfão só nasce da morte de um estado, e varrer o livro inteiro em
    // toda execução custaria caro em tenant com volume. Aqui um estado inativo
    // dá o gatilho; sem ele, a órfã espera a próxima janela morrer (garantia
    // eventual, declarada no ponto do código).
    const inativo = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    await db.run(INSERT.into(ESTADOS).entries({
      matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: inativo,
      groupHash: '7'.repeat(64), count: 1, fired: false, lastEventAt: inativo,
    }));

    await semear(fonte.ID, [falha('sb-so', 2)]);
    await classificar(fonte.ID);

    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 3, 'a órfã plantada sai na varredura; as 3 contribuições reais ficam');
    assert.strictEqual(livro.some((c) => c.groupHash === '9'.repeat(64)), false, 'a órfã tem de ter sumido');
    assert.strictEqual((await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }))).length, 1, 'a janela viva fica');
  });

  await check('TC-EXA-7b: revive concorrente ENTRE as fases do fecho sobrevive (M-EXA-9)', async () => {
    // O fecho corre em paralelo com outras execuções. Uma delas pode recriar a
    // chave entre a fase do estado e a do livro: a re-qualificação por
    // recordedAt é o que impede o fecho de atropelar a contribuição nova.
    const { fonte, regra } = await cenario('revive', BURST());
    await semear(fonte.ID, [falha('sb-rv', 0)]);
    await classificar(fonte.ID);
    // Deixa o estado INATIVO para que o próximo fecho o mate.
    const morto = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    await db.run(UPDATE(ESTADOS).set({ lastEventAt: morto }).where({ rule_ID: regra.ID }));
    const [alvo] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));

    let reviveu = false;
    const dbQueRevive = {
      ...db,
      run: async (q, ...rest) => {
        const r = await db.run(q, ...rest);
        const apagouEstado = q?.DELETE?.from && JSON.stringify(q.DELETE.from).includes('AggregateStates');
        if (apagouEstado && !reviveu) {
          reviveu = true;
          const futuro = new Date(Date.now() + 60_000).toISOString();
          await db.run(INSERT.into(ESTADOS).entries({
            matrix_ID: alvo.matrix_ID, rule_ID: alvo.rule_ID, windowStart: alvo.windowStart,
            groupHash: alvo.groupHash, count: 1, fired: false, lastEventAt: futuro,
          }));
          await db.run(INSERT.into(LIVRO).entries({
            matrix_ID: alvo.matrix_ID, rule_ID: alvo.rule_ID, event_ID: cds.utils.uuid(),
            windowStart: alvo.windowStart, groupHash: alvo.groupHash, recordedAt: futuro,
          }));
        }
        return r;
      },
    };
    await classifier.classifyPending(dbQueRevive, { cds, sourceId: fonte.ID, logger: silencioso });

    assert.strictEqual(reviveu, true, 'o revive precisa ter acontecido para o caso significar algo');
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(estados.length, 1, 'o estado revivido sobrevive ao fecho');
    assert.strictEqual(livro.length, 1, 'a contribuição do revive sobrevive — recordedAt é mais novo que o início do fecho');
  });

  await check('TC-EXA-7c: revive de execução que COMEÇOU ANTES do purgador também sobrevive (M-EXA-11)', async () => {
    // O sentido perigoso da fronteira, que o TC-EXA-7b não cobria: a execução
    // que revive a janela pode ter COMEÇADO antes do purgador e gravar depois.
    // Se o carimbo da contribuição fosse o relógio congelado no início da
    // execução, ela nasceria "velha" e o fecho a apagaria — deixando estado
    // vivo com livro VAZIO, que é falso negativo e recontagem ao mesmo tempo.
    // Por isso `recordedAt` é medido no instante da ESCRITA.
    const { fonte, regra } = await cenario('revive-antigo', BURST());
    await semear(fonte.ID, [falha('sb-ra', 0)]);
    await classificar(fonte.ID);
    // Janela dada como morta e livro já expurgado — a "era velha".
    const morto = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    await db.run(UPDATE(ESTADOS).set({ lastEventAt: morto }).where({ rule_ID: regra.ID }));
    await db.run(DELETE.from(LIVRO).where({ rule_ID: regra.ID }));

    let reviveu = false;
    const dbQueRevive = {
      ...db,
      run: async (q, ...rest) => {
        const r = await db.run(q, ...rest);
        const apagouEstado = q?.DELETE?.from && JSON.stringify(q.DELETE.from).includes('AggregateStates');
        if (apagouEstado && !reviveu) {
          reviveu = true;
          // O evento tardio chega AGORA, entre as fases: quem o processa é o
          // job "velho", não o purgador (semear antes faria o purgador
          // consumi-lo e a contribuição medida seria dele — o caso mediria
          // a fronteira errada e nenhuma mutação o derrubaria).
          await semear(fonte.ID, [falha('sb-ra', 1)]);
          // O REVIVE é o classifier REAL de um job que começou 60 s ANTES do
          // purgador (é o que os call sites passam: now = início do job).
          // Roda sobre o `db` cru — não reentra neste wrapper.
          await classifier.classifyPending(db, {
            cds, sourceId: fonte.ID, logger: silencioso, now: Date.now() - 60_000,
          });
        }
        return r;
      },
    };
    await classifier.classifyPending(dbQueRevive, { cds, sourceId: fonte.ID, logger: silencioso });

    assert.strictEqual(reviveu, true, 'o revive precisa ter acontecido para o caso significar algo');
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(estados.length, 1, 'o estado revivido sobrevive (lastEventAt fresco)');
    assert.strictEqual(livro.length, 1,
      'a contribuição do revive TEM de sobreviver: estado vivo com livro vazio é falso negativo e recontagem ao mesmo tempo');
  });

  await check('TC-EXA-7d: revive na janela da VARREDURA DE ÓRFÃOS não perde o livro (M-EXA-12)', async () => {
    // TC-EXA-7b/7c injetam o revive no DELETE de estados — a FASE 1. Esta é a
    // OUTRA janela: entre a leitura das chaves da fase 3 e o DELETE dela. Com a
    // leitura dos estados vindo ANTES da do livro, um revive aqui era julgado
    // por foto obsoleta e tinha o livro inteiro apagado — deixando o contador
    // materializado exibindo a rajada e nenhum alarme saindo.
    const { fonte, regra, matriz } = await cenario('revive-varredura', BURST());
    const janela = new Date(Math.floor(BASE / 600_000) * 600_000).toISOString();
    const { chaveDoGrupo } = require('../../srv/lib/aggregate-matcher.js');
    const grupo = chaveDoGrupo({ eventType: 'authentication.failed', principalRef: 'sb-vr' }, ['principalRef']);
    // Gatilho da varredura: uma janela precisa MORRER nesta execução, senão a
    // fase 3 nem roda (ela só é acionada quando há morte de estado).
    const inativo = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    await db.run(INSERT.into(ESTADOS).entries({
      matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: inativo,
      groupHash: '6'.repeat(64), count: 1, fired: false, lastEventAt: inativo,
    }));

    let reviveu = false;
    const dbQueRevive = {
      ...db,
      run: async (q, ...rest) => {
        const r = await db.run(q, ...rest);
        // A leitura de chaves da fase 3: SELECT em AggregateStates com as 4
        // colunas de chave e SEM where (a da fase 1 tem where).
        const leituraDaVarredura = q?.SELECT?.from
          && JSON.stringify(q.SELECT.from).includes('AggregateStates')
          && !q.SELECT.where
          && Array.isArray(q.SELECT.columns) && q.SELECT.columns.length === 4;
        if (leituraDaVarredura && !reviveu) {
          reviveu = true;
          // Revive: estado + contribuição nascem AGORA, depois da leitura.
          await db.run(INSERT.into(ESTADOS).entries({
            matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: janela,
            groupHash: grupo, count: 1, fired: false, lastEventAt: new Date().toISOString(),
          }));
          await db.run(INSERT.into(LIVRO).entries({
            matrix_ID: matriz.ID, rule_ID: regra.ID, event_ID: cds.utils.uuid(),
            windowStart: janela, groupHash: grupo, recordedAt: new Date().toISOString(),
          }));
        }
        return r;
      },
    };
    await classifier.classifyPending(dbQueRevive, { cds, sourceId: fonte.ID, logger: silencioso });

    assert.strictEqual(reviveu, true, 'o revive precisa ter acontecido para o caso significar algo');
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(estados.length, 1, 'o estado revivido continua lá');
    assert.strictEqual(livro.length, 1,
      'a contribuição do revive TEM de sobreviver à varredura de órfãos — apagá-la é falso negativo silencioso');
  });

  await check('TC-EXA-7e: chave revivida ANTES do DELETE mantém o seu livro (M-EXA-13)', async () => {
    // A lista de chaves mortas é uma FOTO. Quem reviver a chave entre a leitura
    // e o DELETE sobrevive à fase 1 — o predicado re-qualificado deixa de casar.
    // Se a fase 2 iterasse a foto, apagaria o livro de quem sobreviveu: estado
    // vivo com livro vazio. Quem diz o que morreu de fato é o banco, pelo
    // número de linhas afetadas de CADA chave.
    const { fonte, regra } = await cenario('foto-obsoleta', BURST());
    await semear(fonte.ID, [falha('sb-fo', 0), falha('sb-fo', 1)]);
    await classificar(fonte.ID);
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 2);

    // A janela entra no fecho como candidata a morta...
    const morto = new Date(Date.now() - (1440 + 60 + 30) * 60_000).toISOString();
    await db.run(UPDATE(ESTADOS).set({ lastEventAt: morto }).where({ rule_ID: regra.ID }));

    // ...mas alguém a revive entre a LEITURA das candidatas e o DELETE.
    let reviveu = false;
    const dbQueRevive = {
      ...db,
      run: async (q, ...rest) => {
        const r = await db.run(q, ...rest);
        const leuCandidatas = q?.SELECT?.from
          && JSON.stringify(q.SELECT.from).includes('AggregateStates')
          && q.SELECT.where
          && JSON.stringify(q.SELECT.where).includes('lastEventAt');
        if (leuCandidatas && !reviveu) {
          reviveu = true;
          await db.run(UPDATE(ESTADOS)
            .set({ lastEventAt: new Date().toISOString() })
            .where({ rule_ID: regra.ID }));
        }
        return r;
      },
    };
    await classifier.classifyPending(dbQueRevive, { cds, sourceId: fonte.ID, logger: silencioso });

    assert.strictEqual(reviveu, true, 'o revive precisa ter acontecido para o caso significar algo');
    const estados = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(estados.length, 1, 'o estado revivido sobrevive à fase 1 (re-qualificada)');
    assert.strictEqual(livro.length, 2,
      'e o LIVRO dele também: apagar a contagem de quem sobreviveu é o mesmo falso negativo, por outra porta');
  });

  await check('TC-EXA-9: distinctCount — reapresentação é idempotente e o livro guarda a evidência', async () => {
    const DISTINTA = {
      when: { field: 'eventType', op: 'eq', value: 'access.revoked' },
      aggregate: {
        window: '10m', groupBy: ['actorId'], metric: 'distinctCount',
        distinctField: 'targetUserId', threshold: { op: 'gte', value: 3 },
      },
    };
    const { fonte, regra } = await cenario('distinta-idem', DISTINTA);
    const revoga = (alvo, minuto) => ({ minuto, normalized: { eventType: 'access.revoked', actorId: 'chefe', targetUserId: alvo } });
    await semear(fonte.ID, [revoga('u1', 0), revoga('u2', 1)]);
    await classificar(fonte.ID);
    const [antes] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(JSON.parse(antes.distinctJson).length, 2);
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 2,
      'o livro registra os eventos do grupo também na métrica de distintos');

    const [ev] = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }));
    await db.run(UPDATE(EVENTOS).set({ classifiedAt: null }).where({ ID: ev.ID }));
    await classificar(fonte.ID);
    const [depois] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(JSON.parse(depois.distinctJson).length, 2, 'reaplicar o mesmo valor não muda o conjunto');
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 2,
      'nem duplica o livro');
  });

  await check('TC-EXA-4b: retomada vale para distinctCount — `repetido` não engole o disparo (M-EXA-8)', async () => {
    const DISTINTA = {
      when: { field: 'eventType', op: 'eq', value: 'access.revoked' },
      aggregate: {
        window: '10m', groupBy: ['actorId'], metric: 'distinctCount',
        distinctField: 'targetUserId', threshold: { op: 'eq', value: 3 },
      },
    };
    const { fonte, regra } = await cenario('distinta-retoma', DISTINTA);
    const revoga = (alvo, minuto) => ({ minuto, normalized: { eventType: 'access.revoked', actorId: 'gestor', targetUserId: alvo } });
    await semear(fonte.ID, [revoga('d1', 0), revoga('d2', 1), revoga('d3', 2)]);
    await classificar(fonte.ID);
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 1);

    // Disparo interrompido: achado sumiu, `fired` reposto, gatilho volta pendente.
    // O valor dele JÁ está no conjunto — o veredito do CAS será `repetido`.
    await db.run(DELETE.from(FINDINGS).where({ rule_ID: regra.ID }));
    await db.run(UPDATE(ESTADOS).set({ fired: false }).where({ rule_ID: regra.ID }));
    const doGrupo = await db.run(SELECT.from(EVENTOS).where({ source_ID: fonte.ID }).orderBy('nativeEventId'));
    await db.run(UPDATE(EVENTOS).set({ classifiedAt: null }).where({ ID: doGrupo[doGrupo.length - 1].ID }));

    await classificar(fonte.ID);
    const [estado] = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(JSON.parse(estado.distinctJson).length, 3, 'o conjunto não muda na reapresentação');
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 1,
      'o veredito `repetido` NÃO pode pular a decisão — é a retomada do disparo');
  });

  await check('TC-EXA-8: lease NUNCA bloqueia a classificação — fora do HANA, degrada em silêncio (P6)', async () => {
    // O lease é otimização (ADR-0036 r.3), e o smoke da ETAPA 0 mediu que abrir
    // transação própria dentro da transação do job TRAVA em SQLite. O contrato
    // que ESTE caso guarda é o da degradação: fora do HANA nenhuma linha de
    // lease é criada, a classificação corre normalmente e nada é pulado. O
    // comportamento do lease ADQUIRIDO (skip, expiry, fencing) só é observável
    // em HANA e vive na cadeia §5.3 do PLAN, elo 6 — declarado, não fingido.
    const LEASES = 'mav.context.ClassifyLeases';
    const { fonte, regra } = await cenario('lease-degrada', BURST());
    await semear(fonte.ID, [falha('sb-ls', 0), falha('sb-ls', 1), falha('sb-ls', 2)]);

    const stats = await classificar(fonte.ID, { tenant: 'tenant-qualquer' });

    assert.strictEqual(stats.skippedByLease, undefined, 'sem lease adquirível, NÃO se pula a fonte');
    assert.strictEqual(stats.scanned, 3, 'os 3 eventos foram classificados normalmente');
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 1,
      'a detecção acontece igual — a exatidão vem do livro, não do lease');
    assert.strictEqual((await db.run(SELECT.from(LEASES))).length, 0,
      'fora do HANA nem se tenta o claim: nenhuma linha de lease é criada');
  });

  await check('TC-EXA-10: migração — o one-shot limpa só a janela NÃO disparada', async () => {
    // No upgrade, toda janela viva tem contador sem livro. Decidir por um livro
    // vazio emudeceria a janela em voo; o one-shot a faz recomeçar do zero
    // (mesma semântica do recomeço pós-expurgo) e preserva as já disparadas,
    // que seguem suprimindo re-alarme.
    const { fonte, regra, matriz } = await cenario('migracao', BURST());
    const agora = new Date().toISOString();
    const janela = new Date(Math.floor(Date.now() / 600_000) * 600_000).toISOString();
    await db.run(INSERT.into(ESTADOS).entries([
      { matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: janela, groupHash: 'a'.repeat(64), count: 2, fired: false, lastEventAt: agora },
      { matrix_ID: matriz.ID, rule_ID: regra.ID, windowStart: janela, groupHash: 'b'.repeat(64), count: 7, fired: true, lastEventAt: agora },
    ]));
    assert.strictEqual((await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }))).length, 0, 'estado legado não tem livro');

    // O one-shot da migração (PLAN §3.7).
    await db.run(DELETE.from(ESTADOS).where({ fired: false }));

    const sobraram = await db.run(SELECT.from(ESTADOS).where({ rule_ID: regra.ID }));
    assert.strictEqual(sobraram.length, 1, 'a não-disparada sai, a disparada fica');
    assert.strictEqual(sobraram[0].fired, true);
    assert.strictEqual(sobraram[0].count, 7, 'o contador da disparada fica como display histórico');

    // E a janela que recomeça conta limpa, pelo livro.
    await semear(fonte.ID, [falha('sb-mg', 0), falha('sb-mg', 1), falha('sb-mg', 2)]);
    await classificar(fonte.ID);
    const livro = await db.run(SELECT.from(LIVRO).where({ rule_ID: regra.ID }));
    assert.strictEqual(livro.length, 3, 'a contagem pós-migração é do livro, do zero');
    assert.strictEqual((await db.run(SELECT.from(FINDINGS).where({ rule_ID: regra.ID }))).length, 1);
  });

  say(`\n${passed} ok, ${failures} fail`);
  say(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures ? 1 : 0);
})().catch((e) => { say(`FAIL (fatal): ${e.stack || e.message}`); process.exit(1); });
