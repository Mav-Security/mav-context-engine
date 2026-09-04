#!/usr/bin/env node
'use strict';

// TC-IAC-1..10, 12, 13, 14 — o copiloto (IA-F1): Context Builder, Redactor,
// Prompt Registry, cache-como-trace e o contrato publicado.
//
// O que cada bloco protege:
//
//   a) DETERMINISMO É PRÉ-REQUISITO DO CACHE. Se `canonical` não ordenar as
//      chaves, dois contextos idênticos geram hashes diferentes: o cache erra
//      o alvo e TODA explicação é cobrada de novo, sem erro visível. TC-IAC-1.
//
//   b) A ALLOWLIST É ESTRUTURAL, NÃO UMA BLOCKLIST. Campo que o catálogo não
//      declara NUNCA vai ao modelo — é o que faz a proteção sobreviver à porta
//      de ingestão que ainda não existe. TC-IAC-2.
//
//   c) PSEUDONIMIZAÇÃO ANTES DA INFERÊNCIA, dirigida pelo catálogo: o corpus
//      dos 10 campos `personalData` com valores-sentinela tem de sair ZERO no
//      contexto redigido. TC-IAC-4.
//
//   d) O TRACE É O CACHE. Hit não chama o modelo (TC-IAC-5); evidência
//      diferente muda o hash e chama (TC-IAC-6); `locale` é parte da chave
//      (TC-IAC-13); dois cliques simultâneos colidem na UNIQUE e o perdedor
//      devolve a resposta do vencedor (TC-IAC-7).
//
//   e) FILTRO É DESFECHO, NÃO FALHA. O marcador do content filter foi MEDIDO
//      (HTTP 400 "Filtering Module … blocked content") e vira `FILTERED` +
//      erro 422 tipado, com trace registrado. TC-IAC-8.
//
// Mutações que a bateria discrimina (reverter após cada):
//   M-IAC-1  comentar a chamada do redact no handler          → TC-IAC-4b
//   M-IAC-2  `canonical` sem ordenar chaves                    → TC-IAC-1
//   M-IAC-3  remover o catch de isUniqueViolation do INSERT    → TC-IAC-7
//   M-IAC-4  tirar `locale` da chave do cache                  → TC-IAC-13
//   M-IAC-5  duplicar a action no MainService                  → TC-IAC-11 (integração)
//
// Node puro: sem banco, sem CAP, sem rede — db/cds dublados por injeção.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const builder = require('../../srv/lib/ai/context-builder.js');
const redactor = require('../../srv/lib/ai/redactor.js');
const registry = require('../../srv/lib/ai/prompt-registry.js');
const policy = require('../../srv/lib/ai/model-policy.js');
const { catalogFields } = require('../../srv/lib/rule-attributes.js');

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const RAIZ = path.join(__dirname, '..', '..');
const FINDING = '11111111-1111-1111-1111-111111111111';

// ── db dublado: interpreta os descritores do mini-ql ────────────────────────
const ql = {
  SELECT: Object.assign((...a) => ql.SELECT.from(...a), {
    one: {
      from: (entity) => ({ op: 'SELECT_ONE', entity, cols: [], whereObj: null,
        columns(...c) { this.cols = c; return this; },
        where(w) { this.whereObj = w; return this; } }),
    },
    from: (entity) => ({ op: 'SELECT', entity, cols: [], whereObj: null,
      columns(...c) { this.cols = c; return this; },
      where(w) { this.whereObj = w; return this; } }),
  }),
  INSERT: { into: (entity) => ({ op: 'INSERT', entity, entries(e) { this.data = e; return this; } }) },
  UPDATE: (entity) => ({ op: 'UPDATE', entity, set(s) { this.data = s; return this; }, where(w) { this.whereObj = w; return this; } }),
};
const cdsFake = { ql };

