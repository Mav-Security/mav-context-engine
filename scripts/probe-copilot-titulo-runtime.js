#!/usr/bin/env node
'use strict';

/**
 * probe-copilot-titulo-runtime.js — os elos 4, 5 e 7 da cadeia de observação de
 * `PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO` (§5.2), contra o HANA REAL do tenant.
 *
 * SOMENTE LEITURA. Nenhum INSERT/UPDATE/DELETE: o que este probe faz é olhar o
 * que a TELA produziu — os elos 1, 2, 3 e 6 são do navegador, e é o operador
 * quem cria a conversa pelo botão "Bifurcar conversa" (que substituiu o link
 * "Perguntar isto em outro ambiente" em 2026-09-10 —
 * `PLAN_CTX_COPILOT_BIFURCAR_CONVERSA`). Por isso ele roda em DUAS fases, e a
 * ordem importa:
 *
 *   FASE `antes`  (antes de qualquer clique) — fotografa a linha de base: os
 *                 contadores das três operações do turno (`copilot.plan`,
 *                 `copilot.chat`, `copilot.title`), o total de conversas, as
 *                 últimas conversas (para o operador escolher a "anterior") e o
 *                 grupo de controle do elo 7 (1ºs turnos criados ANTES do deploy
 *                 do título, que por construção não pagaram geração de título).
 *                 Grava a linha de base em `/tmp/probe-titulo-baseline.json` no
 *                 droplet E a imprime em base64, porque o `/tmp` não sobrevive a
 *                 um `cf restart` — e o elo 7 estrito exige um.
 *
 *   FASE `depois` (com a conversa nova criada) — recebe `PROBE_CONV_NOVA` e
 *                 `PROBE_CONV_ANTERIOR` e mede:
 *
 *   E4a  a conversa nova nasceu com título GERADO: diferente da 1ª pergunta,
 *        ≤ 60 caracteres, sem aspas de borda, sem ponto final, e não é o
 *        `'…'`/`'-'` que significam "sem título".
 *   E4b  a conversa nova tem escopo DIFERENTE da anterior (sistema, fonte ou
 *        matriz) — é o que bifurcar promete: mesmo texto, outro ambiente.
 *   E4c  a anterior NÃO foi tocada depois de a nova nascer: `lastAt` mais velho
 *        que o `createdAt` da nova e zero mensagens dela após esse instante.
 *        É o elo que separa "a tela fez certo" de "o servidor aceitou `scope`
 *        numa continuação" — se isso tivesse acontecido, a anterior teria
 *        ganhado um turno em vez de existir uma conversa nova.
 *   E5a  o extrato tem a linha rica `copilot.title`, e ela cresceu EXATAMENTE
 *        uma chamada por conversa nova desde a linha de base — e ZERO por turno
 *        seguinte (o número de conversas novas é medido, não suposto).
 *   E5b  o custo do título está no trace do TURNO, não num trace próprio: a soma
 *        dos `promptTokens` dos traces de chat criados desde a linha de base é
 *        IGUAL à soma dos deltas dos três contadores. Vale para qualquer número
 *        de turnos, porque cada turno grava no trace a mesma conta que o
 *        metering acumula (plano + resposta + título no 1º, plano + resposta nos
 *        seguintes).
 *   E7   a latência do 1º turno não cresceu com o título. Estrito, quando
 *        `PROBE_CONV_CONTROLE` aponta um 1º turno feito com
 *        `AI_CHAT_TITLE_GENERATED=false` (a MESMA pergunta, para a comparação
 *        ser justa): o `durationMs` da nova fica dentro de 25% do controle. Sem
 *        controle explícito, cai no PROXY: os 1ºs turnos anteriores ao deploy,
 *        de preferência da mesma vista do planner — a nova tem de caber na
 *        distribuição deles (≤ máximo, ou ≤ 1,5× a mediana). O proxy é sinal,
 *        não prova: pergunta diferente, latência diferente.
 *
 * COMO RODAR — a linha inteira, porque cada pedaço dela custou uma tentativa:
 *
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *
 *   # fase 1 — ANTES de qualquer clique
 *   cat scripts/probe-copilot-titulo-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-titulo.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT PROBE_FASE=antes \
 *      /home/vcap/deps/0/bin/node /tmp/probe-titulo.js"
 *
 *   # fase 2 — DEPOIS de o operador bifurcar a conversa e mandar o 1º turno da nova
 *   cat scripts/probe-copilot-titulo-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-titulo.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT PROBE_FASE=depois \
 *      PROBE_CONV_NOVA=<uuid> PROBE_CONV_ANTERIOR=<uuid> \
 *      PROBE_BASELINE_B64=<o base64 que a fase 1 imprimiu> \
 *      /home/vcap/deps/0/bin/node /tmp/probe-titulo.js"
 *
 *   Opcional na fase 2: PROBE_CONV_CONTROLE=<uuid> (1º turno com a geração
 *   desligada — o elo 7 estrito) e PROBE_DEPLOY_AT=<ISO> (instante do deploy
 *   que separa o grupo de controle do proxy; default = o deploy de 2026-09-10).
 *
 * Os detalhes que NÃO são opcionais (idênticos aos dos probes irmãos):
 *   • `scripts/` NÃO viaja no pacote — o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: `/home/vcap/deps/0/bin/node`;
 *   • sem `CDS_ENV=production` o CAP resolve `db` para SQLite e o probe mede um
 *     banco vazio em memória achando que mediu o HANA;
 *   • `cds.model` LINKADO antes do `connect`, senão as colunas voltam em
 *     MAIÚSCULAS e toda leitura vem `undefined` — verde sem ter olhado nada;
 *   • toda leitura dentro de `cds.tx({ tenant })`: `db.run` cru resolve tenant
 *     `undefined` no HANA;
 *   • `mav-ctx-srv`, nunca o worker: o worker não tem SSH habilitado.
 *
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1.
 */

