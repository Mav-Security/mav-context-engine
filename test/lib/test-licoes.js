#!/usr/bin/env node
'use strict';

// TC-CTX-11 — as lições L1–L10 do PLAN §1.4 como suíte: 1 caso por lição.
//
// POR QUE ESTA SUÍTE EXISTE, E O QUE ELA NÃO É
// --------------------------------------------
// Cada lição do §1.4 já tem cobertura funcional na frente que a materializou
// (TC-CTX-7 para a L1, TC-CTX-15 para a L2, e assim por diante). Esta suíte
// NÃO as refaz — ela é a rede de nível de PORTFÓLIO, e cobre dois buracos que
// nenhuma delas alcança:
//
//   a) O CENSO. As suítes de frente provam o mecanismo NO SÍTIO QUE CONHECEM.
//      Um sítio NOVO — o 3º leitor, a 5ª porta de ingestão, o 2º produtor de
//      bytes — nasce fora do alcance delas e não derruba nada. Aqui as
//      asserções varrem o UNIVERSO (`srv/` inteiro, o registry exportado), de
//      modo que o sítio que ainda não existe já está coberto.
//
//   b) A SOBREVIVÊNCIA SEM AMBIENTE. Boa parte da prova funcional vive em
//      `test/integration/*`, que sai `42/SKIP` quando o `cds.test` não boota
//      (scripts/run-all-tests.js trata 42 como verde). Num ambiente sem CAP,
//      várias lições ficariam SEM NENHUMA prova executada. Esta suíte é Node
//      puro — sem banco, sem CAP, sem rede — e roda sempre.
//
// REGRA DE OURO DE CADA CASO: falhar quando o MECANISMO da lição for removido.
// Asserção que passaria com o mecanismo apagado é decoração, não guarda — por
// isso todo caso tem anti-vacuidade (se o alvo sumir do lugar, o caso acusa em
// vez de passar a vácuo) e vários têm discriminador sintético (a mesma função
// pura recebe um corpus violador e TEM de acusar).
//
// Referência cruzada obrigatória (ROTEIRO §7 item 4): cada caso cita a lição
// do `docs/work/PLAN_CTX_MASTER.md` §1.4 e o `arquivo:linha` do mecanismo.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

let failures = 0;
let passed = 0;
/**
 * Runner que AGUARDA o caso — e a razão de ele ser assim está numa cicatriz
 * desta própria suíte: com um `it()` síncrono, um caso `async` devolvia uma
 * Promise, era contado como PASSOU na hora, e a rejeição morria no
 * `process.exit` antes de virar erro. O caso L7 ficou verde por uma execução
 * inteira sem asserir nada — só a prova por mutação revelou. Todo caso é
 * aguardado, e quem chama TEM de usar `await`.
 */
async function it(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ── Ferramentas comuns ──────────────────────────────────────────────────────

/**
 * Remove comentários PRESERVANDO as quebras de linha — sem isso o número de
 * linha reportado no erro aponta para o lugar errado, e prosa que cita o
 * anti-padrão (há muita, nos cabeçalhos deste repo) vira falso positivo.
 */
function semComentarios(src) {
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .split(/\r?\n/).map((l) => l.replace(/(^|[^:])\/\/.*$/, '$1')).join('\n');
}

/**
 * Todos os `.js` de um diretório do PRODUTO, como `{rel, src}`.
 * Ancorado em ROOT de propósito: `gen/` guarda uma CÓPIA de build de `srv/` e
 * `node_modules/` traria o mundo — varrer a partir do cwd deixaria a suíte
 * verde com o fonte real quebrado.
 */
function fontes(sub) {
  const base = path.join(ROOT, sub);
  const acc = [];
  if (!fs.existsSync(base)) return acc;
  (function anda(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'gen') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) anda(p);
      else if (e.name.endsWith('.js')) {
        acc.push({ rel: path.relative(ROOT, p).replace(/\\/g, '/'), src: semComentarios(fs.readFileSync(p, 'utf8')) });
      }
    }
  })(base);
  return acc;
}

