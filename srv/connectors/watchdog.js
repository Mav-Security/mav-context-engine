'use strict';

/**
 * watchdog.js — POLÍTICA `silence-watchdog` (ADR-0016): fonte `enabled` que
 * não produziu nenhum evento NÃO-SINTÉTICO dentro da janela de silêncio ganha
 * 1 evento canônico `source.silent` por janela, direto em `Events`, e é
 * classificada na hora.
 *
 * Por que ausência de EVENTOS e não watermark parado (PLAN §3.1): scan que
 * varre e não acha nada avança o watermark normalmente (`scan.js`, fecho do
 * executor) — origem muda (auditoria desligada no emissor) é invisível para
 * watermark e para a fila. As duas causas que este watchdog alcança:
 *   (1) origem muda   — scans verdes, 0 registros, watermark avançando;
 *   (2) cadeia quebrada — credencial/destination morta, nenhum scan completa.
 *
 * Por que EVENTO e não Finding direto (PLAN §3.2): o alarme é governado pela
 * matriz (ADR-0024) — o cliente ativa/desativa a REGRA do pack, sem flag novo
 * —, e supressão, cooldown, digest e o contrato anti-falso-SENT (L1) vêm de
 * graça do caminho normal da F5.
 *
 * NÃO é leitor: `readers.js` fica intacto e o ADR-0028 (estado/heartbeat)
 * segue Proposta, sem consumidor — este watchdog não toca sistema nenhum do
 * cliente (ADR-0029: sem conexão nova).
 *
 * ══ DUAS JANELAS, DE PROPÓSITO (não confundir) ══
 * O erro fácil aqui — e que a primeira versão desta política cometeu — é usar
 * a mesma janela para as duas coisas:
 *
 *   1. IDENTIDADE (o "slot"): grade fixa ancorada na época,
 *      `slotStart = floor(now / winMs) * winMs`. É ela que dá o
 *      `nativeEventId` determinístico e faz a UNIQUE absorver o 2º tick.
 *   2. MEDIÇÃO (o silêncio): janela DESLIZANTE que termina agora,
 *      `[now − winMs, now]`. É ela que decide se a fonte está muda.
 *
 * Usar o slot também para medir dá um look-back de `now − slotStart`, que vale
 * de ~0 a `winMs`: logo depois da virada da grade, uma fonte SAUDÁVEL (que
 * ingeriu minutos antes da virada) é declarada muda — falso positivo em toda
 * fronteira, para toda fonte. Medido em 2026-08-19 na revisão adversarial:
 * fonte de cadência 60 com evento às 11:55 alarmava no tick das 12:04
 * afirmando 180 min de silêncio, com `lastEventAt` de 9 min antes no próprio
 * payload. A grace (`createdAt`) já usava a janela deslizante — a medição
 * agora usa a mesma disciplina.
 *
 * ══ O QUE ENTRA NO HASH ══
 * A UNIQUE é `(source, nativeEventId, payloadHash)`: campo volátil no hash
 * significa que a 2ª inserção da MESMA janela **passa** (hash diferente ⇒ sem
 * colisão). Por isso o `payloadHash` é função EXATA do que o `nativeEventId`
 * já codifica — nada mais. Cadência, ciclos, watermark e última ingestão são
 * DIAGNÓSTICO e vivem só em `normalized`.
 *
 * Invariantes que os testes provam por mutação (TC-WDG, `test/lib/test-watchdog.js`):
 *   M1  o predicado de atividade IGNORA os próprios sintéticos — sem isso a
 *       fonte muda alarma UMA janela e cala para sempre (autoalimentação);
 *   M4  o slot é uma GRADE fixa ancorada na época, nunca `now` — sem isso dois
 *       ticks na mesma janela geram ids distintos e duplicam;
 *   M5  o watchdog classifica ELE MESMO — no cenário (2) nenhum SCAN roda, e
 *       sem esta chamada o sintético fica órfão exatamente no pior caso;
 *   M6  o hash cobre só a identidade — campo volátil nele reabre a duplicata;
 *   M7  a medição é DESLIZANTE — medir pelo slot alarma fonte saudável.
 */

const crypto = require('node:crypto');
const cds = require('@sap/cds');
const classifier = require('../lib/classifier');
const destinations = require('../lib/destinations');
const { isUniqueViolation } = require('../lib/errors');
const { stableStringify } = require('./normalize');

const LOG = cds.log('watchdog');

const { SELECT, INSERT } = cds.ql;

const SOURCES = 'mav.context.Sources';
const EVENTS = 'mav.context.Events';

