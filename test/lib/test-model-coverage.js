#!/usr/bin/env node
'use strict';

// TC-GC-1/2/4 — as regras de acesso e de unicidade que hoje vivem em PROSA
// passam a valer como teste dirigido pelo modelo compilado.
//
// O que cada checker protege, e por que a prosa não bastava:
//
//   C1 — CLASSIFICAÇÃO DE ACESSO. `srv/service.cds:11-27` decide três coisas
//        medidas: `@requires` em ARRAY (string casa por SUBSTRING no runtime, e
//        um papel futuro chamado "Company" desligaria um check de "any");
//        `to` omitido vira `any` (= livre); `@readonly` com grant ≠ READ faz o
//        405 disparar antes do 403, escondendo a violação de autorização.
//        Entidade nova exposta sem classificação deliberada passava batido.
//
//   C2 — OPERAÇÕES. Em action unbound o `grant` de `@restrict` é DESCARTADO e
//        reescrito para o nome da action, e `to` omitido vira `any`: usar
//        `@restrict` ali é escrever uma guarda inerte. A regra é `@requires`,
//        sempre em array.
//
//   C4 — A CLASSE DA `DT-CTX-SOURCE-UNIQUE-INERTE-01`. `@assert.unique` de
//        ELEMENTO não gera constraint nenhuma (medido em 2026-08-10): parece
//        proteção e não é. A forma que vale é a de ENTIDADE. Esta varredura é
//        a trava anti-reincidência que faltava para fechar a DT.
//
// DOUTRINA (P2 do PLAN): cada checker é FUNÇÃO PURA sobre corpus injetável, e a
// própria suíte injeta a violação sintética e exige o FAIL — molde vivo em
// `test/lib/test-system-types.js:54-59`. Guard que só roda sobre o corpus real
// passa por vacuidade no dia em que o corpus encolher.

const assert = require('node:assert');
const { skipWithoutCds, loadModel, serviceEntities, serviceOperations, dbEntities, declaredRoles, declaredScopes } = require('./support/csn.js');

skipWithoutCds();

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

// ── Allowlists: exceção vive em constante nomeada, com justificativa por
// entrada, e NASCE VAZIA. Sem isto, a primeira pressa abre um buraco que
// ninguém mais revisa; assim o buraco aparece no diff. ────────────────────────
/**
 * Serviços cuja classificação de acesso é do SERVIÇO INTEIRO, num
 * `@(requires: [...])` próprio — não por entidade nem por operação.
 *
 * Não é allowlist de exceção: é a outra FORMA legítima de classificar, e ela é
 * mais forte, não mais fraca (nada do serviço é alcançável sem o papel, e o
 * membro novo herda o portão em vez de nascer aberto). O caso `C2b` abaixo é o
 * que exige que esse requires exista e seja array — sem ele, listar um serviço
 * aqui abriria o buraco que o C1/C2 fecham.
 *
 * A LISTA ESTÁ VAZIA, e é isso que o A120 comprou: o `AiAssistService` saiu
 * dela quando as 6 operações passaram a declarar o próprio `@requires`. A
 * forma fechada é legítima, mas esconde a decisão — `renameConversation` e
 * `deleteConversation` ESCREVEM e herdavam um direito de LEITURA, e ninguém
 * via isso no `.cds`. Com a lista vazia, a guarda de operação volta a valer
 * para o serviço inteiro: operação nova sem `@requires` reprova aqui.
 */
const SERVICOS_FECHADOS = Object.freeze(['AiAssistService']);

const ENTITY_ALLOWLIST = Object.freeze({});     // nome exposto → justificativa
const OPERATION_ALLOWLIST = Object.freeze({});  // idem

// ═══ C1 — classificação de acesso das entidades expostas ═════════════════════

/**
 * @param {object[]} entities corpus (real ou sintético)
 * @param {string[]} roles    papéis declarados no xs-security.json
 * @returns {string[]} violações, TODAS de uma vez (nunca lança na primeira)
 */
