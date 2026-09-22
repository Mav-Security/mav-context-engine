'use strict';

/**
 * push.js — a PORTA PUSH do produto (F4b / [ADR-0017]): o Event Mesh da
 * subaccount do assinante entrega CloudEvents num webhook, e daqui em diante o
 * caminho é o MESMO do pull (job `INGEST` → Normalize → Classify → digest).
 *
 * Desde o ADR-0029 esta é a ÚNICA integração S/4 do produto: a publicação é
 * conexão OUTBOUND do sistema do cliente, sem Cloud Connector, sem credencial
 * de ERP custodiada pelo provider, e com o cliente escolhendo o que emite.
 *
 * ══ O QUE ESTE MÓDULO NÃO FAZ (invariantes que um refactor pode apagar) ══
 *   • NÃO processa evento. Valida, ENFILEIRA e responde — quem normaliza e
 *     persiste é o executor `INGEST` (`ingest.js`), sob claim/lease/backoff da
 *     fila. Processar inline devolveria o trabalho para o request e tiraria a
 *     entrega do controle de fluxo da fila (ADR-0016).
 *   • NÃO abre conexão de saída. Nenhum client HTTP, nenhuma destination: o
 *     produto não chama o broker nem o sistema observado (P12/TC-CTX-23).
 *   • NÃO monta parser global. O `express.json` é LOCAL à rota: um parser
 *     global comeria o corpo do `$batch` do OData.
 *
 * ══ PENDENTE DE MEDIÇÃO CONTRA O BROKER REAL (DT-CTX-EM-CONTRACT-01) ══
 * O gatilho da frente (instância de Event Mesh no assinante) não disparou até
 * 2026-08-19, então o contrato de transporte aqui segue a especificação
 * pública que o Event Mesh implementa — Abstract WebHook (handshake por
 * `OPTIONS` + `WebHook-Request-Origin`/`WebHook-Allowed-Origin`) e CloudEvents
 * 1.0 em modo structured. O que muda quando a medição existir está isolado em
 * três pontos, todos marcados com `MEDIR:` — nada além deles depende do broker.
 */

const crypto = require('node:crypto');
const cds = require('@sap/cds');
const express = require('express');
const { createPlatformReader } = require('../lib/platform-reader');
const queue = require('../lib/job-queue');
const {
  entityNotFoundById, connectorNotAvailable, fieldRequired, fieldInvalidValue, pushIngestFailed,
  ingestEventTimeMissing,
} = require('../lib/errors');

const SOURCES = 'mav.context.Sources';

/** Prefixo da rota do webhook. `:subdomain` identifica o assinante; `:sourceId`, a fonte. */
const WEBHOOK_PATH = '/ingest/em/:subdomain/:sourceId';

/**
 * Registry FECHADO `connectorType → contrato da porta push` — mesmo padrão de
 * `readers.js` (pull) e `CHANNELS` (notify). Fonte push nova = entrada AQUI +
 * mapper no normalize + probe no check; o handler e o executor não são editados.
 */
const PUSH_TYPES = Object.freeze({
  S4_EVENTS: Object.freeze({
    /**
     * MEDIR: `ce.source` do S/4 é a URN do sistema emissor. Até a medição do
     * emissor real, exige-se apenas que exista e seja uma URN plausível — o
     * aperto do padrão é decisão de dado, não de código, e inventar um regex
     * estreito agora recusaria eventos legítimos em silêncio.
     */
    sourcePattern: /^[A-Za-z0-9._:/-]{1,255}$/,
    /** Teto de itens num lote (o broker pode entregar em lote no modo batch). */
    maxBatch: 100,
  }),
});

/** Teto do corpo aceito no webhook. */
const MAX_BODY = process.env.PUSH_MAX_BODY_BYTES || '256kb';

// ── Credencial do webhook ────────────────────────────────────────────
// Formato em repouso: `salt$sha256(salt + segredo)`. Nunca o claro.

function hashCredential(secret, salt) {
  return `${salt}$${crypto.createHash('sha256').update(salt + secret).digest('hex')}`;
}

/** Gera o segredo (claro devolvido UMA vez) e o valor a persistir. */
function generatePushCredential() {
  const secret = crypto.randomBytes(32).toString('base64url');
  const salt = crypto.randomBytes(8).toString('hex');
  return { secret, stored: hashCredential(secret, salt) };
}

/**
 * Comparação em tempo CONSTANTE do segredo apresentado contra o hash guardado.
 * `===` sobre string vaza o prefixo comum pelo tempo de resposta; e comparar o
 * claro contra o claro exigiria guardar o claro, que é o que não se faz.
 */