/**
 * Namespace reservado do evento sintético. Colisão com id nativo de fonte real
 * é impossível por construção — nenhum emissor usa este prefixo — e é ele que
 * o predicado de atividade exclui (M1).
 */
const SYNTH_PREFIX = 'ctx.silence:';

/** `eventType` canônico emitido aqui (registrado em normalize.SYNTHETIC_EVENT_TYPES). */
const SILENT_EVENT_TYPE = 'source.silent';

const DEFAULT_CYCLES = 3;
const DEFAULT_MIN_WINDOW_MINUTES = 30;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** Parâmetros lidos por chamada (não no load) — o teste troca env sem recarregar módulo. */
function readParams(overrides = {}) {
  return {
    cycles: overrides.cycles ?? destinations.readPositiveIntEnv('WATCHDOG_SILENCE_CYCLES', DEFAULT_CYCLES),
    minWindowMinutes: overrides.minWindowMinutes
      ?? destinations.readPositiveIntEnv('WATCHDOG_MIN_WINDOW_MINUTES', DEFAULT_MIN_WINDOW_MINUTES),
  };
}

/**
 * As duas janelas da fonte (ver o cabeçalho): o SLOT de identidade, em grade
 * fixa ancorada na época (M4), e a janela de MEDIÇÃO, deslizante (M7).
 *
 * `slotStartMs = floor(now / gradeMs) * gradeMs` — dois ticks quaisquer dentro
 * do mesmo slot (ou duas instâncias do worker no mesmo instante) calculam o
 * MESMO slot e, portanto, o MESMO `nativeEventId`: a segunda inserção morre na
 * UNIQUE em vez de duplicar.
 *
 * `silenceSinceMs = now − winMs` — é contra ESTE limite que a atividade é
 * medida, para o alarme exigir `winMs` inteiros de silêncio real.
 *
 * ══ POR QUE O FATOR ENTRA SÓ NUMA DAS DUAS ══
 * A degradação por crédito espaça a VARREDURA, então é a janela de MEDIÇÃO que
 * precisa acompanhá-la: medir silêncio contra a cadência configurada enquanto
 * o produto adia a varredura de propósito alarma o que não é falha.
 *
 * A GRADE, não. Ela é identidade, e identidade não pode depender de um insumo
 * que muda sozinho: com o fator dentro dela, o `credit-watch` publicando 1→4
 * entre dois ticks move a grade, muda o `nativeEventId` e o MESMO silêncio
 * contínuo alarma DE NOVO — a UNIQUE não tem como absorver o que já não é a
 * mesma chave. Medido na revisão adversarial de 2026-09-21, com sonda sobre o
 * modelo real: fonte de 60 min, muda desde sempre, alarmava uma vez com fator
 * 1 (slot de 180 min) e outra vez 10 min depois com fator 4 (slot de 720 min).
 * É o invariante M4 deste arquivo, e ele vale para qualquer fator.
 *
 * @param {{scanEveryMinutes?: number}} source
 * @param {number} nowMs
 * @param {{cycles: number, minWindowMinutes: number}} params
 * @param {number} [fator] multiplicador da degradação por crédito (ADR-0011 §4);
 *   entra só na janela de MEDIÇÃO, nunca na grade de identidade.
 */
function windowFor(source, nowMs, params, fator = 1) {
  const { cycles, minWindowMinutes } = params;
  const cadence = Number(source?.scanEveryMinutes ?? 60);
  const efetivo = Math.max(1, Number(fator) || 1);

  // IDENTIDADE: grade fixa, derivada só do que o cadastro da fonte declara.
  const gradeMs = Math.max(cycles * cadence, minWindowMinutes) * 60_000;
  const slotStartMs = Math.floor(nowMs / gradeMs) * gradeMs;

  // MEDIÇÃO: a cadência que o `scheduleNext` praticou (scan.js).
  const winMs = Math.max(cycles * cadence * efetivo, minWindowMinutes) * 60_000;

  return {
    slotStartMs,
    slotEndMs: slotStartMs + gradeMs,
    silenceSinceMs: nowMs - winMs,
    winMs,
    // `cadence` é a CONFIGURADA: é ela que vai para `expectedEveryMinutes` do
    // payload, onde o operador a compara com a tela de cadastro.
    cadence,
    cadenceEfetiva: cadence * efetivo,
  };
}

/** Id determinístico do sintético — a identidade da (fonte × slot). */
function synthEventId(sourceId, slotStartMs) {
  return `${SYNTH_PREFIX}${sourceId}:${new Date(slotStartMs).toISOString()}`;
}