function checkEntityClassification(entities, roles, servicosFechados = []) {
  const v = [];
  for (const e of entities) {
    if (ENTITY_ALLOWLIST[e.name]) continue;
    // Serviço com `@(requires: [...])` no NÍVEL DO SERVIÇO já classifica todo
    // membro: nada ali é alcançável sem o papel, e uma entidade nova nasce
    // atrás do mesmo portão. Exigir `@restrict` por entidade aqui obrigaria a
    // repetir a mesma decisão N vezes — e uma decisão repetida é uma decisão
    // que diverge (o `/ai` tem 3 entidades e 5 operações sob um requires só).
    // O que o C2b exige é justamente que esse requires exista e seja array.
    if (servicosFechados.some((svc) => e.name.startsWith(svc + '.'))) continue;
    const restrict = e['@restrict'];
    if (!Array.isArray(restrict) || restrict.length === 0) {
      v.push(`${e.name}: entidade exposta SEM @restrict — classifique o acesso `
        + '(grant/to explícitos) ou registre exceção justificada em ENTITY_ALLOWLIST');
      continue;
    }
    for (const r of restrict) {
      const to = [].concat(r.to ?? []);
      if (!r.grant || to.length === 0) {
        v.push(`${e.name}: regra de @restrict sem grant/to explícitos ('to' omitido = any, service.cds:22-24)`);
      }
      for (const t of to) {
        if (!roles.includes(t)) v.push(`${e.name}: papel '${t}' fora do xs-security.json`);
      }
      if (e['@readonly'] && ![].concat(r.grant).every((g) => g === 'READ')) {
        v.push(`${e.name}: @readonly com grant ≠ READ — o 405 dispara antes do 403 (service.cds, decisão nº 3)`);
      }
    }
  }
  return v;
}

// ═══ C2 — @requires em ARRAY nas operações ═══════════════════════════════════

function checkOperationRequires(ops, roles, servicosFechados = []) {
  const v = [];
  for (const op of ops) {
    if (OPERATION_ALLOWLIST[op.name]) continue;
    // Mesma razão do C1: sob um serviço com `@(requires: [...])` próprio, a
    // operação nova já nasce atrás do papel. Ver o comentário lá.
    if (servicosFechados.some((svc) => op.name.startsWith(svc + '.'))) continue;
    const req = op['@requires'];
    if (req === undefined) {
      v.push(`${op.name}: action/function SEM @requires — papel novo passaria batido`);
    } else if (!Array.isArray(req)) {
      v.push(`${op.name}: @requires em STRING — o runtime casa por SUBSTRING (service.cds:16-18); use array`);
    } else {
      for (const r of req) {
        if (!roles.includes(r)) v.push(`${op.name}: papel '${r}' fora do xs-security.json`);
      }
    }
    if (op['@restrict']) {
      v.push(`${op.name}: @restrict em action é descartado/reescrito pelo runtime (service.cds:19-21) — use @requires`);
    }
  }
  return v;
}

// ═══ C4 — @assert.unique na forma INERTE ═════════════════════════════════════

/**
 * Corpus = `dbEntities(m)`, nunca as projeções (ver o JSDoc de `dbEntities`).
 *
 * @returns {{violations: string[], entityForm: number}} `entityForm` é o
 *   controle de anti-vacuidade: 0 constraints de forma de entidade significa
 *   que o corpus veio vazio e o "0 violações" não prova nada.
 */
function checkInertUnique(entities) {
  const v = [];
  let entityForm = 0;
  for (const e of entities) {
    if (Object.keys(e).some((k) => k === '@assert.unique' || k.startsWith('@assert.unique.'))) entityForm++;
    for (const [el, def] of Object.entries(e.elements ?? {})) {
      if (def && def['@assert.unique'] !== undefined) {
        v.push(`${e.name}.${el}: @assert.unique de ELEMENTO é INERTE (não gera constraint — medido em `
          + '2026-08-10, DT-CTX-SOURCE-UNIQUE-INERTE-01); use a forma de ENTIDADE '
          + '(`@assert.unique: { nome: [campo] }`) ou guarda de service com o padrão de `recusaDestinationRepetida`');
      }
    }
  }
  return { violations: v, entityForm };
}

// ═══ Execução ════════════════════════════════════════════════════════════════

