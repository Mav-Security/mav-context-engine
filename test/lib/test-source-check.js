#!/usr/bin/env node
'use strict';

// TC-F7-13 — verificação de destination de fonte (`checkSourceDestination`).
//
// O que esta suíte protege, e por que cada bloco existe:
//
//   a) AS TRÊS CAMADAS SÃO DISCRIMINÁVEIS. O valor da ação não é dizer "não
//      funcionou": é dizer QUAL das três falhou, porque cada uma manda o
//      cliente para um lugar diferente (corrigir a Additional Property, parar
//      e esperar o conector, ou mexer na credencial no cockpit). Um resultado
//      que colapse as três num "erro" genérico passa em qualquer teste de
//      caminho feliz e é inútil na tela — daí cada camada ter caso próprio,
//      com `stage` E `code` conferidos.
//
//   b) FALHA DE VERIFICAÇÃO NÃO É EXCEÇÃO, MAS EXCEÇÃO CONTINUA EXCEÇÃO. Os
//      dois lados são testados: as camadas devolvem resultado (o wizard mostra
//      inline), enquanto contexto de assinante ausente e destination
//      inexistente LANÇAM tipado (o wizard mostra caixa de erro). Trocar um
//      pelo outro é justamente o defeito que a tela não denuncia sozinha.
//
//   c) A CAMADA 3 É UMA CHAMADA REAL, LOGO PRECISA DE COLEIRA. Orçamento de 1
//      página, uma página só, janela de minutos e teto de tempo próprio: sem
//      isso a "verificação" viraria varredura no caminho de request.
//
// Node puro, sem BTP: `resolve` e `readWindow` entram por injeção (mesmo
// formato de `scan.js`). Os dois casos que provam o contrato de exceção usam o
// resolvedor REAL, com o lookup do SDK stubado pelos hooks de destinations.js —
// ali o que se quer provar é o comportamento do ponto único, não o do stub.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const check = require('../../srv/connectors/check.js');
const destinations = require('../../srv/lib/destinations.js');
const { IMPLEMENTED_CONNECTOR_TYPES } = require('../../srv/connectors/index.js');
const { MAPPERS } = require('../../srv/connectors/normalize.js');
const { READERS } = require('../../srv/connectors/readers.js');
const { PUSH_TYPES } = require('../../srv/connectors/push.js');
const scan = require('../../srv/connectors/scan.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const NOW = new Date('2026-08-10T12:00:00.000Z');
const now = () => new Date(NOW.getTime());

/**
 * Destination resolvida no shape que `resolveSourceDestination` devolve — com
 * `clientSecret` dentro, de propósito: é o que o SDK entrega, e o caso de
 * vazamento confere que ele não sai pela API.
 */
const resolvedDestination = (connectorType) => ({
  connectorType,
  destination: {
    name: 'Central_Audit_Log_Service',
    url: 'https://auditlog.example',
    clientSecret: 'NAO-PODE-SAIR-DAQUI',
    originalProperties: { destinationConfiguration: { 'MAV.connectorType': connectorType } },
  },
  properties: { 'MAV.connectorType': connectorType },
});

/** Erro tipado do produto (o que `asError` produz). */
function typed(code, status) {
  const e = new Error(`erro de teste: ${code}`);
  e.code = code;
  e.status = status;
  return e;
}

/** Erro do axios como o http-client o repassa: `response.status` na raiz. */
function axiosError(status) {
  const e = new Error(`Request failed with status code ${status}`);
  e.isAxiosError = true;
  e.code = status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST';
  e.response = { status };
  return e;
}

/** `ErrorWithCause` do SDK: é assim que o SEGREDO ERRADO chega (token OAuth). */
function errorWithCause(message, cause) {
  const e = new Error(message);
  e.name = 'ErrorWithCause';
  e.cause = cause;
  return e;
}

/** Chamada padrão com dependências injetadas. */
function run(deps, opts) {
  return check.checkSourceDestination('Central_Audit_Log_Service', {
    subdomain: 'customer-consumer-subaccount',
    now,
    logger: { info() {}, warn() {}, error() {} },
    deps,
    ...opts,
  });
}

(async () => {
  // ── Invariante estrutural: PROBES × conectores implementados ──────────────
  // Vale o mesmo raciocínio do TC-F7-12: a promessa ao cliente e o que o
  // produto entrega não podem divergir. Conector novo sem leitura de prova
  // faria a verificação reprovar uma destination legítima com
  // `connector_not_available`; prova sem conector faria o inverso.
  await it('TC-F7-13a: PROBES e IMPLEMENTED_CONNECTOR_TYPES cobrem exatamente os mesmos tipos', () => {
    assert.deepStrictEqual(
      Object.keys(check.PROBES).sort(),
      [...IMPLEMENTED_CONNECTOR_TYPES].sort(),
      'registry de leituras de prova divergiu do registry de conectores'
    );
  });

  // ── TC-OCP-3: as projeções de conector cobrem os mesmos tipos ───────────
  //
  // Os quatro registros — leitor (READERS), normalizador (MAPPERS), prova de
  // conexão (PROBES) e a lista que o catálogo publica (IMPLEMENTED) — saem
  // hoje da MESMA composição de descritores, então a paridade entre eles é
  // derivada, não coincidência a vigiar. O que este caso guarda é a FACHADA:
  // que `readers.js`, `normalize.js`, `check.js`, `push.js` e `index.js`
  // continuem projetando a composição, e não uma cópia que envelheça ao lado.
  // O que uma origem nova exige de verdade está em TC-ADP-7, que a acrescenta
  // a uma cópia do produto e executa os consumidores reais.
  // `deepStrictEqual` de chaves ordenadas dá a bidirecionalidade de graça:
  // sobra e falta acusam igual.
  await it('TC-OCP-3: os registries de conector cobrem os mesmos tipos, por REGIME', () => {
    const esperado = [...IMPLEMENTED_CONNECTOR_TYPES].sort();
    const pull = Object.keys(READERS).sort();
    const push = Object.keys(PUSH_TYPES).sort();

    // Todo tipo implementado precisa de NORMALIZADOR e de PROVA, venha por
    // qual porta vier: sem mapper a ingestão recusa o evento já recebido; sem
    // probe o wizard reprova uma fonte legítima.
    assert.deepStrictEqual(Object.keys(MAPPERS).sort(), esperado,
      'registry de normalizadores divergiu do registry de conectores');

    // Já LEITOR e PORTA PUSH são por REGIME e se excluem — desde a F4b a lista
    // implementada é a UNIÃO dos dois, e exigir `READERS ≡ IMPLEMENTED` (como
    // esta asserção fazia até 2026-08-19) obrigaria toda fonte push a ter um
    // leitor que ela por definição não tem.
    assert.deepStrictEqual([...new Set([...pull, ...push])].sort(), esperado,
      'a união pull ∪ push divergiu do registry de conectores');
    assert.deepStrictEqual(pull.filter((t) => push.includes(t)), [],
      'um tipo está nos DOIS regimes — pull e push se excluem por fonte');

    // E o registry que o EXECUTOR realmente consome é este mesmo objeto — não
    // uma cópia que poderia envelhecer sem ninguém ver.
    assert.deepStrictEqual(Object.keys(scan.defaultDeps.readers).sort(), pull,
      'o executor SCAN despacha por um registry diferente do exportado');
  });

  // ── Caminho feliz ─────────────────────────────────────────────────────────

  await it('TC-F7-13b: caminho feliz devolve ok + connectorType + instante + diagnóstico', async () => {
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }),
    });
    assert.strictEqual(r.ok, true, `esperava ok, veio ${JSON.stringify(r)}`);
    assert.strictEqual(r.stage, 'CREDENTIAL', 'ok tem de significar que a última camada foi alcançada');
    assert.strictEqual(r.connectorType, 'AUDITLOG');
    assert.strictEqual(r.code, '', 'sucesso não carrega código de erro');
    assert.strictEqual(r.destinationName, 'Central_Audit_Log_Service');
    assert.strictEqual(r.checkedAt, NOW.toISOString());
    assert.ok(r.message && r.message.includes('Central_Audit_Log_Service'), 'diagnóstico de sucesso vazio ou mudo');
  });

  await it('TC-F7-13c: zero registro na janela é SUCESSO (o que prova é a resposta, não o dado)', async () => {
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }),
    });
    assert.strictEqual(r.ok, true, 'subaccount silenciosa seria reprovada — quase todas são');
  });

  await it('TC-F7-13d: a leitura de prova é MÍNIMA — 1 página, orçamento 1, janela de minutos, teto próprio', async () => {
    let visto = null;
    await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async (opts) => {
        visto = opts;
        opts.budget.consume(1);
        return { records: [], pages: 1, total: 0, truncated: false };
      },
    });
    assert.ok(visto, 'a camada 3 não chegou a ler');
    assert.strictEqual(visto.maxPages, 1, 'verificação não pode paginar');
    assert.strictEqual(visto.timeoutMs, check.SOURCE_CHECK_TIMEOUT_MS, 'usou o teto do worker no caminho de request');
    assert.ok(visto.timeoutMs <= 30000, `teto de ${visto.timeoutMs} ms é humanamente longo demais para uma tela ocupada`);
    const minutos = (new Date(visto.windowTo) - new Date(visto.windowFrom)) / 60000;
    assert.strictEqual(minutos, check.SOURCE_CHECK_WINDOW_MINUTES, `janela de ${minutos} min`);
    assert.strictEqual(new Date(visto.windowTo).toISOString(), NOW.toISOString());
    assert.throws(() => visto.budget.consume(1), (e) => e.code === 'SOURCE_CHECK_BUDGET',
      'o orçamento aceitou uma segunda página — verificação viraria varredura');
  });

  await it('TC-F7-13e: teto de páginas com handle pendente é SUCESSO (a origem respondeu 200)', async () => {
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => {
        const e = new Error('readWindow atingiu maxPages=1 com handle pendente');
        e.code = 'CONNECTOR_MAX_PAGES';
        e.truncated = true;
        throw e;
      },
    });
    assert.strictEqual(r.ok, true, 'tenant movimentado seria reprovado justamente por ter dados');
  });

  await it('TC-F7-13f0: o objeto devolvido casa EXATAMENTE com o tipo do contrato', async () => {
    // O handler devolve um objeto simples e o CAP o molda pelo tipo declarado:
    // campo a mais é descartado em silêncio, campo a menos vira null. Ou seja,
    // uma divergência de nome aqui não quebra nada — só faz a tela receber um
    // veredito vazio. Este é o único ponto que confere os dois lados.
    const cdsText = fs.readFileSync(path.resolve(__dirname, '../../srv/service.cds'), 'utf8');
    const bloco = cdsText.match(/type SourceCheckResult \{([^}]*)\}/);
    assert.ok(bloco, 'tipo SourceCheckResult não encontrado em srv/service.cds');
    const doContrato = [...bloco[1].matchAll(/^\s*([A-Za-z][A-Za-z0-9_]*)\s*:/gm)].map((m) => m[1]).sort();
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }),
    });
    assert.deepStrictEqual(Object.keys(r).sort(), doContrato,
      'handler e contrato CDS divergiram');
  });

  await it('TC-F7-13f: o resultado não carrega credencial da destination', async () => {
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => ({ records: [], pages: 1, total: 0, truncated: false }),
    });
    const serializado = JSON.stringify(r);
    for (const segredo of ['clientSecret', 'NAO-PODE-SAIR-DAQUI', 'auditlog.example']) {
      assert.ok(!serializado.includes(segredo), `o resultado vazou '${segredo}'`);
    }
  });

  // ── Camada 1 — DESTINATION ────────────────────────────────────────────────

  await it('TC-F7-13g: camada 1 (sem contrato MAV.*) → resultado, stage DESTINATION, sem tentar ler', async () => {
    let leu = false;
    const r = await run({
      resolve: async () => { throw typed('destination_missing_contract', 422); },
      readWindow: async () => { leu = true; return {}; },
    });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.stage, 'DESTINATION', `stage errado: ${r.stage}`);
    assert.strictEqual(r.code, 'destination_missing_contract');
    assert.strictEqual(r.connectorType, null, 'sem contrato não há tipo a declarar');
    assert.ok(r.message.includes('MAV.connectorType'), 'o diagnóstico não diz o que falta');
    assert.strictEqual(leu, false, 'leu o sistema de origem depois de a camada 1 falhar');
  });

  await it('TC-F7-13h: lookup pendurado é resultado (indisponibilidade), não exceção', async () => {
    const r = await run({
      resolve: async () => { throw typed('CONNECTOR_DESTINATION_TIMEOUT'); },
      readWindow: async () => ({}),
    });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.stage, 'DESTINATION');
    assert.strictEqual(r.code, 'source_check_timeout');
  });

  // ── Camada 2 — CONNECTOR ──────────────────────────────────────────────────

  await it('TC-F7-13i: camada 2 (tipo sem conector) → resultado, stage CONNECTOR, sem tentar ler', async () => {
    let leu = false;
    const r = await run({
      resolve: async () => resolvedDestination('S4_PRIVATE'),
      readWindow: async () => { leu = true; return {}; },
    });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.stage, 'CONNECTOR', `stage errado: ${r.stage}`);
    assert.strictEqual(r.code, 'connector_not_available');
    assert.strictEqual(r.connectorType, 'S4_PRIVATE', 'o tipo lido tem de aparecer — é o que o cliente vai perguntar');
    assert.strictEqual(leu, false, 'tentou ler um sistema para o qual não existe leitor');
  });

  // ── Camada 3 — CREDENTIAL ─────────────────────────────────────────────────

  await it('TC-F7-13j: camada 3 (401 do sistema de origem) → resultado com o motivo, não exceção', async () => {
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => { throw axiosError(401); },
    });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.stage, 'CREDENTIAL', `stage errado: ${r.stage}`);
    assert.strictEqual(r.code, 'source_check_read_failed');
    assert.strictEqual(r.connectorType, 'AUDITLOG');
    assert.ok(r.message.includes('HTTP 401'), `diagnóstico sem o status: ${r.message}`);
  });

  await it('TC-F7-13k: segredo errado (falha ao montar headers) é reconhecido pela cadeia `cause`', async () => {
    // É o caso MAIS COMUM de todos e o menos óbvio: o token OAuth falha ANTES
    // da requisição, e o status real só existe em `.cause`. Sem a travessia,
    // o cliente leria "falha de rede" para uma senha errada.
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => { throw errorWithCause('Failed to build headers.', axiosError(401)); },
    });
    assert.strictEqual(r.code, 'source_check_read_failed');
    assert.ok(r.message.includes('HTTP 401'), `a causa não foi percorrida: ${r.message}`);
  });

  await it('TC-F7-13l: 403 e 404 recebem diagnósticos DIFERENTES (mandam a lugares diferentes)', async () => {
    const r403 = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => { throw axiosError(403); },
    });
    const r404 = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => { throw axiosError(404); },
    });
    assert.ok(r403.message.includes('HTTP 403'));
    assert.ok(r404.message.includes('HTTP 404'));
    assert.notStrictEqual(r403.message, r404.message, 'permissão e URL errada não podem ler igual');
  });

  await it('TC-F7-13m: timeout da leitura tem código PRÓPRIO (a reação do cliente é outra)', async () => {
    const e = new Error('timeout of 15000ms exceeded');
    e.code = 'ECONNABORTED';   // axios usa ECONNABORTED, não ETIMEDOUT
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => { throw e; },
    });
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.stage, 'CREDENTIAL');
    assert.strictEqual(r.code, 'source_check_timeout', 'timeout confundido com credencial errada');
    assert.ok(r.message.includes(String(check.SOURCE_CHECK_TIMEOUT_MS)), 'o diagnóstico não diz qual teto estourou');
  });

  await it('TC-F7-13n: falha sem status HTTP não inventa diagnóstico', async () => {
    const e = new Error('getaddrinfo ENOTFOUND');
    e.code = 'ENOTFOUND';
    const r = await run({
      resolve: async () => resolvedDestination('AUDITLOG'),
      readWindow: async () => { throw e; },
    });
    assert.strictEqual(r.code, 'source_check_read_failed');
    assert.ok(r.message.includes('ENOTFOUND'), `perdeu o único dado que havia: ${r.message}`);
    assert.ok(!/HTTP \d/.test(r.message), 'inventou um status que ninguém devolveu');
  });

  // ── Exceção continua exceção ──────────────────────────────────────────────
  // Estes dois usam o resolvedor REAL: o que se prova é o contrato do ponto
  // único do ADR-0023, e um stub provaria apenas o próprio stub.

  await it('TC-F7-13o: sem contexto de assinante LANÇA tipado e nem tenta resolver', async () => {
    destinations._clearCache();
    destinations._setUaaDomain('auth.x');
    let tentou = false;
    destinations._setLookup(async () => { tentou = true; return null; });
    try {
      await check.checkSourceDestination('Central_Audit_Log_Service', { now });
      assert.fail('verificou sem saber de qual subaccount — o provider entraria no caminho');
    } catch (e) {
      assert.strictEqual(e.code, 'destination_tenant_context_required',
        `esperava recusa tipada, veio '${e.code}' (${e.message})`);
      assert.strictEqual(tentou, false, 'tentou o lookup antes de recusar');
    } finally {
      destinations._setLookup(null);
      destinations._setUaaDomain(null);
      destinations._clearCache();
    }
  });

  await it('TC-F7-13p: destination inexistente LANÇA 404 (não é desfecho de verificação)', async () => {
    destinations._clearCache();
    destinations._setUaaDomain('auth.x');
    destinations._setLookup(async () => null);   // contrato medido do SDK
    try {
      await check.checkSourceDestination('Fantasma', { subdomain: 'customer-consumer-subaccount', now });
      assert.fail('destination inexistente virou resultado — a tela mostraria isso como "conexão com problema"');
    } catch (e) {
      assert.strictEqual(e.code, 'destination_not_found');
      assert.strictEqual(e.status, 404);
    } finally {
      destinations._setLookup(null);
      destinations._setUaaDomain(null);
      destinations._clearCache();
    }
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
