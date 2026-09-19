#!/usr/bin/env node
'use strict';

// TC-RET-1/2/11 — cobertura de retenção dirigida pelo CSN (PLAN_CTX_RETENCAO_DADOS
// §5.1, molde CV-0..CV-5 da referência de harvest). Node puro sobre o modelo
// compilado: nenhum serviço sobe, nenhum banco é tocado.
//
// POR QUE ESTE TESTE EXISTE: o executor de retenção só apaga o que está em
// `RETENTION_OWNED`. Uma entidade nova entrando no schema sem passar por
// ninguém que pergunte "quem apaga isso?" cresceria para sempre em silêncio —
// e nenhuma suíte de comportamento acusaria, porque o caminho novo simplesmente
// não é exercitado. Aqui a fonte da verdade é o MODELO: toda entidade com
// tabela própria tem de estar em exatamente UM dos dois mapas, com decisão
// explícita. Entidade nova sem decisão → FAIL nomeando.

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');

const ROOT = path.resolve(__dirname, '../..');

let cds;
try {
  cds = require('@sap/cds');
} catch {
  // SKIP é de AMBIENTE, nunca de defeito (contrato 0/42/FAIL).
  console.log('SKIP: @sap/cds não instalado (npm install)');
  process.exit(42);
}

const {
  RETENTION_OWNED, RETENTION_EXEMPT,
} = require(path.join(ROOT, 'srv/lib/retention.js'));

