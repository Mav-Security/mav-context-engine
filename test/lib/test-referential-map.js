#!/usr/bin/env node
'use strict';

// TC-GRD-13/14 — o mapa canônico de arestas NÃO defasa (PLAN_CTX_GUARDRAILS_CUD
// §3.3, molde R4 da referência de harvest). Node puro sobre o CSN compilado:
// nenhum serviço sobe, nenhum banco é tocado.
//
// POR QUE ESTE TESTE EXISTE: o guard de DELETE (`srv/lib/referential-integrity.js`)
// só protege as arestas que alguém lembrou de listar. Uma entidade nova com FK
// para `Sources` — ou uma FK nova numa entidade existente — passaria a produzir
// órfão em silêncio, e nenhuma suíte de comportamento acusaria, porque o caminho
// novo simplesmente não é exercitado. Aqui a fonte da verdade é o MODELO: toda
// association gerenciada apontando para um dos 4 pais graváveis tem de estar
// classificada (BLOQUEIA/LIMPA/ANULA) ou explicitamente listada como Composition
// de deep-delete deliberado. Aresta nova sem decisão → FAIL nomeando a aresta.

const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

let cds;
try {
  cds = require('@sap/cds');
} catch {
  // SKIP é de AMBIENTE, nunca de defeito (contrato 0/42/FAIL). Se `@sap/cds`
  // está instalado, esta suíte TEM de rodar — SKIP indevido é guarda inerte.
  console.log('SKIP: @sap/cds não instalado (npm install)');
  process.exit(42);
}

const {
  CHILD_EDGES, COMPOSITION_KEPT, BLOQUEIA, LIMPA, ANULA, BLOQUEIA_ATIVOS_ANULA_TERMINAIS,
} = require(path.join(ROOT, 'srv/lib/referential-integrity.js'));