/**
 * Hash da identidade — função EXATA do que o `nativeEventId` codifica.
 *
 * A UNIQUE é a tripla `(source, nativeEventId, payloadHash)`. Se o hash cobrir
 * qualquer campo que o id NÃO cobre, duas sínteses do mesmo slot com estados
 * diferentes deixam de colidir e duplicam. Medido: com `expectedEveryMinutes`
 * dentro do hash, um `PATCH` de cadência 60→20 gravava um 2º sintético com o
 * `nativeEventId` IDÊNTICO (as grades aninham, então o slot não mudava).
 */
function identityHash(sourceId, slotStartMs) {
  return sha256(stableStringify({
    eventType: SILENT_EVENT_TYPE,
    sourceId,
    slotStart: new Date(slotStartMs).toISOString(),
  }));
}

/**
 * Houve atividade REAL da fonte desde `desdeIso`? (janela DESLIZANTE — M7)
 *
 * O `not like` exclui os próprios sintéticos (M1): sem essa exclusão, o evento
 * que o watchdog acabou de gravar contaria como atividade na janela seguinte e
 * a fonte muda ficaria em silêncio permanente depois do primeiro alarme.
 * (Forma do predicado medida em smoke com o modelo real antes de entrar aqui —
 * `not like` não era usado em lugar nenhum do repo.)
 */
async function hasRealActivity(db, sourceId, desdeIso) {
  const row = await db.run(
    SELECT.one.from(EVENTS).columns('ID')
      .where`source_ID = ${sourceId} and occurredAt >= ${desdeIso} and nativeEventId not like ${`${SYNTH_PREFIX}%`}`
  );
  return Boolean(row);
}

/** Última ingestão efetiva (não-sintética) da fonte — diagnóstico do payload. */
async function lastRealEventAt(db, sourceId) {
  const row = await db.run(
    SELECT.one.from(EVENTS).columns('occurredAt')
      .where`source_ID = ${sourceId} and nativeEventId not like ${`${SYNTH_PREFIX}%`}`
      .orderBy('occurredAt desc')
  );
  return row?.occurredAt ?? null;
}

/**
 * POLÍTICA — um ciclo por tenant (o worker já entrega `db` no contexto do
 * assinante e `ctx.now`; ver `srv/worker/loop.js` policyTick).
 *
 * @param {object} db  conexão JÁ no contexto do tenant
 * @param {{tenant?: string, logger?: object, now?: number}} ctx
 * @param {{classify?: Function, cycles?: number, minWindowMinutes?: number, degradeFactorFor?: Function}} [overrides]
 */