function credentialMatches(apresentado, stored) {
  if (typeof apresentado !== 'string' || typeof stored !== 'string') return false;
  const [salt] = stored.split('$');
  if (!salt) return false;
  const esperado = Buffer.from(stored, 'utf8');
  const calculado = Buffer.from(hashCredential(apresentado, salt), 'utf8');
  if (esperado.length !== calculado.length) return false;
  return crypto.timingSafeEqual(esperado, calculado);
}

/**
 * Segredo apresentado no request.
 *
 * MEDIR: o Event Mesh oferece `basic` e `oauth2ClientCredentials` na
 * configuração do webhook; o PLAN §3.2 decidiu credencial POR FONTE, que cabe
 * nos dois formatos de header abaixo. Aceitar as duas formas do MESMO segredo
 * não alarga a superfície (é o mesmo segredo) e evita travar a entrega no
 * formato que o cockpit do cliente oferecer.
 */
function secretFromRequest(req) {
  const auth = req.get('authorization') || '';
  if (/^Bearer /i.test(auth)) return auth.slice(7).trim();
  if (/^Basic /i.test(auth)) {
    const decoded = Buffer.from(auth.slice(6).trim(), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    return idx >= 0 ? decoded.slice(idx + 1) : decoded;
  }
  return '';
}

// ── Validação do CloudEvent ──────────────────────────────────────────

/** Extrai a lista de CloudEvents do corpo: um objeto ou um lote (array). */
function eventsFromBody(body) {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object') return [body];
  return [];
}

/**
 * Valida UM CloudEvent contra o contrato mínimo da spec 1.0 + o padrão do tipo.
 * Devolve `null` quando válido, ou o envelope de erro tipado.
 */
function validateCloudEvent(ce, contrato, connectorType) {
  if (!ce || typeof ce !== 'object') return fieldInvalidValue('event', String(ce), 'objeto CloudEvent');
  for (const campo of ['specversion', 'id', 'source', 'type']) {
    if (!ce[campo] || typeof ce[campo] !== 'string') return fieldRequired(`event.${campo}`);
  }
  if (!String(ce.specversion).startsWith('1.')) {
    return fieldInvalidValue('event.specversion', String(ce.specversion), '1.x');
  }
  if (!contrato.sourcePattern.test(String(ce.source))) {
    return fieldInvalidValue('event.source', String(ce.source), String(contrato.sourcePattern));
  }
  // `time` é opcional no CloudEvents, mas obrigatório aqui: sem instante o evento
  // não tem onde existir no tempo (normalize.js). Recusar síncrono é o que faz o
  // broker VER a recusa — enfileirar para o executor falhar depois seria um 202
  // mentindo (decisão do operador, 2026-09-21). Mesmo código da normalização.
  if (!ce.time || Number.isNaN(new Date(ce.time).getTime())) return ingestEventTimeMissing(connectorType);
  return null;
}

// ── A rota ───────────────────────────────────────────────────────────

/** Resposta de erro no envelope do contrato (nunca stack, nunca texto solto). */
function reject(res, status, envelope) {
  res.status(status).json({ error: { code: envelope.code, message: envelope.message } });
}

/**
 * Monta o webhook no app do CAP. Injeção de dependência explícita para o teste
 * trocar resolução de tenant e enfileiramento sem tocar rede nem plataforma.
 */
/** Leitor da plataforma do PROCESSO — preguiçoso, criado no primeiro uso. */
let _reader = null;
function platformReader() {
  if (!_reader) _reader = createPlatformReader({ logger: cds.log('push') });
  return _reader;
}

function mountEmWebhook(app, overrides = {}) {
  const deps = {
    // UM leitor por processo, não um por REQUISIÇÃO (A8): cada POST no webhook
    // abria um cliente `hdb` que ninguém fecha. Molde de `srv/lib/tenant-plan.js`.
    listTenants: overrides.listTenants
      || (() => platformReader().listActiveTenants()),
    enqueue: overrides.enqueue || ((db, job) => queue.enqueue(db, job)),
    tx: overrides.tx || ((tenant, fn) => cds.tx({ tenant }, fn)),
    logger: overrides.logger || cds.log('push'),
    // FRONTEIRA de canal (ADR-0040 r.6): apura `channelCalls/PUSH` no 2xx da
    // resposta, pela identidade que o handler grava em `res.locals.tenant`.
    // Instalado ANTES do parser: a contagem não depende de o corpo ser legível.
    channel: overrides.channel || require('../lib/metering/channel').express('PUSH'),
  };

  /**
   * Handshake do webhook (Abstract WebHook): o broker pergunta se aceitamos
   * entregas daquela origem e só ativa a subscription depois do eco.
   * MEDIR: confirmar com a instância real que é este o handshake usado.
   */
  app.options(WEBHOOK_PATH, (req, res) => {
    const origem = req.get('WebHook-Request-Origin');
    if (origem) res.set('WebHook-Allowed-Origin', origem);
    res.set('WebHook-Allowed-Rate', '*');
    res.status(200).end();
  });

  app.post(WEBHOOK_PATH, deps.channel, express.json({ limit: MAX_BODY, type: ['application/json', 'application/cloudevents+json', 'application/cloudevents-batch+json'] }), async (req, res) => {
    const { subdomain, sourceId } = req.params;
    try {
      // 1. Assinante pelo subdomínio da URL — o webhook não tem token do
      //    XSUAA, então o tenant vem daqui e é confirmado contra a plataforma.
      const tenants = await deps.listTenants();
      const tenant = (tenants || []).find((t) => t.subdomain === subdomain);
      if (!tenant) return reject(res, 404, entityNotFoundById('Tenant', subdomain));
      // Identidade para a fronteira de canal (não contagem): quem conta é o
      // middleware, e só se a resposta for 2xx.
      res.locals.tenant = tenant.tenantId;

      // A transação DEVOLVE o que o broker vai receber; a resposta 202 é
      // escrita depois do commit (abaixo). Escrevê-la aqui dentro dava o evento
      // por aceito antes de a linha existir: um commit que rejeitasse encontrava
      // `headersSent` e o broker nunca reentregava (A13+A20).
      const aceito = await deps.tx(tenant.tenantId, async (tx) => {
        // 2. A fonte, no container DO assinante.
        const source = await tx.run(
          cds.ql.SELECT.one.from(SOURCES)
            .columns('ID', 'enabled', 'connectorType', 'pushCredentialHash')
            .where({ ID: sourceId })
        );
        if (!source) return reject(res, 404, entityNotFoundById('Source', sourceId));

        const contrato = PUSH_TYPES[String(source.connectorType || '')];
        if (!contrato) return reject(res, 409, connectorNotAvailable(String(source.connectorType || '—')));

        // 3. Credencial ANTES de qualquer leitura de corpo interpretada: quem
        //    não provou identidade não move estado nem consome validação cara.
        if (!source.pushCredentialHash || !credentialMatches(secretFromRequest(req), source.pushCredentialHash)) {
          return reject(res, 401, fieldInvalidValue('authorization', '***', 'segredo do webhook desta fonte'));
        }

        // 4. Fonte desabilitada é recusa EXPLÍCITA (409), nunca 202 silencioso:
        //    o cliente desligou a coleta e precisa ver que o broker está
        //    entregando para uma porta fechada.
        if (source.enabled === false) {
          return reject(res, 409, fieldInvalidValue('source.enabled', 'false', 'true'));
        }

        // 5. CloudEvents.
        const events = eventsFromBody(req.body);
        if (!events.length) return reject(res, 422, fieldRequired('event'));
        if (events.length > contrato.maxBatch) {
          return reject(res, 413, fieldInvalidValue('batch', String(events.length), `<= ${contrato.maxBatch}`));
        }
        for (const ce of events) {
          const erro = validateCloudEvent(ce, contrato, String(source.connectorType));
          if (erro) return reject(res, 422, erro);
        }

        // 6. Enfileira e responde. A partir daqui é o executor `INGEST` — o
        //    mesmo pipeline do pull, com dedupe pela UNIQUE de `Events`.
        const { ID } = await deps.enqueue(tx, {
          kind: 'INGEST',
          source: source.ID,
          payload: { events },
          scheduledAt: Date.now(),
        });
        deps.logger.info?.(
          `[push] tenant=${tenant.tenantId} source=${source.ID} type=${source.connectorType} ` +
          `events=${events.length} job=${ID}`
        );
        return { accepted: events.length, job: ID };
      });

      // Recusa (4xx) já respondeu de dentro e devolveu `undefined`: a condição é
      // o VALOR DE RETORNO, nunca `headersSent` — só o caminho que chegou ao
      // enfileiramento produz corpo, e só ele recebe 202, já comitado.
      if (aceito) res.status(202).json(aceito);
    } catch (e) {
      // Erro NOSSO devolve 500 para o broker REENTREGAR (é o comportamento
      // desejado: perder evento é pior que reentregar, e a UNIQUE deduplica).
      deps.logger.error?.(`[push] falha em ${subdomain}/${sourceId}: ${e.message}`);
      if (!res.headersSent) reject(res, 500, pushIngestFailed());
    }
  });

  return app;
}

module.exports = {
  mountEmWebhook,
  PUSH_TYPES,
  WEBHOOK_PATH,
  generatePushCredential,
  credentialMatches,
};
