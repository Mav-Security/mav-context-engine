#!/usr/bin/env node
'use strict';

// TC-CFE-1..9, 11, 15, 16 — o leitor `CF_EVENTS`, o mapper e a probe.
//
// O que cada bloco protege, e por que existe:
//
//   a) O CONTRATO DE TEMPO DO CF É ESTRITO E FALHA ALTO. `created_ats[gte/lte]`
//      exige 'YYYY-MM-DDThh:mm:ssZ' — com Z e SEM milissegundos. MEDIDO no DEV
//      em 2026-09-01: com `.000Z` a API responde 400 `CF-BadQueryParameter`
//      code 10005. Um regresso aqui não degrada, PARA a ingestão da fonte —
//      por isso TC-CFE-1 asserta a URL inteira, não só o caminho.
//
//   b) TRUNCAMENTO SILENCIOSO É PIOR QUE ERRO. O conector de referência do
//      Sentinel retornava normal ao bater `maxPages` com página pendente, e
//      engolia falha de parse do `next.href` num catch vazio: nos dois casos a
//      janela seria dada como completa e o watermark avançaria por cima do que
//      não foi lido. TC-CFE-4/5/7 são o que impede essa herança.
//
//   c) PÁGINA PAGA ANTES DE LIDA (lição L7). Se o orçamento for consumido
//      DEPOIS da requisição, uma fonte sem saldo ainda faz uma chamada extra a
//      cada execução. TC-CFE-3 conta as chamadas ao transporte, não o saldo.
//
//   d) VOCABULÁRIO É LISTA FECHADA (ADR-0034). O mapper NÃO pode produzir
//      chave fora de `CF_FIELDS` — e é isso que impede o `data.*` do CF de
//      virar chave dinâmica, como fazia o conector do Sentinel. TC-CFE-8.
//
//   e) A UNIÃO DO CATÁLOGO DERIVA DO REGISTRY. TC-CFE-15/16 são o que torna a
//      PRÓXIMA porta de ingestão aditiva também em `rule-attributes.js`:
//      mapper sem vocabulário (ou o contrário) é acusado nominalmente, e a
//      ordem/conteúdo do catálogo das portas antigas não pode mudar.
//
// Mutações que a bateria discrimina (reverter após cada):
//   M-CFE-2  `nextPathOf` volta a engolir o parse (catch → return null) → TC-CFE-7
//   M-CFE-3  `budget.consume(1)` movido para DEPOIS do `http(...)`        → TC-CFE-3
//   M-CFE-4  `deriveCfEventType` devolve o tipo cru no lugar do fallback  → TC-CFE-8
//   M-CFE-5  remover `fields`/`categories` do descritor do CF_EVENTS       → a composição
//            recusa ANTES da suíte (ADAPTER_COMPOSITION_INVALID); com o descritor
//            fora do índice, TC-CFE-15
//
// Node puro: sem banco, sem CAP, sem rede — o transporte entra por injeção
// (`_setHttp`), no mesmo formato com que o repo dubla o resto.