const fs = require('node:fs');
const path = require('node:path');
const APP = process.env.APP_HOME || '/home/vcap/app';
const cds = require(path.join(APP, 'node_modules/@sap/cds'));

const CONVERSAS = 'mav.context.AiConversations';
const MENSAGENS = 'mav.context.AiMessages';
const TRACES = 'mav.context.AiTraces';
const CONTADORES = 'mav.context.AiConsumptionCounters';
// As três do TURNO somam no trace; `copilot.branch` (o resumo da bifurcação) é
// paga no PREPARO, fora de turno, e só aparece no extrato — por isso entra no
// relato e fica FORA da conta do E5b'.
const OPERACOES_DO_TURNO = ['copilot.plan', 'copilot.chat', 'copilot.title'];
const OPERACOES = [...OPERACOES_DO_TURNO, 'copilot.branch'];
const ARQUIVO_BASELINE = '/tmp/probe-titulo-baseline.json';
const DEPLOY_PADRAO = '2026-09-10T01:30:00.000Z';   // o backend com o título subiu às 01:26Z; a instância reiniciou em seguida
const TITULO_MAX = 60;                               // = TITLE_MAX_OUT_CHARS do ai-service

const diga = (s) => process.stdout.write(s + '\n');
let falhas = 0;
function conferir(nome, cond, detalhe) {
  if (cond) { diga(`  ok   ${nome}`); }
  else { falhas++; diga(`FALHA  ${nome}${detalhe ? ' — ' + detalhe : ''}`); }
}
const nota = (s) => diga(`       ${s}`);