async function sweep(db, ctx = {}, overrides = {}) {
  const logger = ctx.logger || LOG;
  const now = ctx.now ?? Date.now();
  const params = readParams(overrides);
  const classify = overrides.classify ?? ((d, opts) => classifier.classifyPending(d, opts));

  // O fator de degradação por crédito (ADR-0011 §4) vive em credit.js — o vigia
  // LÊ a mesma sede que o scheduleNext, nunca recalcula. Lazy require pelo mesmo
  // motivo de scan.js:68: credit.js puxa o registry inteiro no boot.
  // Fail-open, como o resto de credit.js: incerteza ⇒ fator 1. A leitura fica
  // num try PRÓPRIO porque ela acontece fora do laço — um `degradeFactorFor`
  // que lance derrubaria o tick INTEIRO do tenant, deixando toda fonte sem
  // vigia; `classify`, que roda dentro do laço, só derruba uma fonte.
  const degradeFactorFor = overrides.degradeFactorFor ?? ((tenant, nowMs) => require('../lib/credit').degradeFactorFor(tenant, nowMs));
  let fator = 1;
  try {
    fator = Math.max(1, Number(degradeFactorFor(ctx.tenant, now)) || 1);
  } catch (e) {
    logger.warn?.(`[watchdog] leitura do fator de degradação falhou (${e.message}) — seguindo com fator 1`);
  }
  if (fator > 1) {
    logger.info?.(`[watchdog] tenant=${ctx.tenant ?? '-'} fator=${fator} — janela de silêncio usa a cadência efetiva (scanEveryMinutes × ${fator}) nas fontes de PULL`);
  }

  const sources = (await db.run(
    // `connectorType` entra para a classificação do sintético: aqui não existe
    // destination resolvida (o watchdog roda justamente quando NENHUM scan
    // rodou), então a coluna é a única origem do tipo — ela é preenchida no
    // push e no fecho da 1ª varredura do pull (`scan.js`). NULL = desconhecido,
    // e desconhecido avalia tudo.
    // `destinationName` entra para separar os regimes: a degradação por crédito
    // espaça a VARREDURA do pull, e fonte push não varre — quem entrega é o
    // broker. Alargar a janela dela pelo fator adiaria em 4× a detecção de um
    // webhook quebrado, que é justamente o que o vigia existe para ver.
    SELECT.from(SOURCES).columns('ID', 'scanEveryMinutes', 'scanWatermarkTo', 'createdAt', 'connectorType', 'destinationName')
      .where({ enabled: true })
  )) || [];

  const summary = { evaluated: 0, silent: 0, deduped: 0, skippedNew: 0, failures: 0 };

  for (const source of sources) {
    // Falha numa fonte não derruba as demais — mesma disciplina do policyTick.
    try {
      // Só o PULL é espaçado pela degradação (ver o SELECT acima).
      const fatorDaFonte = source.destinationName ? fator : 1;
      const { slotStartMs, slotEndMs, silenceSinceMs, winMs, cadence, cadenceEfetiva } = windowFor(source, now, params, fatorDaFonte);

      // Grace: fonte criada dentro da janela ainda não deve nada. Fonte VELHA
      // que nunca ingeriu não é poupada — destination quebrada desde o dia 1 é
      // exatamente o caso que o cliente precisa ver.
      const createdMs = source.createdAt ? new Date(source.createdAt).getTime() : 0;
      if (createdMs > now - winMs) { summary.skippedNew++; continue; }

      summary.evaluated++;
      // MEDIÇÃO deslizante (M7) — nunca o slot: medir pelo slot dá look-back de
      // `now − slotStart` (0 a winMs) e alarma fonte saudável na virada da grade.
      const silenceSinceIso = new Date(silenceSinceMs).toISOString();
      if (await hasRealActivity(db, source.ID, silenceSinceIso)) continue;

      const nowIso = new Date(now).toISOString();
      const slotStartIso = new Date(slotStartMs).toISOString();

      const normalized = {
        eventType: SILENT_EVENT_TYPE,
        objectType: 'source',
        sourceId: source.ID,
        // O que foi de fato MEDIDO: `winMs` inteiros terminando agora.
        silenceSince: silenceSinceIso,
        detectedAt: nowIso,
        // O slot que dá identidade ao alarme (1 por fonte × slot).
        slotStart: slotStartIso,
        slotEnd: new Date(slotEndMs).toISOString(),
        // DIAGNÓSTICO — fora do hash de propósito (M6). `scanWatermarkTo`
        // separa as duas causas: avançando ⇒ "varri e não havia" (origem muda);
        // parado ⇒ "não consegui varrer" (cadeia quebrada).
        expectedEveryMinutes: cadence,
        cycles: params.cycles,
        lastEventAt: await lastRealEventAt(db, source.ID),
        scanWatermarkTo: source.scanWatermarkTo ?? null,
      };

      let synthesized = false;
      try {
        await db.run(INSERT.into(EVENTS).entries({
          ID: cds.utils.uuid(),
          source_ID: source.ID,
          nativeEventId: synthEventId(source.ID, slotStartMs),
          payloadHash: identityHash(source.ID, slotStartMs),
          // Instante da DETECÇÃO. Nunca o fim do slot: aquele está no FUTURO
          // (o slot só fecha depois) e um evento datado à frente do relógio
          // desordena retenção, extração e leitura humana.
          occurredAt: nowIso,
          actorId: null,
          normalized: JSON.stringify(normalized),
        }));
        synthesized = true;
        summary.silent++;
      } catch (e) {
        // Já sintetizado nesta janela (outro tick, outra instância) — é o
        // sucesso do desenho, não erro.
        if (!isUniqueViolation(e)) throw e;
        summary.deduped++;
      }

      // SEMPRE após síntese ou dedupe (M5): na cadeia quebrada nenhum SCAN
      // roda, e sem esta chamada o sintético ficaria `classifiedAt` NULL para
      // sempre — o watchdog seria inútil justamente no pior caso.
      const classified = await classify(db, {
        cds, sourceId: source.ID, tenant: ctx.tenant, now, logger,
        connectorType: source.connectorType ?? null,
      });

      if (synthesized) {
        logger.info?.(
          `[watchdog] tenant=${ctx.tenant ?? '-'} source=${source.ID} ` +
          `silencio=[${silenceSinceIso} → ${nowIso}] slot=${slotStartIso} ` +
          `cadence=${cadence}min${cadenceEfetiva !== cadence ? ` (efetiva ${cadenceEfetiva}min)` : ''} synth=1 ` +
          `classified=${classified?.scanned ?? 0} matched=${classified?.matched ?? 0}`
        );
      }
    } catch (e) {
      summary.failures++;
      logger.warn?.(`[watchdog] fonte ${source?.ID} falhou: ${e.message}`);
    }
  }

  return summary;
}

module.exports = {
  sweep,
  SYNTH_PREFIX,
};