const assert = require('node:assert');
const cfEvents = require('../../srv/connectors/adapters/CF_EVENTS/reader.js');
const cfNormalize = require('../../srv/connectors/adapters/CF_EVENTS/normalize.js');
const check = require('../../srv/connectors/check.js');
const normalize = require('../../srv/connectors/normalize.js');
const ruleAttributes = require('../../srv/lib/rule-attributes.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const ORG = 'abc7a55d-7708-48b5-b1d1-4d8d9435cbce';

/** Destination resolvida no shape que `resolveSourceDestination` devolve. */
function destination(props = { 'MAV.cfOrgGuid': ORG, 'MAV.connectorType': 'CF_EVENTS' }) {
  return {
    name: 'CFEvents_CTX_Provider',
    url: 'https://api.cf.us10.hana.ondemand.com',
    authentication: 'OAuth2Password',
    originalProperties: { destinationConfiguration: props },
  };
}

/**
 * Audit event v3 no shape MEDIDO no DEV em 2026-09-01 (chaves de topo:
 * guid, created_at, updated_at, type, actor, target, data, space,
 * organization, links).
 */
function evento(over = {}) {
  return {
    guid: 'ea60d5b6-4202-4dee-a78a-3492ac451d44',
    created_at: '2026-09-01T23:58:51Z',
    updated_at: '2026-09-01T23:58:51Z',
    type: 'audit.app.ssh-authorized',
    actor: { guid: 'e2e473de-03ee-4a82-9892-c99357d3f235', type: 'user', name: 'vinicius@empresa.com' },
    target: { guid: '00f19799-d65e-4694-9872-ce0f1f74286d', type: 'app', name: 'mav-ctx-srv' },
    data: { index: '0' },
    space: { guid: '028c2d0c-a021-4e59-9d23-8b3e75333ccd' },
    organization: { guid: ORG },
    links: { self: { href: 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events/ea60d5b6' } },
    ...over,
  };
}

/** Resposta de página; `nextHref` ausente = última. */
function pagina(resources, nextHref) {
  return { status: 200, data: { resources, pagination: { next: nextHref ? { href: nextHref } : null } } };
}

/** Orçamento de teste: conta o que foi consumido e pode esgotar. */
function budget(teto = 99) {
  let usado = 0;
  return {
    get usado() { return usado; },
    consume(n = 1) {
      usado += n;
      if (usado > teto) {
        const e = new Error('source_budget_exhausted (teste)');
        e.code = 'source_budget_exhausted';
        throw e;
      }
    },
  };
}

/** Instala o transporte dublado e devolve o registro das chamadas. */
function transporte(respostas) {
  const chamadas = [];
  let i = 0;
  cfEvents._setHttp(async (dest, cfg) => {
    chamadas.push({ dest, cfg });
    const r = respostas[i++];
    if (!r) throw new Error(`o leitor pediu a página ${i}, o teste preparou ${respostas.length}`);
    if (r instanceof Error) throw r;
    return r;
  });
  return chamadas;
}

(async () => {
  // ── TC-CFE-1 — happy path e o CONTRATO DA URL ─────────────────────────────
  await it('TC-CFE-1: uma página; a URL carrega org, per_page, order_by e a janela SEM ms e COM Z', async () => {
    const chamadas = transporte([pagina([evento(), evento({ guid: 'g2' })])]);
    try {
      const r = await cfEvents.readWindow({
        destination: destination(),
        windowFrom: new Date('2026-09-01T10:00:00.123Z'),   // COM ms de propósito
        windowTo: new Date('2026-09-01T11:00:00.456Z'),
        budget: budget(),
      });
      assert.deepStrictEqual(
        { records: r.records.length, pages: r.pages, total: r.total, truncated: r.truncated },
        { records: 2, pages: 1, total: 2, truncated: false }
      );
      assert.strictEqual(chamadas.length, 1, 'devia ter feito exatamente 1 requisição');
      const url = chamadas[0].cfg.url;
      assert.strictEqual(chamadas[0].cfg.method, 'GET', 'o leitor só pode ler');
      assert.ok(url.startsWith('/v3/audit_events?'), `caminho inesperado: ${url}`);
      assert.ok(url.includes(`organization_guids=${ORG}`), `sem escopo de org: ${url}`);
      assert.ok(url.includes('per_page=200'), `per_page fora do contrato: ${url}`);
      assert.ok(url.includes('order_by=created_at'), `sem order_by: ${url}`);
      // O ponto: os ms sumiram e o Z ficou. Com `.123Z` a API responde 400.
      assert.ok(url.includes(`created_ats[gte]=${encodeURIComponent('2026-09-01T10:00:00Z')}`),
        `janela inicial fora do formato exigido pelo CF: ${url}`);
      assert.ok(url.includes(`created_ats[lte]=${encodeURIComponent('2026-09-01T11:00:00Z')}`),
        `janela final fora do formato exigido pelo CF: ${url}`);
      assert.ok(!/\.\d{3}Z/.test(decodeURIComponent(url)), `a URL levou milissegundos — o CF recusa com 10005: ${url}`);
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-2 — paginação por next.href, com host DIFERENTE ────────────────
  await it('TC-CFE-2: segue pagination.next.href usando só pathname+search (o host do href é ignorado)', async () => {
    // MEDIDO: o next.href aponta para `api.cf.us10-001…` enquanto a destination
    // é `api.cf.us10…`. Reaproveitar o href inteiro quebraria a autenticação.
    const href = 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2&per_page=200';
    const chamadas = transporte([pagina([evento()], href), pagina([evento({ guid: 'g2' })])]);
    try {
      const r = await cfEvents.readWindow({
        destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
        budget: budget(),
      });
      assert.strictEqual(r.pages, 2);
      assert.strictEqual(r.total, 2);
      assert.strictEqual(chamadas.length, 2);
      assert.strictEqual(chamadas[1].cfg.url, '/v3/audit_events?page=2&per_page=200',
        'a 2ª página tem de ser pedida pelo caminho relativo — com o host do href o SDK não injetaria a auth');
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-2b — STREAMING: o caminho que a PRODUÇÃO usa ───────────────────
  // Achado da revisão adversarial (2026-09-01): a bateria original exercitava
  // só o acúmulo em `records`, e o executor SCAN SEMPRE passa `onPage`
  // (srv/connectors/scan.js) — o caminho real do produto estava sem teste.
  await it('TC-CFE-2b: com onPage nada é acumulado, e cada página é entregue na ordem, uma vez só', async () => {
    const href = 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2';
    transporte([
      pagina([evento({ guid: 'p1a' }), evento({ guid: 'p1b' })], href),
      pagina([evento({ guid: 'p2a' })]),
    ]);
    try {
      const recebidas = [];
      const r = await cfEvents.readWindow({
        destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
        budget: budget(),
        onPage: async ({ items, pageIndex }) => { recebidas.push({ pageIndex, guids: items.map((e) => e.guid) }); },
      });
      // 1. Streaming não acumula: janela grande não pode estourar a heap.
      assert.deepStrictEqual(r.records, [], 'com onPage os registros NÃO podem ser acumulados em memória');
      // 2. O total continua contando tudo o que passou.
      assert.strictEqual(r.total, 3, `total=${r.total} — o contador tem de somar as páginas mesmo sem acumular`);
      assert.strictEqual(r.pages, 2);
      // 3. Cada página chegou uma vez, na ordem, com os seus itens.
      assert.deepStrictEqual(recebidas, [
        { pageIndex: 1, guids: ['p1a', 'p1b'] },
        { pageIndex: 2, guids: ['p2a'] },
      ], 'o consumidor não recebeu as páginas como o executor espera');
    } finally { cfEvents._setHttp(null); }
  });

  await it('TC-CFE-2c: falha do onPage PROPAGA — página processada pela metade não vira janela completa', async () => {
    const href = 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2';
    const chamadas = transporte([pagina([evento()], href), pagina([evento({ guid: 'g2' })])]);
    try {
      await assert.rejects(
        cfEvents.readWindow({
          destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
          budget: budget(),
          onPage: async () => { throw new Error('INSERT falhou'); },
        }),
        /INSERT falhou/
      );
      // E parou ali: engolir o erro e seguir paginando faria o watermark
      // avançar sobre eventos que nunca foram persistidos.
      assert.strictEqual(chamadas.length, 1, 'o leitor seguiu paginando depois de o consumidor falhar');
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-3 — orçamento pago ANTES da leitura ────────────────────────────
  await it('TC-CFE-3: orçamento esgotado interrompe ANTES da requisição da página seguinte', async () => {
    const href = 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2';
    const chamadas = transporte([pagina([evento()], href), pagina([evento({ guid: 'g2' })])]);
    try {
      await assert.rejects(
        cfEvents.readWindow({
          destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
          budget: budget(1),   // paga a 1ª página, e só
        }),
        (e) => e.code === 'source_budget_exhausted'
      );
      // O que discrimina: 1 chamada, não 2. Com o consume DEPOIS do request, a
      // 2ª página seria lida e só então o orçamento estouraria.
      assert.strictEqual(chamadas.length, 1,
        `o leitor fez ${chamadas.length} requisições com orçamento de 1 — página tem de ser paga antes de lida`);
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-4/5 — truncamento: o que LANÇA e o que não lança ───────────────
  await it('TC-CFE-4: maxPages atingido COM página pendente → CONNECTOR_MAX_PAGES e truncated=true', async () => {
    const href = 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2';
    transporte([pagina([evento()], href)]);
    try {
      await assert.rejects(
        cfEvents.readWindow({
          destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
          budget: budget(), maxPages: 1,
        }),
        (e) => e.code === 'CONNECTOR_MAX_PAGES' && e.truncated === true && e.pages === 1
      );
    } finally { cfEvents._setHttp(null); }
  });

  await it('TC-CFE-5: janela que termina EXATAMENTE no teto é completa — não lança', async () => {
    transporte([pagina([evento()])]);   // sem next
    try {
      const r = await cfEvents.readWindow({
        destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
        budget: budget(), maxPages: 1,
      });
      assert.strictEqual(r.truncated, false);
      assert.strictEqual(r.pages, 1);
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-6 — contrato MAV.* ─────────────────────────────────────────────
  await it('TC-CFE-6: sem MAV.cfOrgGuid recusa TIPADO e não faz requisição nenhuma', async () => {
    const chamadas = transporte([pagina([evento()])]);
    try {
      await assert.rejects(
        cfEvents.readWindow({
          destination: destination({ 'MAV.connectorType': 'CF_EVENTS' }),   // sem o guid
          windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z', budget: budget(),
        }),
        (e) => e.code === 'destination_missing_property' && /MAV.cfOrgGuid/.test(e.message)
      );
      assert.strictEqual(chamadas.length, 0,
        'sem escopo de org a API devolveria eventos de TODAS as orgs visíveis — nada pode ser pedido');
    } finally { cfEvents._setHttp(null); }
  });

  await it('TC-CFE-6b: o nome CRU `cfOrgGuid` (forma do Sentinel) NÃO é aceito como fallback', async () => {
    const chamadas = transporte([pagina([evento()])]);
    try {
      await assert.rejects(
        cfEvents.readWindow({
          destination: destination({ cfOrgGuid: ORG, 'MAV.connectorType': 'CF_EVENTS' }),
          windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z', budget: budget(),
        }),
        (e) => e.code === 'destination_missing_property' && /MAV.cfOrgGuid/.test(e.message)
      );
      assert.strictEqual(chamadas.length, 0, 'fallback silencioso mascararia destination fora do contrato MAV.*');
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-7 — next.href imparseável LANÇA ────────────────────────────────
  await it('TC-CFE-7: next.href presente e imparseável LANÇA (nunca "janela completa" em silêncio)', async () => {
    transporte([pagina([evento()], '::nao-e-url::')]);
    try {
      await assert.rejects(
        cfEvents.readWindow({
          destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
          budget: budget(),
        }),
        (e) => /imparseável/.test(e.message)
      );
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-8 — mapper: canônicos, fallback, lista fechada, hash ───────────
  await it('TC-CFE-8: eventType canônico, fallback determinístico e `normalized` só com chaves de CF_FIELDS', async () => {
    const chaves = new Set(cfNormalize.fields.map((f) => f.key));

    const m = normalize.MAPPERS.CF_EVENTS(evento());
    assert.strictEqual(m.eventType, 'cf.app.ssh-authorized', 'o prefixo audit. sai e o cf. entra');
    assert.strictEqual(m.nativeEventId, 'ea60d5b6-4202-4dee-a78a-3492ac451d44', 'a identidade vem do guid da ORIGEM');
    assert.strictEqual(m.occurredAt, '2026-09-01T23:58:51.000Z');
    assert.strictEqual(m.actorId, 'vinicius@empresa.com');

    const n = JSON.parse(m.normalized);
    for (const k of Object.keys(n)) {
      assert.ok(chaves.has(k), `'${k}' não está em CF_FIELDS — vocabulário deixou de ser lista fechada`);
    }
    assert.strictEqual(n.category, 'cf.audit');
    assert.strictEqual(n.cfEventType, 'audit.app.ssh-authorized', 'o tipo CRU tem de sobreviver — as regras casam por ele');
    assert.strictEqual(n.targetName, 'mav-ctx-srv');
    assert.strictEqual(n.orgGuid, ORG);
    // O bloco `data` NÃO vira chave dinâmica: vira texto (o conector do
    // Sentinel achatava em `data.*`, o que é impossível sob lista fechada).
    assert.strictEqual(n.cfData, '{"index":"0"}');
    assert.ok(!Object.keys(n).some((k) => k.startsWith('data.')), 'o data.* foi achatado em chave dinâmica');

    // Tipo sem o prefixo `audit.` e tipo ausente.
    assert.strictEqual(normalize.MAPPERS.CF_EVENTS(evento({ type: 'app.crash' })).eventType, 'cf.app.crash');
    assert.strictEqual(normalize.MAPPERS.CF_EVENTS(evento({ type: '' })).eventType, cfNormalize.CF_FALLBACK);
    assert.strictEqual(normalize.MAPPERS.CF_EVENTS(evento({ type: undefined })).eventType, 'cf.event');

    // Hash estável por CONTEÚDO (mesmo evento → mesmo hash; campo diferente → outro).
    assert.strictEqual(normalize.MAPPERS.CF_EVENTS(evento()).payloadHash, m.payloadHash);
    assert.notStrictEqual(normalize.MAPPERS.CF_EVENTS(evento({ data: { index: '1' } })).payloadHash, m.payloadHash);

    // Campo ausente NÃO entra como null: a chave simplesmente não existe.
    const semAlvo = JSON.parse(normalize.MAPPERS.CF_EVENTS(evento({ target: undefined })).normalized);
    assert.ok(!('targetGuid' in semAlvo) && !('targetName' in semAlvo), 'campo ausente virou chave — o avaliador casaria com nada');
  });

  await it('TC-CFE-8b: `normalize()` despacha CF_EVENTS pelo registry', async () => {
    const r = normalize.normalize('CF_EVENTS', evento());
    assert.strictEqual(r.eventType, 'cf.app.ssh-authorized');
  });

  // ── TC-CFE-9 — a probe ────────────────────────────────────────────────────
  await it('TC-CFE-9a: probe com ZERO registro é SUCESSO (org quieta é o caso comum)', async () => {
    transporte([pagina([])]);
    try {
      await check.PROBES.CF_EVENTS({
        destination: destination(), timeoutMs: 15000, now: () => new Date('2026-09-01T12:00:00Z'), logger: { info() {} },
      });
    } finally { cfEvents._setHttp(null); }
  });

  await it('TC-CFE-9b: probe trata CONNECTOR_MAX_PAGES como SUCESSO (respondeu 200 e ainda havia página)', async () => {
    transporte([pagina([evento()], 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2')]);
    try {
      await check.PROBES.CF_EVENTS({
        destination: destination(), timeoutMs: 15000, now: () => new Date('2026-09-01T12:00:00Z'), logger: { info() {} },
      });
    } finally { cfEvents._setHttp(null); }
  });

  await it('TC-CFE-9c: probe propaga falha de credencial (401) — não engole', async () => {
    const err = new Error('Request failed with status code 401');
    err.response = { status: 401 };
    transporte([err]);
    try {
      await assert.rejects(
        check.PROBES.CF_EVENTS({
          destination: destination(), timeoutMs: 15000, now: () => new Date('2026-09-01T12:00:00Z'), logger: { info() {} },
        }),
        (e) => (e.response && e.response.status) === 401
      );
    } finally { cfEvents._setHttp(null); }
  });

  await it('TC-CFE-9d: probe usa orçamento de 1 e teto de 1 página (verificação nunca vira varredura)', async () => {
    const href = 'https://api.cf.us10-001.hana.ondemand.com/v3/audit_events?page=2';
    const chamadas = transporte([pagina([evento()], href), pagina([evento()])]);
    try {
      await check.PROBES.CF_EVENTS({
        destination: destination(), timeoutMs: 15000, now: () => new Date('2026-09-01T12:00:00Z'), logger: { info() {} },
      });
      assert.strictEqual(chamadas.length, 1, 'a probe pediu mais de uma página');
      // E a janela é de MINUTOS, não do dia inteiro.
      const url = decodeURIComponent(chamadas[0].cfg.url);
      assert.ok(url.includes('created_ats[gte]=2026-09-01T11:55:00Z'), `janela da probe inesperada: ${url}`);
    } finally { cfEvents._setHttp(null); }
  });

  // ── TC-CFE-11 — guardas de entrada do leitor ──────────────────────────────
  await it('TC-CFE-11: entradas inválidas FALHAM ALTO (budget, maxPages, timeoutMs, destination, data)', async () => {
    const base = { destination: destination(), windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z' };
    await assert.rejects(cfEvents.readWindow({ ...base }), /budget com consume/);
    await assert.rejects(cfEvents.readWindow({ ...base, budget: budget(), maxPages: 0 }), /maxPages inválido/);
    await assert.rejects(cfEvents.readWindow({ ...base, budget: budget(), timeoutMs: 0 }), /timeoutMs inválido/);
    await assert.rejects(cfEvents.readWindow({ ...base, destination: null, budget: budget() }), /destination resolvida/);
    await assert.rejects(
      cfEvents.readWindow({ ...base, windowFrom: 'nao-e-data', budget: budget() }),
      /data inválida/
    );
  });

  // ── TC-CFE-15/16 — a costura que fecha ────────────────────────────────────
  await it('TC-CFE-15: FIELD_LISTS e MAPPERS cobrem exatamente as mesmas portas', async () => {
    assert.deepStrictEqual(
      Object.keys(normalize.FIELD_LISTS).sort(),
      Object.keys(normalize.MAPPERS).sort(),
      'porta com mapper e sem vocabulário (ou o contrário): a união do catálogo de atributos ficaria incompleta em silêncio'
    );
    // E cada lista é de verdade uma lista de campos com `key` e `pick`.
    for (const [porta, lista] of Object.entries(normalize.FIELD_LISTS)) {
      assert.ok(Array.isArray(lista) && lista.length > 0, `FIELD_LISTS.${porta} vazia`);
      for (const f of lista) {
        assert.ok(typeof f.key === 'string' && f.key, `FIELD_LISTS.${porta} tem campo sem key`);
        assert.strictEqual(typeof f.pick, 'function', `FIELD_LISTS.${porta}.${f.key} sem pick`);
      }
    }
  });

  await it('TC-CFE-16: a união DERIVA do registry e não mexe no catálogo das portas antigas', async () => {
    const uniao = ruleAttributes.catalogFields().map((f) => f.key);
    // 1. Deriva: toda chave do registry está na união, e nada além dela.
    const doRegistry = [];
    const vistos = new Set();
    for (const lista of Object.values(normalize.FIELD_LISTS)) {
      for (const f of lista) { if (!vistos.has(f.key)) { vistos.add(f.key); doRegistry.push(f.key); } }
    }
    assert.deepStrictEqual(uniao, doRegistry, 'a união não é mais a projeção ordenada do FIELD_LISTS');
    // 2. Retrocompat: as chaves das portas antigas continuam primeiro e na
    //    mesma ordem — o catálogo servido a quem já usa não pode mudar.
    const antigas = [];
    const v2 = new Set();
    for (const lista of [normalize.FIELD_LISTS.AUDITLOG, normalize.FIELD_LISTS.S4_EVENTS]) {
      for (const f of lista) { if (!v2.has(f.key)) { v2.add(f.key); antigas.push(f.key); } }
    }
    assert.deepStrictEqual(uniao.slice(0, antigas.length), antigas,
      'a ordem/conteúdo do catálogo das portas antigas mudou — quem já consome veria outra lista');
    // 3. E o CF entrou de fato, ao final.
    assert.ok(uniao.includes('cfEventType') && uniao.includes('cfData'), 'o vocabulário do CF não chegou ao catálogo');
  });

  // ── TC-CFE-17 — a porta CF existe para o CATÁLOGO, não só para o mapper ──
  // Achado da revisão adversarial (2026-09-01): o domínio publicado de
  // `category`/`eventType` deriva da CANONICAL_TABLE. Sem entrada para a porta
  // CF, o construtor de regras publicava um domínio fechado que excluía 100%
  // do que o mapper emite — regra de CF não aparecia para quem monta a regra.
  await it('TC-CFE-17: a categoria e o fallback do CF estão no domínio publicado, e o fallback não diverge', async () => {
    const entrada = normalize.CANONICAL_TABLE['cf.audit'];
    assert.ok(entrada, 'a porta CF não está na CANONICAL_TABLE — o domínio publicado a exclui inteira');
    assert.strictEqual(entrada.fallback, cfNormalize.CF_FALLBACK,
      'o fallback da tabela divergiu de CF_FALLBACK — duas fontes do mesmo valor');

    const atributos = ruleAttributes.listAttributes('en');
    const categorias = (atributos.find((a) => a.key === 'category') || {}).values || [];
    assert.ok(categorias.includes('cf.audit'),
      `o domínio de category não publica 'cf.audit': ${JSON.stringify(categorias)}`);

    const tipos = (atributos.find((a) => a.key === 'eventType') || {}).values || [];
    assert.ok(tipos.includes(cfNormalize.CF_FALLBACK), `o domínio de eventType não publica o fallback do CF`);
    assert.ok(tipos.some((t) => t.startsWith('cf.') && t !== cfNormalize.CF_FALLBACK),
      'o domínio de eventType não publica nenhum tipo concreto do CF');

    // E o que o mapper produz de verdade tem de caber no que se publica: todo
    // tipo enumerado é derivável de um `type` real do CF.
    for (const t of entrada.types) {
      const cru = t.replace(/^cf\./, '');
      assert.strictEqual(cfNormalize.deriveCfEventType(`audit.${cru}`), t,
        `o tipo publicado '${t}' não é o que o mapper deriva de 'audit.${cru}'`);
    }
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
