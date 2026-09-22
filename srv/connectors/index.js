'use strict';

/**
 * connectors/index.js — ponto único de REGISTRO da frente de ingestão no
 * worker: executores `SCAN`/`INGEST` + políticas de fundo. Chamado no boot
 * (`srv/worker/index.js`) — é o call site que tira o registry de executores
 * do estado vazio da F3.
 *
 * Sempre PAR (executor no registry, política se houver), nunca lógica inline
 * no worker. O `S4_PRIVATE` que esta nota prometia saiu do portfólio com o
 * [ADR-0029]: a integração S/4 é só a porta push (`INGEST`, F4b).
 */

const cds = require('@sap/cds');
const executors = require('../worker/executors');
const policies = require('../worker/policies');
const scan = require('./scan');
const ingest = require('./ingest');
const watchdog = require('./watchdog');
const archive = require('./archive');
const packSync = require('../lib/pack-sync');
const digest = require('../lib/notify/digest');
const exporter = require('../lib/extract/exporter');
const janitor = require('../lib/extract/janitor');
const retention = require('../lib/retention');

/**
 * Tipos de conector REALMENTE implementados hoje — registry mínimo (ADR-0027).
 *
 * Existe porque o catálogo de tipos de sistema promete fontes ao cliente e
 * precisa de uma fonte de verdade conferível: entrada marcada `available` sem
 * conector aqui quebra a suíte (TC-F7-12), em vez de virar promessa falsa no
 * wizard.
 *
 * A lista **DERIVA** do registry de leitores (`readers.js`) — não convive com
 * ele. Era esta a promessa registrada aqui desde a F4 ("quando o despacho
 * virar registry, esta lista passa a derivar de lá"), e ela está cumprida: o
 * executor SCAN não tem mais tipo literal, e fonte nova entra por UMA porta
 * (entrada em `readers.js` + mapper no normalize + probe no check).
 */
const { READERS } = require('./readers');
const { PUSH_TYPES } = require('./push');
// A lista é a UNIÃO dos dois regimes de ingestão (ADR-0017): o pull entra por
// `READERS` (quem LÊ) e o push por `PUSH_TYPES` (quem RECEBE). Continua
// DERIVADA — nunca uma lista literal a envelhecer ao lado dos registries.
const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze([
  ...new Set([...Object.keys(READERS), ...Object.keys(PUSH_TYPES)]),
]);

function registerAll() {
  executors.register('SCAN', (job, ctx) => scan.executor(job, ctx));
  // F4b — a porta push converge aqui: o webhook enfileira `INGEST` e este
  // executor faz o MESMO que o SCAN faz depois de ler (normalize → INSERT
  // dedupado → classify), sem watermark e sem agendar próximo ciclo.
  executors.register('INGEST', (job, ctx) => ingest.executor(job, ctx));
  executors.register('DIGEST', (job, ctx) => digest.executor(job, ctx));
  // F6 — materializa a evidência dual da extração (ADR-0008/0009). O payload
  // carrega o ID da `Extractions`; a fila continua genérica.
  executors.register('EXPORT', (job, ctx) => exporter.executor(job, ctx));
  policies.register('scan-recovery', (db, ctx) => scan.recovery(db, ctx));
  // F8b — crédito como limitador (ADR-0021): calcula o status por tenant e
  // publica o fator de degradação no cache em memória. Espaça a varredura —
  // coleta e notificação nunca param.
  //
  // A ORDEM IMPORTA, e é por isso que ela vem ANTES do vigia: o cache é em
  // processo (`srv/lib/credit.js`), então todo restart do worker o zera, e o
  // `degradeFactorFor` devolve 1 até alguém o preencher. Com o vigia rodando
  // primeiro, o 1º tick depois de cada deploy media a janela de silêncio pela
  // cadência CONFIGURADA enquanto o `scheduleNext` já praticava a degradada —
  // e dava por muda uma fonte saudável cuja varredura o próprio produto tinha
  // adiado. Medido no DEV em 2026-09-21: `Central_Audit_Log_Service`, com
  // cadência 15 min e fator 4 em vigor, ganhou achado sintético de silêncio.
  // Consumidores do fator: `scheduleNext` do SCAN e `windowFor` do vigia.
  policies.register('credit-watch', (db, ctx) => require('../lib/credit').watch(db, ctx));
  // F4c — silêncio de fonte vira EVENTO no pipeline normal, nunca Finding
  // direto: detecção por ausência de eventos não-sintéticos na janela, síntese
  // idempotente pela UNIQUE de `Events` e classificação feita pelo próprio
  // watchdog (na cadeia quebrada nenhum SCAN roda para classificar).
  policies.register('silence-watchdog', (db, ctx) => watchdog.sweep(db, ctx));
  // F5 — ciclo de vida do conteúdo managed (ADR-0022): traz o tenant para a
  // versão do catálogo built-in a cada tick, preservando o que é do cliente.
  policies.register('pack-sync', (db, ctx) => packSync.syncInstalledPacks(db, { ...ctx, cds }));
  // F5 — decide QUANDO há resumo a enviar (kill-switch do cliente é a 1ª condição).
  policies.register('digest-schedule', (db, ctx) => digest.schedule(db, ctx));
  // F6 — ÚNICO apagador do Object Store (P7): expira retenção vencida e
  // reconcilia vestígio de job morto. Todo delete do produto passa por aqui.
  policies.register('storage-janitor', (db, ctx) => janitor.sweep(db, ctx));
  // Retenção — o ÚNICO apagador de TABELAS do tenant (o janitor acima é dos
  // BYTES no Object Store). A política decide QUANDO varrer (≤1 sweep por
  // tenant a cada RETENTION_EVERY_HOURS); o executor itera o mapa canônico
  // sob lease da fila, com teto de runtime e backoff.
  executors.register('RETENTION', (job, ctx) => retention.executor(job, ctx));
  policies.register('retention-schedule', (db, ctx) => retention.schedule(db, ctx));
  // F6b — arquivamento contínuo: a janela-dia fechada vira NDJSON no Object
  // Store (registry-first) e o watermark de arquivo avança; é ele que o sweep
  // de `Events` do retention respeita (archive-before-purge fail-closed).
  executors.register('ARCHIVE', (job, ctx) => archive.executor(job, ctx));
  policies.register('archive-schedule', (db, ctx) => archive.schedule(db, ctx));
  // ADR-0040 r.3 — ocupação por amostra diária: registros × dias por entidade
  // de RETENTION_OWNED, arbitrada pela UNIQUE de `UsageSamples`. Peso zero para
  // políticas na tarifa: a amostra apura `recordDays`, o custo de servir.
  policies.register('usage-sampler', (db, ctx) => require('../lib/metering/occupancy').sample(db, ctx));
}

module.exports = { registerAll, IMPLEMENTED_CONNECTOR_TYPES };