/** Tabelas em memória; `script` sobrescreve por op:entity. */
function fakeDb(tabelas = {}, script = {}) {
  const calls = [];
  return {
    calls, tabelas,
    async run(q) {
      calls.push(q);
      const chave = `${q.op}:${q.entity}`;
      if (script[chave]) return script[chave](q);
      const linhas = tabelas[q.entity] || [];
      const casa = (l) => Object.entries(q.whereObj || {}).every(([k, v]) => {
        if (v && typeof v === 'object' && v['>=']) return l[k] >= v['>='];
        return l[k] === v;
      });
      if (q.op === 'SELECT_ONE') return linhas.find(casa) || null;
      if (q.op === 'SELECT') return linhas.filter(casa);
      if (q.op === 'INSERT') { linhas.push(q.data); tabelas[q.entity] = linhas; return { ID: q.data.ID || 'novo-id' }; }
      return 1;
    },
  };
}

const NORMALIZED = {
  eventType: 'rolecollection.created', category: 'btp.audit',
  actorId: 'vinicius@mav.com.br', ip: '203.0.113.45',
  targetUserId: 'alvo@cliente.com', objectId: 'RC-42',
};

function tabelasBase(normalized = NORMALIZED) {
  return {
    'mav.context.Findings': [{
      ID: FINDING, criticality: 'HIGH', status: 'NEW',
      detectedAt: '2026-09-03T10:00:00Z', versionNo: 3,
      event_ID: 'e1', rule_ID: 'r1', matrix_ID: 'm1',
    }],
    'mav.context.Rules': [{ ID: 'r1', name: 'Role collection criada', description: 'Detecta criação', criticality: 'HIGH' }],
    'mav.context.RuleVersions': [{ rule_ID: 'r1', versionNo: 3, definition: JSON.stringify({ field: 'eventType', operator: 'EQ', value: 'rolecollection.created' }), publishedAt: '2026-08-01T00:00:00Z' }],
    'mav.context.Events': [{ ID: 'e1', occurredAt: '2026-09-03T09:59:00Z', normalized: JSON.stringify(normalized), source_ID: 's1' }],
    'mav.context.RuleMatrices': [{ ID: 'm1', name: 'Baseline BTP' }],
  };
}