const leia = (rel) => semComentarios(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
/** Linha (1-based) de um índice de caractere — para o erro apontar o lugar. */
const linhaDe = (src, idx) => src.slice(0, idx).split('\n').length;

console.log('\nTC-CTX-11 — lições L1–L10 do PLAN §1.4 como suíte\n');

(async () => {

// ── L1 ──────────────────────────────────────────────────────────────────────
// "E-mail 'enviado' sem prova gera falso SENT." Requisito: SENT só com
// identificador REAL de entrega; aceite-sem-id é estado próprio; UUID interno
// nunca ocupa o campo de correlação.
await it('TC-CTX-11/L1: SENT exige prova do canal — e o UUID interno nunca vira deliveryId', () => {
  const { verdictOf } = require('../../srv/lib/notify/mail-channel.js');
  assert.strictEqual(typeof verdictOf, 'function', 'verdictOf sumiu do canal — a decisão SENT/FAILED perdeu sede única');

  // O estado próprio existe no MODELO, não só no código.
  const schema = leia('db/schema.cds');
  const bloco = schema.match(/type\s+NotificationStatus\s*:[^{]*\{([^}]*)\}/);
  assert.ok(bloco, 'type NotificationStatus não encontrado em db/schema.cds');
  const membros = [...bloco[1].matchAll(/(\w+)\s*=\s*'([^']+)'/g)].map((m) => m[2]);
  assert.ok(membros.length >= 3, `enum degenerado (${membros.length} membros) — a checagem abaixo passaria a vácuo`);
  assert.ok(membros.includes('ACCEPTED_NO_ID'),
    `aceite-sem-prova deixou de ser estado próprio no modelo: ${membros.join(',')}`);

  // Propriedade universal sobre uma GRADE de shapes — não sobre 4 fixtures.
  // O id é ALEATÓRIO por execução: um mutante que devolva UUID/constante falha.
  const idReal = `<${Math.random().toString(36).slice(2)}@probe>`;
  const grade = [];
  for (const messageId of [idReal, '', '   ', null, undefined]) {
    for (const rejected of [[], ['a@b.c'], undefined]) {
      for (const response of ['250 2.0.0 Ok', '550 5.7.1 x', '554 x', '', undefined]) {
        grade.push({ messageId, rejected, response });
      }
    }
  }
  assert.ok(grade.length >= 45, 'grade fraca demais para provar a propriedade');
  for (const raw of grade) {
    const v = verdictOf(raw);
    assert.ok(membros.includes(v.outcome), `outcome '${v.outcome}' fora do enum do modelo`);
    const temId = typeof raw.messageId === 'string' && raw.messageId.trim() !== '';
    const semRejeicao = !raw.rejected || raw.rejected.length === 0;
    const respOk = !raw.response || /^2\d\d/.test(String(raw.response));
    assert.strictEqual(v.outcome === 'SENT', temId && semRejeicao && respOk,
      `SENT divergiu dos 3 sinais em ${JSON.stringify(raw)} → ${v.outcome}`);
    if (v.outcome === 'SENT') {
      assert.strictEqual(v.deliveryId, raw.messageId.trim(),
        'o deliveryId de um SENT não é o id que o canal devolveu — proveniência quebrada');
    } else {
      assert.strictEqual(v.deliveryId, null, `${v.outcome} não pode carregar deliveryId`);
      assert.ok(typeof v.reason === 'string' && v.reason.length > 0, `${v.outcome} sem motivo tipado`);
    }
  }

  // Censo dos produtores do campo de correlação: nenhum gerador interno.
  const sitios = [];
  for (const f of fontes('srv')) {
    for (const m of f.src.matchAll(/(?<![\w$])deliveryId\s*(?::|=(?!=))\s*([^,;\n]+)/g)) {
      sitios.push({ rel: f.rel, valor: m[1].trim(), linha: linhaDe(f.src, m.index) });
    }
  }
  assert.ok(sitios.length >= 3, `censo vazio (${sitios.length}) — o guard ficou órfão, o notify mudou de lugar`);
  for (const s of sitios) {
    assert.ok(!/uuid\s*\(|randomUUID|Math\.random|notificationId|job\.ID|Date\.now/.test(s.valor),
      `${s.rel}:${s.linha}: identificador INTERNO no campo de correlação — '${s.valor}' (L1)`);
  }
});

// ── L2 ──────────────────────────────────────────────────────────────────────
// "Registro do artefato depois do upload deixa bytes órfãos." Requisito:
// registry-first — objeto catalogado antes do primeiro byte.
await it('TC-CTX-11/L2: nenhum byte vai ao Object Store sem estar catalogado antes', () => {
  // Sonda do modo avançado: escreve, lê por HEAD e apaga na MESMA função, e
  // nunca entra no ledger (TC-CTX-26). Chave por regex da linha, não por
  // número — número muda a cada edição.
  const ISENTOS = Object.freeze([
    { rel: 'srv/connectors/archive.js', linha: /probeKey/, motivo: 'objeto-sonda do modo avançado (TC-CTX-26)' },
  ]);

  /** Função pura: recebe o corpus e devolve as violações. */
  function violacoes(corpus) {
    const out = [];
    for (const f of corpus) {
      if (f.rel === 'srv/lib/tenant-storage.js') continue;   // a fronteira DEFINE putStream
      // Fronteiras de função no estilo do repo (coluna 0).
      const fronteiras = [...f.src.matchAll(/^(?:async\s+)?function\s/gm)].map((m) => m.index);
      const registros = [...f.src.matchAll(/=\s*await\s+begin[A-Za-z]*Object\s*\(/g)].map((m) => m.index);
      for (const esc of f.src.matchAll(/\.putStream\s*\(/g)) {
        const linhaTexto = f.src.slice(f.src.lastIndexOf('\n', esc.index) + 1, f.src.indexOf('\n', esc.index));
        if (ISENTOS.some((i) => i.rel === f.rel && i.linha.test(linhaTexto))) continue;
        const abre = fronteiras.filter((x) => x <= esc.index).pop() ?? 0;
        const fecha = fronteiras.find((x) => x > esc.index) ?? f.src.length;
        const catalogouAntes = registros.some((r) => r > abre && r < esc.index && r < fecha);
        if (!catalogouAntes) out.push(`${f.rel}:${linhaDe(f.src, esc.index)}: escreve no bucket sem catalogar antes (L2)`);
      }
    }
    return out;
  }

  const corpus = fontes('srv');
  assert.ok(corpus.length >= 20, `corpus degenerado (${corpus.length} arquivos)`);
  const escritores = corpus.filter((f) => /\.putStream\s*\(/.test(f.src) && f.rel !== 'srv/lib/tenant-storage.js');
  assert.ok(escritores.length >= 2,
    `censo de produtores de bytes vazio (${escritores.length}) — a varredura passou a ler o nada`);
  assert.deepStrictEqual(violacoes(corpus), [], 'há escrita no Object Store sem catálogo prévio');

  // O que faz `begin*Object` significar "cataloga": sem isto, esvaziar a
  // função deixaria a ordem verde e o ledger vazio.
  const catalogadores = corpus.filter((f) => /function\s+begin[A-Za-z]*Object/.test(f.src));
  assert.ok(catalogadores.length >= 1, 'nenhum catalogador encontrado');
  for (const f of catalogadores) {
    assert.ok(/INSERT\.into\(/.test(f.src) && /status:\s*'PENDING'/.test(f.src),
      `${f.rel}: begin*Object deixou de inserir o registro PENDING — o registry-first virou fachada`);
  }

  // Discriminadores sintéticos: a função pura TEM de acusar.
  const invertido = [{ rel: 'x.js', src: 'async function f() {\n await s.putStream(a);\n const o = await beginObject(b);\n}\n' }];
  assert.strictEqual(violacoes(invertido).length, 1, 'ordem invertida não foi detectada');
  const novoProdutor = [{ rel: 'srv/connectors/novo.js', src: 'async function g() {\n await s.putStream(a);\n}\n' }];
  assert.strictEqual(violacoes(novoProdutor).length, 1, 'produtor NOVO sem catálogo não foi detectado');
});

// ── L3 ──────────────────────────────────────────────────────────────────────
// "Janela por dia fechado trava a cadência." Requisito: watermark deslizante +
// overlap + idempotência por UNIQUE.
await it('TC-CTX-11/L3: janela desliza, watermark nunca retrocede e toda porta dedupa', () => {
  // (a) A UNIQUE é a tripla certa — e é ela que absorve o overlap.
  const cds = fs.readdirSync(path.join(ROOT, 'db')).filter((f) => f.endsWith('.cds'))
    .map((f) => leia(path.join('db', f))).join('\n');
  assert.ok(/annotate\s+Events\s+with\s+@assert\.unique\.\w+\s*:\s*\[\s*source\s*,\s*nativeEventId\s*,\s*payloadHash\s*\]/.test(cds),
    'a UNIQUE de idempotência de Events não é mais [source, nativeEventId, payloadHash] (L3)');

  const srv = fontes('srv');

  // (b) Censo das portas de ingestão: TODA escrita em Events trata a UNIQUE.
  const portas = [];
  for (const f of srv) {
    for (const m of f.src.matchAll(/INSERT\.into\(\s*(?:EVENTS|['"]mav\.context\.Events['"])\s*\)/g)) {
      const janela = f.src.slice(m.index, m.index + 1800);
      portas.push({ rel: f.rel, linha: linhaDe(f.src, m.index), dedupa: /isUniqueViolation\s*\(/.test(janela) });
    }
  }
  assert.ok(portas.length >= 3, `censo de portas de ingestão vazio (${portas.length})`);
  const semDedupe = portas.filter((p) => !p.dedupa).map((p) => `${p.rel}:${p.linha}`);
  assert.deepStrictEqual(semDedupe, [], 'porta de ingestão que insere em Events sem absorver a UNIQUE (L3)');

  // (c) Censo dos watermarks: todo avanço é monotônico.
  const wms = [];
  for (const f of srv) {
    for (const m of f.src.matchAll(/\.set\(\s*\{\s*(scanWatermarkTo|archiveWatermarkTo)\s*:/g)) {
      const janela = f.src.slice(m.index, m.index + 500);
      wms.push({ rel: f.rel, linha: linhaDe(f.src, m.index), col: m[1], guardado: janela.includes('<') && /is null/i.test(janela) });
    }
  }
  assert.ok(wms.length >= 2, `censo de watermarks vazio (${wms.length})`);
  const semGuarda = wms.filter((w) => !w.guardado).map((w) => `${w.rel}:${w.linha} (${w.col})`);
  assert.deepStrictEqual(semGuarda, [], 'watermark avança sem guard anti-retrocesso (L3)');

  // (d) Proibitiva: a janela do scan NÃO é truncada por dia.
  const scan = leia('srv/connectors/scan.js');
  const corpo = scan.slice(scan.indexOf('function computeWindow'));
  const janelaFn = corpo.slice(0, corpo.indexOf('\n}') + 2);
  assert.ok(/scanWatermarkTo/.test(janelaFn) && /scanOverlapMinutes/.test(janelaFn),
    'computeWindow deixou de derivar a janela do watermark + overlap');
  assert.ok(!/setUTCHours|setHours|toISOString\(\)\.slice\(\s*0\s*,\s*10\s*\)/.test(janelaFn),
    'a janela do scan voltou a ser truncada por dia — é literalmente a L3');
});

// ── L4 ──────────────────────────────────────────────────────────────────────
// "Lease sem fencing re-executa job vivo; teto fora da linha não age."
await it('TC-CTX-11/L4: todo UPDATE da fila é cercado por dono+estado, e o teto vive na LINHA', () => {
  const { SQL, affectedRows } = require('../../srv/lib/job-queue.js');
  assert.ok(SQL && typeof SQL === 'object', 'a lib de fila deixou de exportar o conjunto de statements');

  // (a) Universo derivado: cada UPDATE ou é o claim, ou é cercado.
  const updates = Object.entries(SQL).filter(([, s]) => typeof s === 'string' && /^\s*UPDATE/i.test(s));
  assert.ok(updates.length >= 5, `universo de UPDATEs degenerado (${updates.length})`);
  let claims = 0;
  for (const [nome, sql] of updates) {
    const i = sql.search(/\sWHERE\s/i);
    assert.ok(i > 0, `${nome}: UPDATE sem WHERE — varreria a tabela`);
    const where = sql.slice(i);
    if (/status\s*=\s*'QUEUED'/.test(where)) { claims++; continue; }   // o claim
    assert.ok(/lockedBy\s*=\s*\?/.test(where) && /status\s*=\s*'RUNNING'/.test(where),
      `${nome}: UPDATE da fila sem fencing por dono+estado — re-executa job vivo (L4)`);
  }
  assert.strictEqual(claims, 1, `esperava exatamente 1 statement de claim, achei ${claims}`);

  // (b) Fronteira: ninguém escreve na tabela da fila por fora da lib.
  for (const f of fontes('srv')) {
    if (f.rel === 'srv/lib/job-queue.js') continue;
    assert.ok(!/\b(UPDATE|DELETE\s+FROM|INSERT\s+INTO)\s+mav_context_Jobs/i.test(f.src),
      `${f.rel}: SQL cru contra a tabela da fila fora da lib única (L4/ADR-0016)`);
  }

  // (c) O teto de runtime é COLUNA da linha do job — não env, não config.
  const schema = leia('db/schema.cds');
  const jobs = schema.slice(schema.indexOf('entity Jobs'));
  const corpoJobs = jobs.slice(0, jobs.indexOf('\n}') + 2);
  for (const col of ['runtimeCapSeconds', 'leaseUntil', 'lockedBy', 'attempts', 'maxAttempts']) {
    assert.ok(new RegExp(`${col}\\s*:`).test(corpoJobs), `entity Jobs perdeu a coluna de mecânica '${col}' (L4)`);
  }
  const loop = leia('srv/worker/loop.js');
  assert.ok(/job\.runtimeCapSeconds/.test(loop),
    'o worker deixou de ler o teto DA LINHA do job — teto de config não age no job travado (L4)');

  // (d) O normalizador de retorno de DML é único e defensivo (é o que decide
  //     "venci ou perdi a posse" — shape desconhecido tem de virar 0, não NaN).
  assert.strictEqual(typeof affectedRows, 'function', 'affectedRows sumiu da lib de fila');
  assert.strictEqual(affectedRows({ changes: 3 }), 3);
  assert.strictEqual(affectedRows({ rowCount: 2 }), 2);
  assert.strictEqual(affectedRows({ changes: NaN }), 0, 'shape inválido virou NaN em vez de 0 — o chamador reportaria sucesso');
  assert.strictEqual(affectedRows(undefined), 0);
});

// ── L5 ──────────────────────────────────────────────────────────────────────
// "SQL cru tem contratos traiçoeiros (casing de colunas, retorno de DML)."
await it('TC-CTX-11/L5: SQL cru só nos pontos autorizados, com alias quotado e um normalizador só', () => {
  // Fronteira: quem pode escrever SQL cru, e por quê.
  const AUTORIZADOS = Object.freeze({
    'srv/lib/job-queue.js': 'contagem de linhas afetadas não é portável em CQN',
    'srv/lib/platform-reader.js': 'modelo do db-platform está fora do CSN do srv',
  });

  const crus = [];
  for (const f of fontes('srv')) {
    if (/\.(run|exec)\s*\(\s*[`'"]\s*(SELECT|INSERT|UPDATE|DELETE|UPSERT|MERGE)\b/i.test(f.src)) crus.push(f.rel);
  }
  assert.ok(crus.length >= 1, 'censo de SQL cru vazio — a varredura perdeu o alvo');
  const forasteiros = crus.filter((r) => !(r in AUTORIZADOS));
  assert.deepStrictEqual(forasteiros, [], 'SQL cru fora dos pontos autorizados (L5)');

  // Casing: TODO SELECT cru dos autorizados projeta com alias QUOTADO — sem
  // isso o HANA devolve MAIÚSCULAS e `row.plan` vira undefined em silêncio.
  let colunas = 0;
  for (const rel of Object.keys(AUTORIZADOS)) {
    const src = leia(rel);
    for (const m of src.matchAll(/SELECT\s+([\s\S]{0,600}?)\s+FROM\s/gi)) {
      for (const col of m[1].split(',')) {
        const c = col.trim();
        if (!c || /^\*$/.test(c) || /^count\s*\(/i.test(c)) continue;
        colunas++;
        assert.ok(/\sAS\s+"[A-Za-z_][A-Za-z0-9_]*"$/i.test(c),
          `${rel}: coluna sem alias quotado em SELECT cru — '${c}' voltaria em MAIÚSCULAS (L5)`);
      }
    }
  }
  assert.ok(colunas >= 10, `poucas colunas conferidas (${colunas}) — a checagem passaria a vácuo`);

  // Normalizador de retorno de DML: um só no produto.
  const donos = fontes('srv').filter((f) => /\?\.\s*(changes|rowCount)\b/.test(f.src)).map((f) => f.rel);
  assert.deepStrictEqual(donos.filter((r) => r !== 'srv/lib/job-queue.js'), [],
    'apareceu um SEGUNDO normalizador de retorno de DML — a L5 exige sede única (o canônico é affectedRows)');
});

// ── L6 ──────────────────────────────────────────────────────────────────────
// "Retenção sem clamp e sem dono apaga demais ou nunca apaga."
await it('TC-CTX-11/L6: todo knob de retenção tem clamp, e toda entidade tem dono de retenção', () => {
  const { REGISTRY } = require('../../srv/lib/tenant-settings-registry.js');
  const ints = Object.entries(REGISTRY).filter(([, s]) => s.type === 'int');
  assert.ok(ints.length >= 5, `registry de knobs degenerado (${ints.length})`);
  for (const [nome, spec] of ints) {
    assert.ok(Number.isInteger(spec.min) && Number.isInteger(spec.max),
      `${nome}: knob numérico sem clamp declarado — validateSetting aceitaria qualquer inteiro (L6)`);
    assert.ok(spec.min <= spec.default && spec.default <= spec.max,
      `${nome}: default (${spec.default}) fora do próprio clamp [${spec.min}, ${spec.max}]`);
  }

  // Todo apagador é declarado: os mapas de retenção existem e particionam.
  const ret = require('../../srv/lib/retention.js');
  const owned = ret.RETENTION_OWNED || ret._RETENTION_OWNED;
  const exempt = ret.RETENTION_EXEMPT || ret._RETENTION_EXEMPT;
  if (owned && exempt) {
    const dobrados = Object.keys(owned).filter((k) => k in exempt);
    assert.deepStrictEqual(dobrados, [], 'entidade em OWNED e EXEMPT ao mesmo tempo — dono ambíguo (L6)');
    for (const [ent, motivo] of Object.entries(exempt)) {
      assert.ok(typeof motivo === 'string' && motivo.length >= 20,
        `${ent}: isenção de retenção sem justificativa escrita (L6)`);
    }
  } else {
    // Sem os mapas exportados, a cobertura vive em test-retention-coverage.js;
    // aqui garantimos ao menos que o módulo declara o regime.
    assert.ok(/RETENTION_OWNED/.test(leia('srv/lib/retention.js')),
      'o mapa canônico de retenção sumiu de srv/lib/retention.js (L6)');
  }
});

// ── L7 ──────────────────────────────────────────────────────────────────────
// "Dois leitores da mesma fonte sem orçamento comum estouram rate limit."
await it('TC-CTX-11/L7: TODO leitor do registry recusa ler sem orçamento, e paga a página antes de lê-la', async () => {
  const { READERS } = require('../../srv/connectors/readers.js');
  const tipos = Object.keys(READERS);
  assert.ok(tipos.length >= 2, `registry de leitores degenerado (${tipos.length}) — a checagem passaria a vácuo`);

  // (a) Comportamental: sem budget, o leitor recusa ANTES de qualquer rede.
  for (const tipo of tipos) {
    let erro = null;
    try {
      await READERS[tipo].readWindow({
        destination: { url: 'stub://', originalProperties: { destinationConfiguration: {} } },
        windowFrom: '2026-09-01T10:00:00Z', windowTo: '2026-09-01T11:00:00Z',
      });
    } catch (e) { erro = e; }
    assert.ok(erro, `${tipo}: leu sem orçamento — a coleira da L7 sumiu`);
    assert.ok(/budget|orçamento|MAV\./i.test(erro.message || erro.code || ''),
      `${tipo}: recusou por outro motivo que não a falta de orçamento — ${erro.message}`);
  }

  // (b) Estrutural: em cada leitor, a página é PAGA antes de ser LIDA.
  const leitores = fontes('srv/connectors').filter((f) => /async function readWindow/.test(f.src));
  assert.ok(leitores.length >= 2, `censo de leitores vazio (${leitores.length})`);
  for (const f of leitores) {
    const laco = f.src.slice(f.src.search(/\bwhile\s*\(|\bfor\s*\(/));
    const paga = laco.search(/budget\.consume\s*\(/);
    const le = laco.search(/executeHttpRequest\s*\(|\bhttp\s*\(\s*destination/);
    assert.ok(paga >= 0, `${f.rel}: laço de paginação sem consumo de orçamento (L7)`);
    assert.ok(le >= 0 && paga < le,
      `${f.rel}: a página é lida ANTES de ser paga — fonte sem saldo ainda faz uma chamada extra (L7)`);
  }
});

// ── L8 ──────────────────────────────────────────────────────────────────────
// "Guard sem call site é gap com aparência de fechado."
await it('TC-CTX-11/L8: o registrador do boot tem call site EXECUTÁVEL em produção', () => {
  // Este é o caso que a própria lição pede: um mecanismo inteiro (6 executores
  // + as políticas) que as suítes registram elas mesmas — apagar a linha do
  // boot deixaria `npm test` verde e o worker deployado sem executor nenhum.
  const registrador = leia('srv/connectors/index.js');
  assert.ok(/function\s+registerAll/.test(registrador), 'o registrador de executores sumiu (L8)');
  const registros = [...registrador.matchAll(/executors\.register\(|policies\.register\(/g)].length;
  assert.ok(registros >= 8, `registrador degenerado (${registros} registros) — a checagem abaixo passaria a vácuo`);

  const boot = leia('srv/worker/index.js');
  assert.ok(/require\(['"][^'"]*connectors['"]\)\s*\.\s*registerAll\s*\(\)|registerAll\s*\(\)/.test(boot),
    'srv/worker/index.js não chama registerAll() — guarda sem call site: todo job morreria sem executor (L8)');
});

// ── L9 ──────────────────────────────────────────────────────────────────────
// "Config de notificação como texto solto vira UX ruim e erro de operação."
await it('TC-CTX-11/L9: destino de notificação é validado no service, com o MESMO predicado do consumidor', () => {
  const service = leia('srv/service.js');
  assert.ok(/notificationTargetInvalid\s*\(/.test(service),
    'a recusa tipada de destinatário inválido sumiu do service (L9)');

  // Paridade do predicado: o service e quem consome o endereço têm de usar a
  // MESMA regra. Divergência = o cliente vê "salvo" e nunca recebe o digest.
  const sanitize = require('../../srv/lib/notify/sanitize.js');
  if (sanitize && sanitize.EMAIL_RE) {
    assert.ok(service.includes(String(sanitize.EMAIL_RE)) || /EMAIL_RE/.test(service),
      'o service valida endereço por um predicado PRÓPRIO, divergente do consumidor (L9)');
  }

  // O tipo do canal é enum do modelo, não texto livre.
  const schema = leia('db/schema.cds');
  assert.ok(/type\s+ChannelType\s*:[^{]*\{/.test(schema),
    'o tipo de canal deixou de ser enum no modelo — voltou a ser texto solto (L9)');
});

// ── L10 ─────────────────────────────────────────────────────────────────────
// "Enum/validação só no cliente vaza pelo backend."
await it('TC-CTX-11/L10: o domínio dos enums é validado no SERVICE, derivado do modelo', () => {
  const service = leia('srv/service.js');
  // A lista de valores aceitos vem do MODELO (não de um literal no handler):
  // é isso que impede o enum novo de nascer sem guarda.
  assert.ok(/enumValues\s*\(/.test(service),
    'o service deixou de derivar o domínio dos enums do modelo — validação vira literal que apodrece (L10)');
  assert.ok(/fieldInvalidValue\s*\(/.test(service),
    'a recusa tipada de valor fora do domínio sumiu do service (L10)');

  // E a UI não é barreira: nenhum enum é validado APENAS no front. O shell é
  // outro repositório, então o que se prova aqui é o lado que nos cabe — a
  // existência da guarda server-side para os enums graváveis do modelo.
  const schema = leia('db/schema.cds');
  const enums = [...schema.matchAll(/\btype\s+(\w+)\s*:\s*\w+\([^)]*\)\s*enum\s*\{/g)].map((m) => m[1]);
  assert.ok(enums.length >= 3, `poucos enums no modelo (${enums.length}) — a checagem passaria a vácuo`);
});

  // Anti-vacuidade da SUÍTE: 10 lições, 10 casos. Se um caso deixar de rodar
  // (o erro que a cicatriz do runner documenta), isto acusa em vez de sair 0.
  if (passed + failures !== 10) {
    console.error(`FAIL  a suíte executou ${passed + failures} caso(s), esperado 10 — algum caso não rodou`);
    failures++;
  }
  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