let passed = 0;
let failures = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}: ${e.message}`); }
}

/**
 * TODO PAI QUE O PRODUTO APAGA — não "todo pai gravável pela API".
 *
 * A distinção passou a importar quando `deleteConversation` nasceu: a projeção
 * `AiConversations` continua `@readonly` (não há PATCH nem DELETE por OData),
 * mas o produto **apaga** aquela linha por uma action, e as filhas dela não têm
 * cascade nem constraint de banco. Um mapa que só enumerasse o que é gravável
 * por CRUD deixaria de fora exatamente a árvore mais perigosa do modelo.
 *
 * Se alguém devolver `AiConversations` para fora daqui por coerência com o nome
 * antigo, a exclusão da conversa volta a poder deixar mensagens e traces órfãos
 * sem nenhuma guarda reclamar — que foi o estado que esta lista passou a impedir.
 */
const PAIS_GRAVAVEIS = [
  'mav.context.Systems',
  'mav.context.Sources',
  'mav.context.Rules',
  'mav.context.RuleMatrices',
  'mav.context.AiConversations',
];

/**
 * Enumera, do CSN, toda aresta FILHA→PAI gravável.
 *
 * Só associations GERENCIADAS entram: elas são as que criam a coluna de FK
 * (`<elemento>_ID`) na filha, que é o que o guard consulta. Elementos com
 * cláusula `on` são o lado PAI da relação (backlinks e Compositions declaradas
 * no pai) — contá-los duplicaria cada aresta e faria o teste exigir
 * classificação de algo que não tem coluna.
 */
function enumerarArestas(model) {
  const arestas = [];
  for (const [fqn, def] of Object.entries(model.definitions)) {
    if (def.kind !== 'entity') continue;
    for (const [nome, el] of Object.entries(def.elements ?? {})) {
      if (!el.target || !PAIS_GRAVAVEIS.includes(el.target)) continue;
      if (el.on) continue;                       // lado pai: sem coluna própria
      arestas.push({ entity: fqn, fk: `${nome}_ID`, target: el.target, elemento: nome });
    }
  }
  return arestas;
}

function classificada(aresta) {
  const noMapa = CHILD_EDGES
    .find((p) => p.parent === aresta.target)?.edges
    .some((e) => e.entity === aresta.entity && e.fk === aresta.fk);
  const kept = COMPOSITION_KEPT.some((c) => c.entity === aresta.entity && c.fk === aresta.fk);
  return Boolean(noMapa || kept);
}

(async () => {
  const model = await cds.load(path.join(ROOT, 'db'));
  const arestas = enumerarArestas(model);

  check('TC-GRD-13: toda aresta do CSN para um pai gravável está classificada', () => {
    const orfas = arestas.filter((a) => !classificada(a));
    if (orfas.length) {
      const lista = orfas.map((a) => `${a.entity}.${a.elemento} → ${a.target}`).join('; ');
      throw new Error(`aresta(s) sem decisão no mapa: ${lista}`);
    }
  });

  check('TC-GRD-13b (anti-vacuidade): o modelo tem pelo menos 15 arestas classificadas', () => {
    // Se este número cair, ou o schema encolheu (e alguém precisa saber) ou o
    // enumerador parou de enxergar as arestas — nos dois casos o TC-GRD-13
    // acima estaria passando por vácuo, não por cobertura.
    if (arestas.length < 15) {
      throw new Error(`só ${arestas.length} aresta(s) encontrada(s) — o enumerador ou o schema mudaram`);
    }
  });

  check('TC-GRD-13c: todo modo declarado no mapa é um dos quatro conhecidos', () => {
    const validos = [BLOQUEIA, LIMPA, ANULA, BLOQUEIA_ATIVOS_ANULA_TERMINAIS];
    for (const pai of CHILD_EDGES) {
      for (const e of pai.edges) {
        if (!validos.includes(e.mode)) {
          throw new Error(`${pai.parent} → ${e.entity}.${e.fk}: modo desconhecido '${e.mode}'`);
        }
        if (e.mode === BLOQUEIA_ATIVOS_ANULA_TERMINAIS && !e.activeWhere) {
          throw new Error(`${e.entity}.${e.fk}: modo misto exige activeWhere`);
        }
        if (e.mode !== LIMPA && !e.label) {
          throw new Error(`${e.entity}.${e.fk}: aresta bloqueante precisa de label (vai na mensagem)`);
        }
      }
    }
  });

  check('TC-GRD-13d: o mapa não lista aresta que o modelo não tem (o inverso da 13)', () => {
    const doModelo = new Set(arestas.map((a) => `${a.entity}|${a.fk}`));
    const fantasmas = [];
    for (const pai of CHILD_EDGES) {
      for (const e of pai.edges) {
        if (!doModelo.has(`${e.entity}|${e.fk}`)) fantasmas.push(`${e.entity}.${e.fk}`);
      }
    }
    for (const c of COMPOSITION_KEPT) {
      if (!doModelo.has(`${c.entity}|${c.fk}`)) fantasmas.push(`${c.entity}.${c.fk} (COMPOSITION_KEPT)`);
    }
    if (fantasmas.length) {
      throw new Error(`o mapa guarda aresta(s) inexistente(s) no schema: ${fantasmas.join('; ')}`);
    }
  });

  check('TC-GRD-14 (mutação): aresta nova no modelo, ausente do mapa, é ACUSADA', () => {
    // Mutação em MEMÓRIA — nenhum arquivo é tocado. Prova que o TC-GRD-13 tem
    // poder discriminador: se ele passasse com uma aresta fantasma no modelo,
    // seria decorativo.
    const fake = { entity: 'mav.context.EntidadeInventada', fk: 'source_ID', target: 'mav.context.Sources', elemento: 'source' };
    if (classificada(fake)) throw new Error('a aresta inventada foi dada como classificada');
  });

  check('TC-GRD-14b (mutação): remover uma entrada do mapa faz a aresta real ficar órfã', () => {
    const real = arestas.find((a) => a.entity === 'mav.context.Events' && a.fk === 'source_ID');
    if (!real) throw new Error('pré-condição: Events.source_ID deveria existir no modelo');

    // Cópia com a entrada removida — o mapa em disco não é alterado.
    const semEvents = CHILD_EDGES.map((p) => ({
      ...p, edges: p.edges.filter((e) => !(e.entity === 'mav.context.Events' && e.fk === 'source_ID')),
    }));
    const aindaClassificada = semEvents
      .find((p) => p.parent === real.target)?.edges
      .some((e) => e.entity === real.entity && e.fk === real.fk);
    if (aindaClassificada) throw new Error('a remoção não teve efeito — a checagem não olha o mapa');
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.log(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