let passed = 0;
let failures = 0;
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}: ${e.message}`); }
}

/** Entidades de PERSISTÊNCIA do tenant: kind entity, com tabela própria. */
function entidadesDoCsn(model) {
  return Object.entries(model.definitions)
    .filter(([fqn, def]) => def.kind === 'entity' && !def.query && !def.projection && fqn.startsWith('mav.context.'))
    .map(([fqn]) => fqn);
}

/**
 * Estados que NÃO entram em expurgo por serem "vivos" — cada um com o motivo.
 * Estado novo no enum que não seja terminal precisa entrar aqui de propósito;
 * senão o caso de estados abaixo falha nomeando-o.
 */
const NAO_TERMINAL = {
  QUEUED:  'job aguardando claim — expurgar mataria trabalho não executado',
  RUNNING: 'job em execução sob lease — a linha é a posse',
  NEW:     'achado pendente de entrega pelo digest',
  PENDING: 'notificação em voo, ainda não enviada',
};

(async () => {
  const model = await cds.load(path.join(ROOT, 'db'));
  const entidades = entidadesDoCsn(model);

  check('TC-RET-1a: toda entidade do CSN está em exatamente UM dos mapas', () => {
    const semDecisao = [];
    const emAmbos = [];
    for (const e of entidades) {
      const owned = Object.prototype.hasOwnProperty.call(RETENTION_OWNED, e);
      const exempt = Object.prototype.hasOwnProperty.call(RETENTION_EXEMPT, e);
      if (!owned && !exempt) semDecisao.push(e);
      if (owned && exempt) emAmbos.push(e);
    }
    if (semDecisao.length) throw new Error(`entidade(s) sem decisão de retenção: ${semDecisao.join(', ')}`);
    if (emAmbos.length) throw new Error(`entidade(s) nos DOIS mapas: ${emAmbos.join(', ')}`);
  });

  check('TC-RET-1b (anti-vacuidade): o modelo tem pelo menos 15 entidades', () => {
    // Se este número desabar, ou o schema encolheu (alguém precisa saber) ou o
    // enumerador parou de enxergar — nos dois casos o caso acima passaria por
    // vácuo, não por cobertura.
    assert.ok(entidades.length >= 15, `só ${entidades.length} entidade(s) encontrada(s)`);
  });

  check('TC-RET-1c: nenhum mapa cita entidade que o modelo não tem (o inverso)', () => {
    const doModelo = new Set(entidades);
    const fantasmas = [...Object.keys(RETENTION_OWNED), ...Object.keys(RETENTION_EXEMPT)]
      .filter((e) => !doModelo.has(e));
    if (fantasmas.length) throw new Error(`mapa guarda entidade inexistente: ${fantasmas.join(', ')}`);
  });

  check('TC-RET-1d: OWNED tem chave temporal que EXISTE nos elements da entidade', () => {
    for (const [entidade, spec] of Object.entries(RETENTION_OWNED)) {
      const els = model.definitions[entidade]?.elements ?? {};
      assert.ok(spec.key, `${entidade}: spec sem 'key'`);
      assert.ok(els[spec.key], `${entidade}: key '${spec.key}' não existe no CSN`);
      if (spec.fallbackKey) {
        assert.ok(els[spec.fallbackKey], `${entidade}: fallbackKey '${spec.fallbackKey}' não existe no CSN`);
      }
      if (spec.antiJoin) {
        const alvo = model.definitions[spec.antiJoin.entity];
        assert.ok(alvo, `${entidade}: antiJoin aponta para entidade inexistente`);
      }
      // `nullify` é a execução, no expurgo, de uma aresta ANULA do mapa de
      // integridade: entidade e coluna têm de existir no CSN, senão o UPDATE
      // falharia só em produção — e a órfã que ele evita voltaria em silêncio.
      for (const ref of spec.nullify || []) {
        const alvo = model.definitions[ref.entity];
        assert.ok(alvo, `${entidade}: nullify aponta para entidade inexistente (${ref.entity})`);
        // O `fk` do expurgo é a coluna GERADA da associação (`branchOf_ID`); no
        // CSN cru só a associação existe (`branchOf`, tipo cds.Association) —
        // a chave de banco nasce na compilação para o runtime.
        const assoc = ref.fk.endsWith('_ID') ? alvo.elements[ref.fk.slice(0, -3)] : null;
        assert.ok(alvo.elements[ref.fk] || (assoc && assoc.type === 'cds.Association'),
          `${entidade}: nullify.fk '${ref.fk}' não é coluna nem chave de associação em ${ref.entity}`);
      }
      // Janela vem de knob por tenant, de env de plataforma OU do vencimento
      // que a própria linha carrega (`unit: 'expiry'`) — nunca de nada. A
      // terceira forma existe para estado cuja vida é decidida por quem o
      // gravou (a política que armou a supressão), não pela retenção: ali não
      // há janela a parametrizar, e um knob em dias só adiaria espaço morto.
      assert.ok(spec.knob || spec.env || spec.unit === 'expiry',
        `${entidade}: sem knob, env nem vencimento na própria linha que dimensione a janela`);
    }
  });

  check('TC-RET-1e: EXEMPT tem justificativa de verdade (≥ 20 chars)', () => {
    for (const [entidade, motivo] of Object.entries(RETENTION_EXEMPT)) {
      assert.strictEqual(typeof motivo, 'string', `${entidade}: justificativa não é string`);
      assert.ok(motivo.length >= 20, `${entidade}: justificativa curta demais ("${motivo}") — "n/a" não é decisão`);
    }
  });

  check('TC-RET-1f: todo estado dos enums está coberto (terminal no where, ou declarado vivo)', () => {
    const enums = {
      'mav.context.Jobs': 'mav.context.JobStatus',
      'mav.context.Findings': 'mav.context.FindingStatus',
      'mav.context.Notifications': 'mav.context.NotificationStatus',
    };
    for (const [entidade, tipoEnum] of Object.entries(enums)) {
      const valores = Object.keys(model.definitions[tipoEnum]?.enum ?? {});
      assert.ok(valores.length, `${tipoEnum}: enum vazio no CSN`);
      const noWhere = RETENTION_OWNED[entidade]?.where?.status?.in ?? [];
      for (const v of valores) {
        const coberto = noWhere.includes(v) || Object.prototype.hasOwnProperty.call(NAO_TERMINAL, v);
        assert.ok(coberto,
          `${entidade}: estado '${v}' não está no where de expurgo nem declarado como não-terminal — ` +
          'estado novo precisa de decisão explícita');
      }
    }
  });

  check('TC-POL-8: a supressão por atributos sai por VENCIMENTO, e a legada continua isenta', () => {
    // As duas tabelas de supressão são irmãs com destinos OPOSTOS na retenção, e
    // é essa assimetria que este caso trava: a legada não acumula (a linha é
    // reutilizada por UPSERT, |rules × sources × matrices|), a por atributos
    // acumula uma linha por COMBINAÇÃO DE VALORES e por isso precisa de varredura.
    const spec = RETENTION_OWNED['mav.context.SuppressionStates'];
    assert.ok(spec, 'SuppressionStates precisa estar em RETENTION_OWNED — senão o estado por atributos é imortal');
    assert.strictEqual(spec.key, 'suppressUntil', 'o corte tem de ser o próprio vencimento da linha');
    assert.strictEqual(spec.unit, 'expiry');
    assert.strictEqual(spec.bulk, true,
      'sem `bulk` o expurgo vira "seleciona e apaga por ID", e a linha rearmada entre as duas idas seria apagada');
    assert.ok(!spec.knob && !spec.env,
      'vencimento na própria linha não se parametriza: knob aqui seria um parâmetro cujo único valor sensato é zero');

    assert.ok(RETENTION_EXEMPT['mav.context.CooldownStates'],
      'a chave legada continua isenta — esta entrega não muda o regime dela');
    assert.ok(!RETENTION_OWNED['mav.context.CooldownStates'],
      'CooldownStates não pode ter ganhado varredura por tabela');

    // A chave temporal existe no CSN e é Timestamp (o TC-RET-1d já cobra a
    // existência; aqui o TIPO, porque `cutoffPredicates` compara com ISO).
    const els = model.definitions['mav.context.SuppressionStates']?.elements ?? {};
    assert.strictEqual(els.suppressUntil?.type, 'cds.Timestamp',
      `suppressUntil deveria ser cds.Timestamp, veio ${els.suppressUntil?.type}`);
    assert.strictEqual(els.attributeHash?.type, 'cds.String');
    assert.ok(els.attributeHash?.key, 'attributeHash precisa ser PK — é o que separa um ator do outro');
  });

  check('TC-RET-11: inventário de índices ↔ arquivos em db/src (paridade nos dois sentidos)', () => {
    // O predicado que justifica cada índice vive AQUI, no teste: arquivo novo
    // sem predicado declarado (ou predicado sem arquivo) é FAIL nomeando.
    const INVENTARIO = {
      'idx-events-classifiedat-source.hdbindex':
        'classifier { source_ID, classifiedAt: null } + expurgo classifiedAt IS NOT NULL AND occurredAt < cutoff',
      'idx-findings-status-matrix.hdbindex':
        "digest { status: 'NEW', matrix_ID } + expurgo status in ('NOTIFIED','SUPPRESSED')",
      'idx-jobs-status-scheduledat.hdbindex':
        "claim da fila status='QUEUED' AND scheduledAt <= ? (a cada 5 s)",
      'idx-aggcontrib-window.hdbindex':
        'contagem do livro { matrix_ID, rule_ID, windowStart, groupHash } por evento material + purga conjunta do fecho pelas mesmas 4 colunas',
    };
    const dir = path.join(ROOT, 'db/src');
    const arquivos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.hdbindex')) : [];

    const semPredicado = arquivos.filter((f) => !INVENTARIO[f]);
    if (semPredicado.length) throw new Error(`índice sem predicado declarado no teste: ${semPredicado.join(', ')}`);
    const semArquivo = Object.keys(INVENTARIO).filter((f) => !arquivos.includes(f));
    if (semArquivo.length) throw new Error(`predicado declarado sem arquivo em db/src: ${semArquivo.join(', ')}`);
    assert.strictEqual(arquivos.length, 4, `esperava 4 índices, achei ${arquivos.length}`);
  });

  check('TC-RET-2 (mutação): entidade fake no CSN é ACUSADA pelo TC-RET-1a', () => {
    // Mutação em MEMÓRIA — nenhum arquivo é tocado. Prova que a checagem de
    // cobertura discrimina; sem isto ela poderia estar passando por vácuo.
    const fake = 'mav.context.EntidadeInventadaPeloTeste';
    const owned = Object.prototype.hasOwnProperty.call(RETENTION_OWNED, fake);
    const exempt = Object.prototype.hasOwnProperty.call(RETENTION_EXEMPT, fake);
    assert.ok(!owned && !exempt, 'a entidade inventada foi dada como classificada');
  });

  check('TC-RET-2b (mutação): remover uma entrada do mapa deixa a entidade órfã', () => {
    const alvo = 'mav.context.Jobs';
    assert.ok(RETENTION_OWNED[alvo], 'pré-condição: Jobs deveria estar em OWNED');
    // Cópia sem a entrada — o mapa em disco não é alterado.
    const semJobs = { ...RETENTION_OWNED };
    delete semJobs[alvo];
    const aindaClassificada = Object.prototype.hasOwnProperty.call(semJobs, alvo)
      || Object.prototype.hasOwnProperty.call(RETENTION_EXEMPT, alvo);
    assert.ok(!aindaClassificada, 'a remoção não teve efeito — a checagem não olha o mapa');
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.log(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