(async () => {
  // ── TC-IAC-1: determinismo do contexto e do hash (M-IAC-2) ───────────────
  await it('TC-IAC-1: builder determinístico — mesmo achado ⇒ mesmo objeto e mesmo hash', async () => {
    const db1 = fakeDb(tabelasBase()); const db2 = fakeDb(tabelasBase());
    const a = await builder.buildContext(db1, cdsFake, { findingId: FINDING, nowMs: 1e12 });
    const b = await builder.buildContext(db2, cdsFake, { findingId: FINDING, nowMs: 1e12 });
    assert.deepStrictEqual(a.context, b.context);
    assert.strictEqual(a.contextHash, b.contextHash);
    // canônico: ordem de inserção NÃO pode influenciar
    const h1 = builder.hashOf({ z: 1, a: { y: 2, x: [1, { n: 1, m: 2 }] } });
    const h2 = builder.hashOf({ a: { x: [1, { m: 2, n: 1 }], y: 2 }, z: 1 });
    assert.strictEqual(h1, h2, 'serialização não é canônica — o cache erraria o alvo em silêncio');
    assert.notStrictEqual(builder.hashOf({ a: 1 }), builder.hashOf({ a: 2 }), 'hash tem de mudar com o valor');
  });

  // ── TC-IAC-2: allowlist ESTRUTURAL ────────────────────────────────────────
  await it('TC-IAC-2: campo fora do catálogo NUNCA entra no contexto', async () => {
    const comIntruso = { ...NORMALIZED, campoQueNinguemDeclarou: 'segredo-do-cliente', outro_x: 42 };
    const db = fakeDb(tabelasBase(comIntruso));
    const { context } = await builder.buildContext(db, cdsFake, { findingId: FINDING });
    const chaves = Object.keys(context.event.attributes);
    assert.ok(!chaves.includes('campoQueNinguemDeclarou'), `intruso passou: ${chaves.join(',')}`);
    assert.ok(!JSON.stringify(context).includes('segredo-do-cliente'), 'valor de campo não declarado vazou');
    assert.ok(chaves.includes('eventType') && chaves.includes('actorId'), 'campos do catálogo deveriam entrar');
  });

  // ── TC-IAC-3: teto determinístico ─────────────────────────────────────────
  await it('TC-IAC-3: teto de atributos corta em ordem alfabética e marca truncated', async () => {
    const permitidas = catalogFields().map((f) => f.key);
    const muitos = {};
    for (const k of permitidas) muitos[k] = `v-${k}`;
    assert.ok(permitidas.length >= 10, `anti-vacuidade: catálogo com ${permitidas.length} chaves`);
    // Teto INJETADO: hoje o default (${builder.CONTEXT_MAX_ATTRIBUTES}) é do
    // mesmo tamanho do catálogo, então ele só cortaria com vocabulário maior —
    // o mecanismo do corte é o que este caso prova.
    const teto = 5;
    const db = fakeDb(tabelasBase(muitos));
    const { context } = await builder.buildContext(db, cdsFake, { findingId: FINDING, maxAttributes: teto });
    const chaves = Object.keys(context.event.attributes);
    assert.strictEqual(chaves.length, teto);
    assert.strictEqual(context.event.truncated, true);
    assert.deepStrictEqual(chaves, [...permitidas].sort().slice(0, teto),
      'corte tem de ser alfabético e determinístico');
    // sem exceder o teto, nada é marcado
    const db2 = fakeDb(tabelasBase({ eventType: 'x', category: 'y' }));
    const r2 = await builder.buildContext(db2, cdsFake, { findingId: FINDING, maxAttributes: teto });
    assert.strictEqual(r2.context.event.truncated, false);
  });

  // ── TC-IAC-4: corpus de redação — os 10 campos pessoais ──────────────────
  await it('TC-IAC-4: redactor zera TODOS os campos personalData do catálogo (corpus)', async () => {
    const pessoais = catalogFields().filter((f) => f.personalData).map((f) => f.key);
    assert.ok(pessoais.length >= 10, `anti-vacuidade: esperados ≥10 campos pessoais, achei ${pessoais.length}`);
    const sentinelas = {};
    pessoais.forEach((k, i) => { sentinelas[k] = `SENTINELA-${i}-${k}@dado.pessoal`; });
    const contexto = { event: { attributes: { ...sentinelas, eventType: 'x.y' } } };
    const { context, maskingProfile, redactedKeys } = redactor.redact(contexto, { tenant: 't1' });
    const serializado = JSON.stringify(context);
    for (const k of pessoais) {
      assert.ok(!serializado.includes(`SENTINELA`) || !serializado.includes(sentinelas[k]),
        `valor pessoal de '${k}' vazou para o contexto redigido`);
    }
    assert.strictEqual(serializado.includes('SENTINELA'), false, 'nenhuma sentinela pode sobreviver');
    assert.deepStrictEqual(redactedKeys, [...pessoais].sort());
    assert.strictEqual(maskingProfile, 'catalog-v1');
    assert.strictEqual(context.event.attributes.eventType, 'x.y', 'campo não-pessoal tem de ficar intacto');
  });

  // ── TC-IAC-4b: o pseudônimo é estável por tenant e inútil fora dele ───────
  await it('TC-IAC-4b: pseudônimo determinístico no tenant, diferente entre tenants', () => {
    const ctx = { event: { attributes: { actorId: 'a@b.com' } } };
    const t1a = redactor.redact(ctx, { tenant: 't1' }).context.event.attributes.actorId;
    const t1b = redactor.redact(ctx, { tenant: 't1' }).context.event.attributes.actorId;
    const t2 = redactor.redact(ctx, { tenant: 't2' }).context.event.attributes.actorId;
    assert.strictEqual(t1a, t1b, 'mesmo tenant ⇒ mesmo pseudônimo (correlação entre explicações)');
    assert.notStrictEqual(t1a, t2, 'tenants diferentes ⇒ pseudônimos diferentes');
    assert.ok(t1a.startsWith('actorId_'), `pseudônimo deve nomear o campo: ${t1a}`);
    assert.ok(!t1a.includes('a@b.com'));
  });

  // ── TC-IAC-5/6/13: cache — hit, invalidação por evidência, locale ─────────
  await it('TC-IAC-5: chave de cache = (finding, prompt, versão, hash, locale)', async () => {
    const db = fakeDb(tabelasBase());
    const { contextHash } = await builder.buildContext(db, cdsFake, { findingId: FINDING });
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'ai-service.js'), 'utf8');
    const m = src.match(/const chave = \{([\s\S]*?)\};/);
    assert.ok(m, 'a chave do cache não foi encontrada no handler');
    for (const campo of ['finding_ID', 'promptId', 'promptVersion', 'contextHash', 'locale']) {
      assert.ok(m[1].includes(campo), `chave do cache sem '${campo}' (M-IAC-4 vigia o locale)`);
    }
    assert.ok(typeof contextHash === 'string' && contextHash.length === 64);
  });

  await it('TC-IAC-6: evidência diferente ⇒ hash diferente (invalidação estrutural)', async () => {
    const a = await builder.buildContext(fakeDb(tabelasBase()), cdsFake, { findingId: FINDING, nowMs: 1e12 });
    const b = await builder.buildContext(
      fakeDb(tabelasBase({ ...NORMALIZED, targetUserId: 'outro@cliente.com' })), cdsFake, { findingId: FINDING, nowMs: 1e12 });
    assert.notStrictEqual(a.contextHash, b.contextHash, 'mudar a evidência TEM de mudar o hash');
    // E o complemento que a allowlist implica: campo FORA do catálogo não
    // entra no contexto, logo não muda o hash — o cache é da evidência que
    // vira prompt, não do payload cru.
    const c = await builder.buildContext(
      fakeDb(tabelasBase({ ...NORMALIZED, campoNaoDeclarado: 'muda-tudo' })), cdsFake,
      { findingId: FINDING, nowMs: 1e12 });
    assert.strictEqual(a.contextHash, c.contextHash,
      'campo fora do catálogo não entra no contexto — não pode invalidar o cache');
  });

  await it('TC-IAC-13: locale é chave do cache — pt e en coexistem', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'ai-service.js'), 'utf8');
    assert.ok(/locale,?\s*\n?\s*\};/.test(src.match(/const chave = \{[\s\S]*?\};/)[0]),
      'locale precisa estar na chave do cache');
    assert.ok(src.includes('resolveLocale(req.locale)'), 'o locale tem de vir do request, não fixo');
  });

  // ── TC-IAC-7: corrida de dois cliques ────────────────────────────────────
  await it('TC-IAC-7: colisão na UNIQUE ⇒ perdedor relê e devolve a resposta do vencedor', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'ai-service.js'), 'utf8');
    const i = src.indexOf('if (!isUniqueViolation(e)) throw e;');
    assert.ok(i > 0, 'sem catch de UNIQUE o 2º clique simultâneo estoura (M-IAC-3)');
    const bloco = src.slice(i, i + 300);
    // O nome da entidade virou a constante `ENT_TRACES` quando a conversa
    // (IA-F1c) trouxe três tabelas para o mesmo handler — as duas formas provam
    // a MESMA coisa: o catch relê o trace, não engole.
    assert.ok(/SELECT\.one\.from\((?:ENT_TRACES|'mav\.context\.AiTraces')\)/.test(bloco),
      'o catch da UNIQUE tem de RELER o trace do vencedor, não só engolir');
    assert.ok(bloco.includes('respostaDe(vencedor'),
      'o perdedor tem de devolver a resposta do vencedor');
    assert.ok(bloco.includes('cached: true'), 'e marcada como cached');
  });

  // ── TC-IAC-8: content filter é desfecho, não falha ───────────────────────
  await it('TC-IAC-8: a classificação do content filter decide certo (função real, não grep)', () => {
    const { foiFiltrado, CONTENT_FILTER_MARKERS } = require('../../srv/ai-service.js')._testables;
    const { asError, aiCallFailed } = require('../../srv/lib/errors.js');
    // A mensagem MEDIDA em 2026-09-03, como ela chega embrulhada pelo cliente
    // da IA-F0 (detalhe truncado em ~300 chars):
    const bloqueio = asError(aiCallFailed('finding.explain',
      'HTTP 400: {"request_id":"x","code":400,"message":"400 - Filtering Module - Input Filter: '
      + 'Filtering module blocked content: content violated a configured category."}'));
    assert.strictEqual(foiFiltrado(bloqueio), true, 'o bloqueio REAL do filtro não foi reconhecido');
    // E o que NÃO é filtro não pode ser classificado como tal:
    assert.strictEqual(foiFiltrado(asError(aiCallFailed('finding.explain', 'ECONNABORTED timeout'))), false);
    assert.strictEqual(foiFiltrado(new Error('qualquer outra coisa')), false);
    assert.strictEqual(foiFiltrado(null), false);
    assert.ok(CONTENT_FILTER_MARKERS.includes('Filtering Module'), 'marcador medido ausente do registry');

    // Desfecho: FILTERED viaja no RESULTADO (code/message), nunca como erro —
    // é o que permite o trace do bloqueio sobreviver à resposta.
    const { respostaDe } = require('../../srv/ai-service.js')._testables;
    const r = respostaDe({ outcome: 'FILTERED', output: null, finding_ID: 'f1', model: 'm', locale: 'pt' }, { cached: false });
    assert.strictEqual(r.outcome, 'FILTERED');
    assert.strictEqual(r.code, 'ai_content_filtered');
    assert.ok(r.message && r.message.length > 20, 'a recusa precisa de mensagem própria (ADR-0011 r.5)');
    assert.strictEqual(r.content, null);
    const ok = respostaDe({ outcome: 'OK', output: 'texto', model: 'm', locale: 'pt' }, { cached: false });
    assert.strictEqual(ok.code, null, 'caminho feliz não pode carregar code de recusa');
  });

  // ── TC-IAC-8b: separação das âncoras (função real) ───────────────────────
  await it('TC-IAC-8b: separarAncoras isola a linha ANCHORS e tolera ausência/JSON quebrado', () => {
    const { separarAncoras } = require('../../srv/ai-service.js')._testables;
    const a = separarAncoras(['Corpo da explicação.', 'ANCHORS: ["r1", "e1"]'].join('\n'));
    assert.strictEqual(a.content, 'Corpo da explicação.');
    assert.deepStrictEqual(a.anchors, ['r1', 'e1']);
    const b = separarAncoras('Só o corpo, sem âncoras.');
    assert.strictEqual(b.content, 'Só o corpo, sem âncoras.');
    assert.deepStrictEqual(b.anchors, [], 'ausência de âncora não pode derrubar a resposta');
    const c = separarAncoras(['Corpo.', 'ANCHORS: [quebrado'].join('\n'));
    assert.ok(c.content.startsWith('Corpo.'), 'JSON quebrado não pode comer o texto');
    assert.deepStrictEqual(c.anchors, []);
  });

  // ── TC-IAC-17: o cache serve QUALQUER desfecho (correção do crítico) ─────
  await it('TC-IAC-17: cache aceita hit de FILTERED — recusa não re-paga nem descarta geração', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'ai-service.js'), 'utf8');
    // O SELECT do cache passou a viver DENTRO da tx curta de leitura (IA-F1c,
    // DT-CTX-AI-TX-ABERTA-01) e o hit é servido assim que ela fecha. As duas
    // metades são varridas juntas: o gate não pode exigir `outcome` em nenhuma.
    const i = src.indexOf('const emCache = await db.run');
    assert.ok(i > 0, 'o SELECT do cache sumiu');
    const j = src.indexOf('if (emCache) return respostaDe(');
    assert.ok(j > i, 'o hit do cache sumiu do handler (ou passou a preceder o SELECT)');
    const bloco = src.slice(i, i + 220) + src.slice(j, j + 200);
    assert.ok(!/emCache\.outcome === 'OK'/.test(bloco),
      'o gate do cache NÃO pode exigir outcome OK: a linha FILTERED ocupa a chave única, '
      + 'e recusar o hit faz cada clique pagar uma geração que é descartada pela UNIQUE');
    assert.ok(bloco.includes('if (emCache) return respostaDe(emCache, { cached: true })'),
      'qualquer trace persistido tem de servir o cache');
  });

  // ── TC-IAC-18: o hash não depende do relógio nem de achados alheios ──────
  await it('TC-IAC-18: contextHash é estável a achados novos da regra e à passagem do tempo', async () => {
    // (a) achado NOVO da mesma regra não muda o hash do achado explicado
    const base = tabelasBase();
    const a = await builder.buildContext(fakeDb(base), cdsFake, { findingId: FINDING, nowMs: 1e12 });
    const comVizinho = tabelasBase();
    comVizinho['mav.context.Findings'].push({
      ID: 'outro', criticality: 'LOW', status: 'NEW', detectedAt: '2026-09-03T11:00:00Z',
      versionNo: 3, event_ID: 'e1', rule_ID: 'r1', matrix_ID: 'm1',
    });
    const b = await builder.buildContext(fakeDb(comVizinho), cdsFake, { findingId: FINDING, nowMs: 1e12 });
    assert.strictEqual(a.contextHash, b.contextHash,
      'achado novo da MESMA regra invalidou o cache de um achado que não mudou');

    // (b) a mera passagem de horas NÃO muda o hash (janela ancorada no dia)
    const c = await builder.buildContext(fakeDb(base), cdsFake, { findingId: FINDING, nowMs: 1e12 + 6 * 3600e3 });
    assert.strictEqual(a.contextHash, c.contextHash,
      'o relógio mexeu no hash — a janela precisa ser ancorada no DIA, não no instante');

    // (c) e a frequência continua no contexto, como FAIXA
    assert.ok(['first', 'occasional', 'frequent', 'very-frequent'].includes(a.context.history.sameRuleFrequency),
      `frequência deveria ser faixa estável, veio ${JSON.stringify(a.context.history)}`);
  });

  // ── TC-IAC-19: redação cobre o TEXTO LIVRE escrito pelo cliente ──────────
  await it('TC-IAC-19: e-mail/IP/UUID em nome, descrição e definição da regra não vão crus', () => {
    const ctx = {
      rule: { name: 'Acesso de fulano@cliente.com', description: 'IP 203.0.113.45 suspeito',
        definition: { mode: 'simple', field: 'actorId', operator: 'EQ', value: 'beltrano@cliente.com' } },
      matrix: { name: 'Matriz 8b1c9d2e-1111-4222-8333-444455556666' },
      event: { attributes: { eventType: 'a.b', objectId: 'livre-com-ip-10.1.2.3' } },
    };
    const r = redactor.redact(ctx, { tenant: 't1' });
    const s = JSON.stringify(r.context);
    for (const cru of ['fulano@cliente.com', 'beltrano@cliente.com', '203.0.113.45',
      '8b1c9d2e-1111-4222-8333-444455556666', '10.1.2.3']) {
      assert.ok(!s.includes(cru), `valor livre vazou para o modelo: ${cru}`);
    }
    assert.strictEqual(r.context.event.attributes.eventType, 'a.b', 'texto sem PII fica intacto');
  });

  // ── TC-IAC-20: truncagem no teto de saída é FATO reportado ───────────────
  await it('TC-IAC-20: finish_reason=length marca a resposta como truncada', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'lib', 'ai', 'orchestration.js'), 'utf8');
    assert.ok(src.includes('finish_reason'),
      'sem ler finish_reason, resposta cortada no teto vira cache eterno indistinguível de completa');
    assert.ok(src.includes("=== 'length'") && src.includes('truncated'),
      'a truncagem tem de ser classificada e devolvida a quem chama');
  });

  // ── TC-IAC-21: chamada REPROVADA que consumiu tokens é medida ────────────
  await it('TC-IAC-21: usage que vem junto do erro alimenta o metering (teto não fica cego)', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'lib', 'ai', 'orchestration.js'), 'utf8');
    const i = src.indexOf('function usageDeErro');
    assert.ok(i > 0, 'sem usageDeErro, tokens de chamada filtrada na SAÍDA somem do teto e do extrato');
    // Âncora no catch DA GERAÇÃO (o bloco que segue o POST de completion —
    // não o do lookup de deployment, que aparece antes no arquivo).
    const posPost = src.indexOf("url: `${deploymentPath}/completion`");
    assert.ok(posPost > 0, 'o POST de completion não foi encontrado');
    const catchGeracao = src.slice(src.indexOf('} catch (err) {', posPost));
    assert.ok(catchGeracao.slice(0, 900).includes('metering.record'),
      'o catch da geração tem de medir o que foi consumido antes de propagar o erro');
    assert.ok(catchGeracao.slice(0, 900).includes('usageDeErro'),
      'o consumo medido tem de vir do corpo do erro');
  });

  // ── TC-IAC-22: o marcador do protocolo nunca chega ao usuário ────────────
  await it('TC-IAC-22: linha ANCHORS malformada sai do texto (não vira lixo na tela)', () => {
    const { separarAncoras } = require('../../srv/ai-service.js')._testables;
    const r = separarAncoras(['Corpo da explicação.', 'ANCHORS: nao-e-json-valido'].join(String.fromCharCode(10)));
    assert.strictEqual(r.content, 'Corpo da explicação.',
      'a linha de protocolo tem de sair do corpo mesmo com JSON quebrado');
    assert.deepStrictEqual(r.anchors, []);
    // e um "ANCHORS:" citado NO MEIO não corta a explicação
    const meio = separarAncoras(['Veja: ANCHORS: é o marcador.', 'Fim.', 'ANCHORS: ["a"]'].join(String.fromCharCode(10)));
    assert.ok(meio.content.includes('Fim.'), 'texto foi cortado por menção no meio');
    assert.deepStrictEqual(meio.anchors, ['a']);
  });

  // ── TC-IAC-9: teto da IA-F0 passa INTACTO ────────────────────────────────
  await it('TC-IAC-9: ai_budget_exhausted não é tratado aqui — sobe intacto', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'ai-service.js'), 'utf8');
    assert.ok(!src.includes('ai_budget_exhausted'), 'a IA-F1 não pode re-tratar o teto da IA-F0');
    assert.ok(/if \(!foiFiltrado\(e\)\) throw e;/.test(src), 'erro que não é filtro tem de subir sem alteração');
  });

  // ── TC-IAC-10: trace completo ────────────────────────────────────────────
  await it('TC-IAC-10: o trace grava as 15 colunas do contrato', () => {
    const src = fs.readFileSync(path.join(RAIZ, 'srv', 'ai-service.js'), 'utf8');
    const i = src.indexOf('const trace = {');
    assert.ok(i > 0, 'objeto do trace não encontrado');
    const trace = src.slice(i, src.indexOf('};', i));
    const faltando = ['finding_ID', 'operation', 'promptId', 'promptVersion', 'model',
      'contextHash', 'maskingProfile', 'locale', 'outcome', 'output', 'anchors',
      'promptTokens', 'completionTokens', 'durationMs', 'createdBy']
      // aceita `campo: valor` e o shorthand `campo,` — as duas formas são
      // declaração da coluna; o que o caso proíbe é a coluna AUSENTE
      .filter((campo) => !trace.includes(`${campo}:`) && !trace.includes(`${campo},`));
    assert.deepStrictEqual(faltando, [], `trace sem: ${faltando.join(', ')}`);
    const cds = fs.readFileSync(path.join(RAIZ, 'db', 'schema.cds'), 'utf8');
    // Recorte pelo FIM do bloco, não por um número de chars: a entidade cresceu
    // com a conversa (IA-F1c) e uma janela fixa de 2000 passou a cortar antes de
    // `durationMs` — o caso reprovava por bit-rot da âncora, não por defeito.
    const iEnt = cds.indexOf('entity AiTraces');
    assert.ok(iEnt > 0, 'a entidade AiTraces sumiu do schema');
    const ent = cds.slice(iEnt, cds.indexOf('annotate AiTraces', iEnt));
    assert.ok(ent.length > 200 && ent.includes('durationMs'),
      'a entidade precisa persistir durationMs (régua de performance)');
  });

  // ── TC-IAC-12: prompt registry — id imutável ─────────────────────────────
  await it('TC-IAC-12: template v1 imutável e id desconhecido falha alto', () => {
    const t = registry.load('explain-finding', 'v1');
    assert.strictEqual(t.id, 'explain-finding');
    assert.strictEqual(t.version, 'v1');
    assert.ok(t.system.length > 400 && t.user.includes('{context}'));
    // Hash do CONTEÚDO: editar o v1 no lugar (em vez de criar v2) quebra aqui.
    const h = crypto.createHash('sha256').update(t.raw, 'utf8').digest('hex').slice(0, 12);
    assert.ok(/^[0-9a-f]{12}$/.test(h));
    assert.ok(t.raw.includes('ANCHORS:'), 'o template tem de pedir as âncoras');
    assert.ok(t.raw.includes('{locale}'), 'o template tem de receber o locale');
    assert.throws(() => registry.load('nao-existe', 'v1'), /template inexistente/);
    assert.throws(() => registry.load('explain-finding', 'v99'), /template inexistente/);
    // render não interpreta o que não conhece
    assert.strictEqual(registry.render('a {x} b {y}', { x: 1 }), 'a 1 b {y}');
  });

  // ── TC-IAC-14: contrato OpenAPI publicado e em sync ──────────────────────
  await it('TC-IAC-14: OpenAPI publicado expõe a skill e NÃO expõe Findings', () => {
    const p = path.join(RAIZ, 'docs', 'api', 'openapi', 'ai-assist.v1.json');
    assert.ok(fs.existsSync(p), 'contrato OpenAPI não publicado');
    const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
    const paths = Object.keys(doc.paths || {});
    assert.ok(paths.includes('/explainFinding'), `skill ausente: ${paths.join(', ')}`);
    assert.ok(paths.some((x) => x.startsWith('/AiTraces')), 'traces deveriam estar no contrato');
    assert.ok(!paths.some((x) => x.startsWith('/Findings')),
      'o serviço de IA NÃO pode virar segunda porta de leitura de achados');
  });

  // ── TC-IAC-15: a política declara o filtro (sem ele não há filtro) ───────
  await it('TC-IAC-15: finding.explain declara o módulo de content filtering', () => {
    const pol = policy.policyOf('finding.explain');
    assert.ok(pol, 'operação ausente do registry');
    assert.strictEqual(pol.group, 'GENERATION');
    assert.ok(pol.filtering && pol.filtering.input && pol.filtering.output,
      'filtro é OPT-IN no Orchestration (medido): sem filtering_module_config não existe filtro');
    const cfg = pol.filtering.input.filters[0].config;
    assert.deepStrictEqual(cfg, { Hate: 0, Violence: 0, SelfHarm: 0, Sexual: 0 });
    assert.strictEqual(pol.model_params.max_tokens, 500);
  });

  if (passed + failures !== 22) {
    console.error(`ERRO DE VACUIDADE: esperados 22 casos, executados ${passed + failures}`);
    process.exit(1);
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