const ms = (iso) => (iso ? new Date(iso).getTime() : NaN);
const mediana = (xs) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
/** `tituloDe` do service, reproduzido: é contra ISTO que "título gerado ≠ 1ª pergunta" se mede. */
const tituloDaPergunta = (texto) => String(texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || '…';
/** A vista do planner, quando o plano persistido a traz — agrupa o controle do elo 7. */
function vistaDoPlano(plan) {
  try {
    const p = typeof plan === 'string' ? JSON.parse(plan) : plan;
    return (p && (p.view || (p.spec && p.spec.view))) || null;
  } catch { return null; }
}

(async () => {
  cds.model = await cds.load(path.join(APP, 'srv'));
  cds.model = cds.compile.for.nodejs(cds.model);
  await cds.connect.to('db');
  const { SELECT } = cds.ql;

  const tenant = process.env.PROBE_TENANT || process.argv[2];
  if (!tenant) { diga('FALHA — informe PROBE_TENANT (uuid do tenant assinado)'); process.exit(1); }
  const fase = process.env.PROBE_FASE || (process.env.PROBE_CONV_NOVA ? 'depois' : 'antes');
  diga(`  tenant: ${tenant}`);
  diga(`  fase:   ${fase}`);

  const ler = (q) => cds.tx({ tenant }, (tx) => tx.run(q));

  // ── Leituras comuns às duas fases ─────────────────────────────────────────
  const contadores = await ler(SELECT.from(CONTADORES)
    .columns('period', 'operation', 'model', 'calls', 'promptTokens', 'completionTokens')
    .where({ operation: { in: OPERACOES } }));
  const somaPorOperacao = {};
  for (const op of OPERACOES) somaPorOperacao[op] = { calls: 0, promptTokens: 0, completionTokens: 0 };
  for (const c of contadores) {
    const s = somaPorOperacao[c.operation];
    s.calls += Number(c.calls || 0);
    s.promptTokens += Number(c.promptTokens || 0);
    s.completionTokens += Number(c.completionTokens || 0);
  }
  const conversas = await ler(SELECT.from(CONVERSAS)
    .columns('ID', 'title', 'system_ID', 'source_ID', 'matrix_ID', 'turns', 'lastAt', 'createdAt', 'createdBy',
      'branchOf_ID', 'branchContext')
    .orderBy('createdAt desc'));

  /** 1º turno de uma conversa = a mensagem `seq = 2` (assistant do turno 1) e o trace dela. */
  async function primeiroTurno(convId) {
    const m = await ler(SELECT.one.from(MENSAGENS).columns('trace_ID', 'createdAt')
      .where({ conversation_ID: convId, seq: 2 }));
    if (!m || !m.trace_ID) return null;
    const t = await ler(SELECT.one.from(TRACES)
      .columns('ID', 'promptTokens', 'completionTokens', 'durationMs', 'outcome', 'plan', 'createdAt')
      .where({ ID: m.trace_ID }));
    return t ? { ...t, vista: vistaDoPlano(t.plan) } : null;
  }

  // ══ FASE 1 — linha de base ════════════════════════════════════════════════
  if (fase === 'antes') {
    const agora = new Date().toISOString();
    diga('\n── contadores (soma de todos os períodos e modelos) ──');
    for (const op of OPERACOES) {
      const s = somaPorOperacao[op];
      diga(`  ${op.padEnd(14)} calls=${s.calls}  promptTokens=${s.promptTokens}  completionTokens=${s.completionTokens}`);
    }
    diga(`\n── conversas: ${conversas.length} no tenant; as 5 mais recentes (escolha a "anterior" entre elas) ──`);
    for (const c of conversas.slice(0, 5)) {
      diga(`  ${c.ID}  turns=${c.turns}  system=${c.system_ID || '-'}  criada=${c.createdAt}`);
      diga(`      título: ${JSON.stringify(c.title)}`);
    }

    // Grupo de controle do elo 7: 1ºs turnos de ANTES do deploy do título.
    const deployAt = ms(process.env.PROBE_DEPLOY_AT || DEPLOY_PADRAO);
    const controle = [];
    for (const c of conversas) {
      if (ms(c.createdAt) >= deployAt) continue;
      const t = await primeiroTurno(c.ID);
      if (t && t.outcome === 'OK' && Number(t.durationMs) > 0) {
        controle.push({ conv: c.ID, durationMs: Number(t.durationMs), promptTokens: Number(t.promptTokens || 0), vista: t.vista });
      }
    }
    const d = controle.map((x) => x.durationMs);
    diga(`\n── elo 7, grupo de controle (1ºs turnos criados antes de ${new Date(deployAt).toISOString()}) ──`);
    diga(`  n=${d.length}  min=${d.length ? Math.min(...d) : '-'}  mediana=${mediana(d)}  max=${d.length ? Math.max(...d) : '-'}  (durationMs)`);
    const porVista = {};
    for (const x of controle) (porVista[x.vista || '?'] = porVista[x.vista || '?'] || []).push(x.durationMs);
    for (const [v, xs] of Object.entries(porVista)) diga(`    vista=${v}: n=${xs.length} mediana=${mediana(xs)} max=${Math.max(...xs)}`);

    const baseline = { at: agora, conversas: conversas.length, contadores: somaPorOperacao, controle, deployAt: new Date(deployAt).toISOString() };
    try { fs.writeFileSync(ARQUIVO_BASELINE, JSON.stringify(baseline), 'utf8'); diga(`\n  linha de base gravada em ${ARQUIVO_BASELINE}`); }
    catch (e) { diga(`\n  AVISO: não gravou ${ARQUIVO_BASELINE} (${e.message}) — use o base64 abaixo`); }
    diga('  PROBE_BASELINE_B64=' + Buffer.from(JSON.stringify(baseline), 'utf8').toString('base64'));
    diga('\nOK — linha de base capturada. Agora o operador bifurca a conversa e manda o 1º turno da nova; depois, a fase `depois`.');
    process.exit(0);
  }

  // ══ FASE 2 — medição ══════════════════════════════════════════════════════
  let baseline = null;
  if (process.env.PROBE_BASELINE_B64) {
    try { baseline = JSON.parse(Buffer.from(process.env.PROBE_BASELINE_B64, 'base64').toString('utf8')); }
    catch (e) { diga(`  AVISO: PROBE_BASELINE_B64 ilegível (${e.message})`); }
  }
  if (!baseline) {
    try { baseline = JSON.parse(fs.readFileSync(ARQUIVO_BASELINE, 'utf8')); }
    catch { baseline = null; }
  }
  diga(`  linha de base: ${baseline ? `de ${baseline.at} (${baseline.conversas} conversas)` : 'AUSENTE — E5a/E5b viram só relato, sem delta'}`);

  // ── Quais conversas? Inferidas quando o operador seguiu o roteiro à risca ──
  // A NOVA é a única conversa criada depois da linha de base. A ANTERIOR é a de
  // antes cuja ÚLTIMA pergunta é igual à 1ª pergunta da nova — é exatamente o
  // que bifurcar copia para o rascunho, então a igualdade é também a prova SQL do
  // elo 2. O CONTROLE (elo 7 estrito) é uma conversa criada DEPOIS da nova com
  // a mesma 1ª pergunta, feita com a geração desligada. Qualquer ambiguidade
  // exige o uuid explícito — inferir errado mediria a conversa errada.
  const normal = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const primeiraPergunta = async (convId) => normal((await ler(SELECT.one.from(MENSAGENS).columns('content')
    .where({ conversation_ID: convId, seq: 1 })) || {}).content);
  const ultimaPergunta = async (convId) => normal((await ler(SELECT.one.from(MENSAGENS).columns('content')
    .where({ conversation_ID: convId, role: 'user' }).orderBy('seq desc')) || {}).content);

  let idNova = process.env.PROBE_CONV_NOVA || null;
  let idAnterior = process.env.PROBE_CONV_ANTERIOR || null;
  let idControle = process.env.PROBE_CONV_CONTROLE || null;
  const criadasDepois = baseline ? conversas.filter((c) => ms(c.createdAt) > ms(baseline.at)) : [];
  if (!idNova && baseline) {
    // A mais ANTIGA das novas: o controle, se existir, veio depois dela.
    const ordenadas = [...criadasDepois].sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
    if (ordenadas.length >= 1) { idNova = ordenadas[0].ID; nota(`NOVA inferida: ${idNova} (a 1ª criada depois da linha de base; ${ordenadas.length} no total)`); }
    else diga('  nenhuma conversa criada desde a linha de base — o clique ainda não aconteceu? (ou informe PROBE_CONV_NOVA)');
  }
  // Bifurcada: a origem está GRAVADA na própria conversa — é a inferência mais
  // forte, e a que o E9 confere.
  const novaRow = idNova ? conversas.find((c) => c.ID === idNova) : null;
  if (idNova && !idAnterior && novaRow && novaRow.branchOf_ID) {
    idAnterior = novaRow.branchOf_ID;
    nota(`ANTERIOR inferida: ${idAnterior} (é o branchOf_ID gravado na nova — bifurcação)`);
  }
  if (idNova && !idAnterior) {
    const texto = await primeiraPergunta(idNova);
    const candidatas = [];
    for (const c of conversas) {
      if (c.ID === idNova || criadasDepois.some((n) => n.ID === c.ID)) continue;
      if (texto && (await ultimaPergunta(c.ID)) === texto) candidatas.push(c.ID);
    }
    if (candidatas.length === 1) { idAnterior = candidatas[0]; nota(`ANTERIOR inferida: ${idAnterior} (última pergunta == 1ª pergunta da nova — o elo 2, em SQL)`); }
    else diga(`  ${candidatas.length} conversa(s) anteriores com a mesma última pergunta — informe PROBE_CONV_ANTERIOR`);
  }
  if (idNova && !idControle && criadasDepois.length >= 2) {
    const texto = await primeiraPergunta(idNova);
    const depoisDaNovaMesmaPergunta = [];
    for (const c of criadasDepois) {
      if (c.ID === idNova) continue;
      if (texto && (await primeiraPergunta(c.ID)) === texto) depoisDaNovaMesmaPergunta.push(c);
    }
    if (depoisDaNovaMesmaPergunta.length === 1) {
      idControle = depoisDaNovaMesmaPergunta[0].ID;
      nota(`CONTROLE inferido: ${idControle} (criada depois da nova, com a MESMA 1ª pergunta — o elo 7 estrito)`);
    }
  }
  if (!idNova || !idAnterior) {
    diga('FALHA — a fase `depois` precisa das duas conversas: PROBE_CONV_NOVA e PROBE_CONV_ANTERIOR (uuids), quando a inferência não fecha');
    process.exit(1);
  }

  const nova = conversas.find((c) => c.ID === idNova);
  const anterior = conversas.find((c) => c.ID === idAnterior);
  conferir('a conversa NOVA existe no tenant', !!nova, `ID=${idNova}`);
  conferir('a conversa ANTERIOR existe no tenant', !!anterior, `ID=${idAnterior}`);
  if (!nova || !anterior) { diga('\nFALHA — sem as duas conversas não há o que medir.'); process.exit(1); }

  // ── E4a — título gerado ──────────────────────────────────────────────────
  const pergunta1 = await ler(SELECT.one.from(MENSAGENS).columns('content').where({ conversation_ID: idNova, seq: 1 }));
  const titulo = String(nova.title ?? '');
  const fallback = tituloDaPergunta(pergunta1 && pergunta1.content);
  nota(`título da nova: ${JSON.stringify(titulo)}  (${titulo.length} chars)`);
  nota(`1ª pergunta:    ${JSON.stringify(fallback.slice(0, 80))}${fallback.length > 80 ? '…' : ''}`);
  conferir('E4a — o título é GERADO: difere da 1ª pergunta, ≤ 60 chars, sem aspas de borda nem ponto final',
    titulo && titulo !== fallback && titulo.length <= TITULO_MAX
      && !/^["'“”«»]|["'“”«».]$/.test(titulo) && titulo !== '…' && titulo !== '-',
    titulo === fallback ? 'o título é a 1ª pergunta — a geração caiu no fallback (flag desligada? provedor falhou? ver logs `copilot.title falhou`)'
      : `título=${JSON.stringify(titulo)}`);

  // ── E4b — outro ambiente ─────────────────────────────────────────────────
  const eixos = ['system_ID', 'source_ID', 'matrix_ID'];
  const mudou = eixos.filter((e) => (nova[e] || null) !== (anterior[e] || null));
  conferir('E4b — a nova tem escopo DIFERENTE da anterior (bifurcar promete outro ambiente)',
    mudou.length > 0,
    `nova={${eixos.map((e) => `${e}:${nova[e] || '-'}`).join(', ')}} anterior={${eixos.map((e) => `${e}:${anterior[e] || '-'}`).join(', ')}}`);
  if (mudou.length) nota(`eixos que mudaram: ${mudou.join(', ')}`);

  // ── E4c — a anterior ficou intacta ───────────────────────────────────────
  const depoisDaNova = await ler(SELECT.from(MENSAGENS).columns('ID', 'seq', 'createdAt')
    .where({ conversation_ID: idAnterior, createdAt: { '>=': nova.createdAt } }));
  const msgsAnterior = await ler(SELECT.from(MENSAGENS).columns('ID').where({ conversation_ID: idAnterior }));
  conferir('E4c — a anterior NÃO ganhou turno depois de a nova nascer (o servidor não aceitou `scope` numa continuação)',
    ms(anterior.lastAt) < ms(nova.createdAt) && depoisDaNova.length === 0,
    `anterior.lastAt=${anterior.lastAt} nova.createdAt=${nova.createdAt} mensagens da anterior após a nova=${depoisDaNova.length}`);
  conferir('E4c\' — `turns` da anterior é coerente com as mensagens dela (2 por turno)',
    Number(anterior.turns) * 2 === msgsAnterior.length,
    `turns=${anterior.turns} mensagens=${msgsAnterior.length}`);

  // ── E9 — BIFURCAÇÃO: a nova registra a origem e o texto herdado ──────────
  // (PLAN_CTX_COPILOT_BIFURCAR_CONVERSA §5.2, elos 4 e 5). O texto gravado é o
  // que a tela exibiu; a origem é o `branchOf_ID`, que a inferência já usou.
  if (nova.branchOf_ID || nova.branchContext) {
    const len = String(nova.branchContext || '').length;
    conferir('E9a — a nova aponta para a anterior (branchOf_ID) e carrega o texto herdado (branchContext)',
      nova.branchOf_ID === idAnterior && len > 0 && len <= 2000,
      `branchOf_ID=${nova.branchOf_ID} anterior=${idAnterior} len(branchContext)=${len}`);
    nota(`texto herdado (início): ${JSON.stringify(String(nova.branchContext || '').slice(0, 140))}`);
    const sb = somaPorOperacao['copilot.branch'];
    conferir('E9b — o extrato tem a linha rica `copilot.branch` (o preparo pagou o resumo, fora de turno)',
      sb.calls >= 1, `calls=${sb.calls}`);
    if (baseline && baseline.contadores['copilot.branch']) {
      nota(`Δcalls(copilot.branch) desde a linha de base = ${sb.calls - Number(baseline.contadores['copilot.branch'].calls || 0)}`);
    }
  } else {
    nota('E9 — a nova NÃO é bifurcada (sem branchOf_ID/branchContext): o roteiro pede o botão Bifurcar, não o "+"');
  }

  // ── E5a — a linha rica `copilot.title` cresce 1 por conversa nova ────────
  const st = somaPorOperacao['copilot.title'];
  diga('\n── contadores agora ──');
  for (const op of OPERACOES) {
    const s = somaPorOperacao[op];
    diga(`  ${op.padEnd(14)} calls=${s.calls}  promptTokens=${s.promptTokens}  completionTokens=${s.completionTokens}`);
  }
  conferir('E5a — o extrato tem a linha rica `copilot.title` com calls ≥ 1', st.calls >= 1, `calls=${st.calls}`);
  if (baseline) {
    // Conversas criadas com a geração DESLIGADA (o controle do elo 7 estrito)
    // não pagam título: saem da conta de "1 por conversa nova".
    const comTitulo = criadasDepois.filter((c) => c.ID !== idControle);
    const deltaCalls = st.calls - Number((baseline.contadores['copilot.title'] || {}).calls || 0);
    const turnosNovos = criadasDepois.reduce((n, c) => n + Number(c.turns || 0), 0);
    nota(`desde a linha de base: ${criadasDepois.length} conversa(s) nova(s) (${comTitulo.length} com geração ligada), ${turnosNovos} turno(s) nelas; Δcalls(copilot.title)=${deltaCalls}`);
    conferir('E5a\' — Δcalls(copilot.title) == conversas novas com geração ligada (1 por conversa, 0 por turno seguinte)',
      deltaCalls === comTitulo.length,
      `Δcalls=${deltaCalls} conversas novas com geração=${comTitulo.length}`);
  }

  // ── E5b — o custo do título mora no trace do TURNO ───────────────────────
  const t1 = await primeiroTurno(idNova);
  conferir('E5b — o 1º turno da nova tem trace com promptTokens > 0', !!t1 && Number(t1.promptTokens) > 0,
    t1 ? `promptTokens=${t1.promptTokens} completionTokens=${t1.completionTokens} outcome=${t1.outcome}` : 'sem trace de 1º turno');
  if (baseline) {
    const tracesNovos = await ler(SELECT.from(TRACES).columns('ID', 'promptTokens', 'completionTokens', 'conversation_ID')
      .where({ operation: 'copilot.chat', createdAt: { '>': baseline.at } }));
    const somaTraces = tracesNovos.reduce((n, t) => n + Number(t.promptTokens || 0), 0);
    const somaDeltas = OPERACOES_DO_TURNO.reduce((n, op) => n
      + (somaPorOperacao[op].promptTokens - Number((baseline.contadores[op] || {}).promptTokens || 0)), 0);
    conferir('E5b\' — Σ promptTokens dos traces novos == Σ Δ dos três contadores (plano + resposta + título, sem trace próprio)',
      tracesNovos.length > 0 && somaTraces === somaDeltas,
      `traces novos=${tracesNovos.length} Σtraces=${somaTraces} Σdeltas=${somaDeltas} (Δtitle.prompt=${st.promptTokens - Number((baseline.contadores['copilot.title'] || {}).promptTokens || 0)})`);
  }

  // ── E7 — a latência do 1º turno não cresceu ──────────────────────────────
  diga('\n── elo 7 — latência do 1º turno ──');
  const dNova = t1 ? Number(t1.durationMs) : NaN;
  nota(`nova: durationMs=${dNova} vista=${t1 ? t1.vista : '?'}`);
  if (idControle) {
    const tc = await primeiroTurno(idControle);
    const dCtl = tc ? Number(tc.durationMs) : NaN;
    nota(`controle (flag desligada): durationMs=${dCtl} vista=${tc ? tc.vista : '?'}`);
    conferir('E7 (estrito) — nova ≤ 1,25 × controle com a geração desligada',
      Number.isFinite(dNova) && Number.isFinite(dCtl) && dNova <= dCtl * 1.25,
      `razão=${(dNova / dCtl).toFixed(2)} — acima de 1,25 o 'await' do título provavelmente foi parar antes do planner (Diretiva 8)`);
  } else {
    const deployAt = ms(process.env.PROBE_DEPLOY_AT || (baseline && baseline.deployAt) || DEPLOY_PADRAO);
    let controle = baseline && Array.isArray(baseline.controle) ? baseline.controle : null;
    if (!controle) {
      controle = [];
      for (const c of conversas) {
        if (ms(c.createdAt) >= deployAt) continue;
        const t = await primeiroTurno(c.ID);
        if (t && t.outcome === 'OK' && Number(t.durationMs) > 0) controle.push({ durationMs: Number(t.durationMs), vista: t.vista });
      }
    }
    const mesmaVista = controle.filter((x) => t1 && x.vista && x.vista === t1.vista).map((x) => x.durationMs);
    const todos = controle.map((x) => x.durationMs);
    const grupo = mesmaVista.length >= 2 ? mesmaVista : todos;
    nota(`proxy: ${grupo.length} 1º(s) turno(s) pré-deploy${mesmaVista.length >= 2 ? ' da MESMA vista' : ' (todas as vistas)'} — mediana=${mediana(grupo)} max=${grupo.length ? Math.max(...grupo) : '-'}`);
    conferir('E7 (proxy) — a nova cabe na distribuição dos 1ºs turnos sem título (≤ max, ou ≤ 1,5 × mediana)',
      Number.isFinite(dNova) && grupo.length > 0 && (dNova <= Math.max(...grupo) || dNova <= mediana(grupo) * 1.5),
      grupo.length ? `nova=${dNova} max=${Math.max(...grupo)} 1,5×mediana=${(mediana(grupo) * 1.5).toFixed(0)}` : 'sem grupo de controle');
    nota('o proxy é sinal, não prova: para a versão estrita, desligue `AI_CHAT_TITLE_GENERATED`, faça a MESMA pergunta numa conversa nova e rode com PROBE_CONV_CONTROLE');
  }

  diga('');
  diga(falhas === 0 ? 'OK — os elos 4, 5 e 7 fecham no HANA real.' : `FALHA — ${falhas} conferência(s) falharam.`);
  process.exit(falhas === 0 ? 0 : 1);
})().catch((e) => { diga(`FALHA — ${e.stack || e.message}`); process.exit(1); });