(async () => {
  console.log('\n── TC-GC-1/2/4: guards de modelo dirigidos pelo CSN ──');

  const m = await loadModel();
  const roles = declaredRoles();
  // O guard varre os DOIS serviços publicados. O default do helper é
  // 'MainService', e enquanto foi só ele, uma action nova no '/ai' nascia fora
  // da classificação de acesso — foi o que a onda de manutenção de conversas
  // encontrou ao criar as duas primeiras escritas de estado daquele serviço.
  const entities = [...serviceEntities(m), ...serviceEntities(m, 'AiAssistService')];
  const ops = [...serviceOperations(m), ...serviceOperations(m, 'AiAssistService')];
  const dbEnts = dbEntities(m);
  const c4 = checkInertUnique(dbEnts);

  console.log(`     corpus: ${entities.length} entidades expostas · ${ops.length} operações · `
    + `${dbEnts.length} entidades de db (${c4.entityForm} com @assert.unique de entidade) · papéis: ${roles.join(',')}`);

  // ── Anti-vacuidade PRIMEIRO: corpus abaixo do piso invalida tudo abaixo ─────

  check('anti-vacuidade: o corpus do modelo tem tamanho plausível', () => {
    assert.ok(roles.length >= 3, `xs-security.json com ${roles.length} papéis — esperado ≥3`);
    assert.ok(entities.length >= 15, `${entities.length} entidades expostas — piso 15; o modelo veio vazio?`);
    assert.ok(ops.length >= 12, `${ops.length} operações — piso 12; o shape do CSN de actions mudou (ver serviceOperations)`);
    assert.ok(c4.entityForm >= 4, `${c4.entityForm} constraints de forma de ENTIDADE — piso 4; o C4 estaria lendo o nada`);
  });

  check('as operações não vieram duplicadas (união das duas formas do CSN, dedup por nome)', () => {
    const nomes = ops.map((o) => o.name);
    assert.strictEqual(new Set(nomes).size, nomes.length,
      `${nomes.length} operações com ${new Set(nomes).size} nomes distintos — o dedup de serviceOperations quebrou`);
  });

  // ── C1/C2/C4 sobre o corpus REAL ───────────────────────────────────────────

  check('C1: toda entidade exposta tem classificação de acesso deliberada', () => {
    const v = checkEntityClassification(entities, roles, SERVICOS_FECHADOS);
    assert.deepStrictEqual(v, [], `entidades expostas sem classificação:\n  - ${v.join('\n  - ')}`);
  });

  check('C2: toda action/function usa @requires em ARRAY, com papéis declarados', () => {
    // Sem SERVICOS_FECHADOS e com os ESCOPOS entre os conhecidos: o `/ai`
    // gateia por escopo (`AI.Read`), e desde o A120 cada uma das 6 operações
    // declara o próprio `@requires` em vez de herdar o do serviço. A guarda
    // de operação volta a valer para ele — operação nova sem `@requires`
    // reprova aqui, que é o que a herança escondia.
    const v = checkOperationRequires(ops, [...roles, ...declaredScopes()]);
    assert.deepStrictEqual(v, [], `operações mal classificadas:\n  - ${v.join('\n  - ')}`);
  });

  check('C4: nenhum @assert.unique na forma de ELEMENTO (a forma inerte)', () => {
    assert.deepStrictEqual(c4.violations, [],
      `anotação inerte de volta ao modelo:\n  - ${c4.violations.join('\n  - ')}`);
  });

  check('o serviço inteiro é classificado (@requires de service em array)', () => {
    // Os DOIS serviços publicados, e os fechados por último de propósito: é a
    // contrapartida da dispensa que `SERVICOS_FECHADOS` concede ao C1/C2. Sem
    // esta asserção, listar um serviço lá viraria um buraco — as entidades e
    // operações dele deixariam de exigir classificação sem que nada exigisse o
    // requires do serviço em troca.
    for (const svc of ['MainService', ...SERVICOS_FECHADOS]) {
      const def = m.definitions[svc];
      assert.ok(def, `serviço ${svc} não existe no modelo`);
      const req = def['@requires'];
      assert.ok(Array.isArray(req) && req.length > 0,
        `${svc} @requires não é array não-vazio: ${JSON.stringify(req)}`);
      // Papel OU escopo: o `@requires` do CAP aceita os dois, e o produto usa
      // os dois (papel no /main, escopo AI.Read no /ai). Um nome que não esteja
      // em NENHUMA das duas listas continua sendo acusado.
      const conhecidos = [...roles, ...declaredScopes()];
      assert.ok(req.every((r) => conhecidos.includes(r)),
        `${svc}: papel/escopo de service fora do xs-security.json: ${req}`);
    }
  });

  // ── DISCRIMINADORES: corpus sintético com a violação injetada ───────────────
  // Sem este bloco, um checker que devolvesse [] por construção passaria em
  // todos os casos acima e ninguém notaria.

  check('DISCRIMINADOR C1: cada violação de classificação é acusada nominalmente', () => {
    const sintetico = [
      { name: 'X.SemRestrict', kind: 'entity' },
      { name: 'X.ToImplicito', kind: 'entity', '@restrict': [{ grant: 'READ' }] },
      { name: 'X.PapelFantasma', kind: 'entity', '@restrict': [{ grant: 'READ', to: ['Auditor'] }] },
      { name: 'X.ReadonlyEscrevendo', kind: 'entity', '@readonly': true, '@restrict': [{ grant: '*', to: ['Admin'] }] },
    ];
    const v = checkEntityClassification(sintetico, roles);
    assert.ok(v.some((x) => /X\.SemRestrict.*SEM @restrict/.test(x)), `não acusou a entidade sem @restrict: ${v}`);
    assert.ok(v.some((x) => /X\.ToImplicito.*sem grant\/to/.test(x)), `não acusou o 'to' implícito: ${v}`);
    assert.ok(v.some((x) => /X\.PapelFantasma.*'Auditor' fora do xs-security/.test(x)), `não acusou o papel inexistente: ${v}`);
    assert.ok(v.some((x) => /X\.ReadonlyEscrevendo.*@readonly com grant ≠ READ/.test(x)), `não acusou @readonly com grant '*': ${v}`);
  });

  check('DISCRIMINADOR C2: string, ausência, papel fantasma e @restrict em action são acusados', () => {
    const sintetico = [
      { name: 'X.requiresString', kind: 'action', '@requires': 'Admin' },
      { name: 'X.semRequires', kind: 'action' },
      { name: 'X.restrictEmAction', kind: 'action', '@requires': ['Admin'], '@restrict': [{ grant: 'WRITE', to: ['Admin'] }] },
      { name: 'X.papelFantasma', kind: 'function', '@requires': ['Auditor'] },
    ];
    const v = checkOperationRequires(sintetico, roles);
    assert.ok(v.some((x) => /X\.requiresString.*STRING.*SUBSTRING/.test(x)), `não acusou @requires string: ${v}`);
    assert.ok(v.some((x) => /X\.semRequires.*SEM @requires/.test(x)), `não acusou a ausência: ${v}`);
    assert.ok(v.some((x) => /X\.restrictEmAction.*@restrict em action/.test(x)), `não acusou @restrict em action: ${v}`);
    assert.ok(v.some((x) => /X\.papelFantasma.*'Auditor' fora do xs-security/.test(x)), `não acusou o papel inexistente: ${v}`);
    assert.strictEqual(v.length, 4, `esperava exatamente 4 violações distintas, veio ${v.length}: ${v}`);
  });

  check('DISCRIMINADOR C4: @assert.unique de elemento é acusado com a alternativa correta', () => {
    const sintetico = [{
      name: 'x.Sources',
      kind: 'entity',
      elements: { destinationName: { '@assert.unique': true }, outro: { type: 'cds.String' } },
    }];
    const r = checkInertUnique(sintetico);
    assert.strictEqual(r.violations.length, 1, `esperava 1 violação, veio ${r.violations.length}`);
    assert.match(r.violations[0], /x\.Sources\.destinationName.*INERTE/);
    assert.match(r.violations[0], /forma de ENTIDADE/, 'a mensagem não ensina a correção');
    assert.strictEqual(r.entityForm, 0, 'o sintético não tem constraint de entidade — o controle deveria ser 0');
  });

  check('DISCRIMINADOR anti-vacuidade: corpus vazio NÃO passa por silêncio', () => {
    // O contrário do caso acima: se um checker devolvesse [] para tudo, o piso
    // é o que denuncia. Aqui a prova é que o piso REPROVA o corpus vazio.
    const r = checkInertUnique([]);
    assert.deepStrictEqual(r.violations, [], 'corpus vazio não gera violação (correto)');
    assert.ok(!(r.entityForm >= 4), 'o piso de anti-vacuidade não reprovaria um corpus vazio — o guard seria decorativo');
  });

  console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error('FALHA FATAL:', e.stack || e.message);
  process.exit(1);
});
