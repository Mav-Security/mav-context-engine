#!/usr/bin/env node
'use strict';

/**
 * check-rules-manifest.js — o conteúdo herdado tem proveniência, motivo, prova
 * e paridade com o manifesto.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * `content/rules-manifest.v1.json` é a fonte estruturada do conteúdo que o
 * produto herdou da referência: cada bloco de definição publicado lá vira uma
 * entrada, com a razão de estar ou não estar no produto escrita por extenso.
 * Nada disso se sustenta sozinho. O manifesto é um arquivo, as regras são
 * outros arquivos, e os dois envelhecem em direções diferentes:
 *
 *   • alguém edita a condição de uma regra viva e o manifesto continua dizendo
 *     `equivalent` — a afirmação "isto é o que a referência publica" vira falsa
 *     sem que nada quebre;
 *   • alguém acrescenta uma regra sem `catalog` e a proveniência some;
 *   • uma entrada fica `unreviewed` e passa despercebida na revisão;
 *   • um desdobramento por papel ganha um alvo que casa o registro do outro
 *     alvo, e as duas regras disparam pelo mesmo evento;
 *   • uma condição passa a exigir uma chave que a origem não produz, e a regra
 *     instala e nunca casa nada — alarme mudo.
 *
 * Nenhum desses estados quebra teste nenhum por conta própria. Esta guarda é o
 * que os torna vermelhos.
 *
 * ── O QUE ELA NÃO FAZ ───────────────────────────────────────────────────────
 * Não decide classificação: `status`, `reason` e `adaptation` são da curadoria
 * (`gen-rules-manifest.js --curar` e a revisão humana). Aqui só se confere que
 * a classificação registrada é COERENTE com os arquivos vivos.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema } = require('./lib/guarda');
const {
  translate, canon, MAPPING_KEYS, CRITICIDADE, STATUS, CLASSES_DE_MOTIVO, ORIGENS_DO_PRODUTO,
} = require('./gen-rules-manifest');

const MANIFESTO = 'content/rules-manifest.v1.json';
const DIR_PACKS = 'srv/packs';

/**
 * Pisos anti-vacuidade.
 *
 * O manifesto tem 148 entradas e o produto 54 regras com proveniência; os
 * números abaixo têm folga para a curadoria mexer e são altos o bastante para
 * acusar uma leitura que pare no primeiro arquivo — que é o modo de a guarda
 * sair `OK` medindo o vácuo.
 */
const PISO_ENTRADAS = 100;
const PISO_REGRAS = 40;

// ── Leitura ─────────────────────────────────────────────────────────────────

/** Os packs vivos (descontinuado fora — ele é fixture histórica, não conteúdo). */
function packsVivos(raiz) {
  const dir = path.join(raiz, DIR_PACKS);
  let nomes;
  try { nomes = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort(); } catch (_e) { return []; }
  const out = [];
  for (const nome of nomes) {
    try {
      const p = JSON.parse(fs.readFileSync(path.join(dir, nome), 'utf8'));
      if (!p.deprecated) out.push({ arquivo: `${DIR_PACKS}/${nome}`, pack: p });
    } catch (_e) { /* pack ilegível é problema de outra guarda (o boot recusa) */ }
  }
  return out;
}

/**
 * A linha de uma chave no manifesto — para o problema apontar o lugar.
 *
 * O manifesto é gerado com `JSON.stringify(…, null, 2)`, então a `key` de cada
 * entrada aparece uma vez, literal. Sem achar, devolve `null`: linha errada é
 * pior que linha nenhuma.
 */
function linhasDasChaves(texto) {
  const mapa = new Map();
  const linhas = texto.split('\n');
  for (let i = 0; i < linhas.length; i += 1) {
    const m = /^\s*"key":\s*"([^"]+)"/.exec(linhas[i]);
    if (m && !mapa.has(m[1])) mapa.set(m[1], i + 1);
  }
  return mapa;
}

/** A linha de uma `ruleKey` no arquivo do pack. */
function linhasDasRegras(texto) {
  const mapa = new Map();
  const linhas = texto.split('\n');
  for (let i = 0; i < linhas.length; i += 1) {
    const m = /^\s*"ruleKey":\s*"([^"]+)"/.exec(linhas[i]);
    if (m && !mapa.has(m[1])) mapa.set(m[1], i + 1);
  }
  return mapa;
}

/**
 * As chaves que cada origem PRODUZ, pelo registro vivo dos adaptadores.
 *
 * É o `normalize.js` do produto que responde — nunca uma lista própria, que
 * envelheceria em silêncio e faria a guarda aprovar uma condição que endereça
 * um campo que o mapper deixou de emitir.
 */
function produtoresPorOrigem(raiz) {
  try {
    const { FIELD_LISTS } = require(path.join(raiz, 'srv/connectors/normalize.js'));
    const out = {};
    for (const [id, campos] of Object.entries(FIELD_LISTS)) out[id] = campos.map((f) => f.key);
    return out;
  } catch (_e) { return {}; }
}

/** O vocabulário do motor, pelo catálogo vivo de atributos. */
function vocabulario(raiz) {
  try { return require(path.join(raiz, 'srv/lib/rule-attributes.js')).catalogFields().map((f) => f.key); }
  catch (_e) { return []; }
}

/**
 * O veredito de cada fixture positiva de um alvo contra a regra dos OUTROS
 * alvos do mesmo desdobramento.
 *
 * A medição vive aqui porque exige `normalize` e `compile` — I/O e motor. O
 * `verificar` recebe o veredito pronto e continua puro, que é o que o deixa
 * testável sem a árvore.
 */
function vereditosDaDisjuncao(raiz, entradas, regraPorCtx) {
  const out = [];
  let normalize; let compile; let knownKeys;
  try {
    ({ normalize } = require(path.join(raiz, 'srv/connectors/normalize.js')));
    ({ compile } = require(path.join(raiz, 'srv/lib/rule-evaluator.js')));
    knownKeys = vocabulario(raiz);
  } catch (_e) { return out; }

  const porChave = new Map(entradas.map((e) => [e.key, e]));
  for (const base of entradas) {
    if (!base.adaptation || base.adaptation.kind !== 'split') continue;
    const alvos = [...new Set(Object.values(base.adaptation.roles || {}))];
    for (const chaveAlvo of alvos) {
      const alvo = porChave.get(chaveAlvo);
      if (!alvo || !alvo.ctx) continue;
      for (const outraChave of alvos) {
        if (outraChave === chaveAlvo) continue;
        const outra = porChave.get(outraChave);
        const regra = outra && outra.ctx ? regraPorCtx.get(`${outra.ctx.pack}/${outra.ctx.ruleKey}`) : null;
        if (!regra) continue;
        let pred;
        try { pred = compile(regra.definition, { knownKeys }); } catch (_e) { continue; }
        for (const f of alvo.fixtures || []) {
          if (f.expect !== true || !f.raw) continue;
          let evento;
          try { evento = JSON.parse(normalize(alvo.connector, f.raw).normalized); } catch (_e) { continue; }
          let casou;
          try { casou = pred.test(evento); } catch (_e) { continue; }
          out.push({ base: base.key, alvo: chaveAlvo, outro: outraChave, origem: String(f.origin || ''), casou });
        }
      }
    }
  }
  return out;
}

function coletar(raiz) {
  let texto;
  try { texto = fs.readFileSync(path.join(raiz, MANIFESTO), 'utf8'); } catch (_e) { texto = null; }
  let manifesto = null;
  if (texto !== null) { try { manifesto = JSON.parse(texto); } catch (_e) { manifesto = null; } }

  const entradas = (manifesto && Array.isArray(manifesto.entries)) ? manifesto.entries : [];
  const linhaDaChave = texto ? linhasDasChaves(texto) : new Map();

  const regras = [];
  const regraPorCtx = new Map();
  for (const { arquivo, pack } of packsVivos(raiz)) {
    const linhas = linhasDasRegras(fs.readFileSync(path.join(raiz, arquivo), 'utf8'));
    for (const rule of pack.rules || []) {
      const item = {
        arquivo,
        linha: linhas.get(rule.ruleKey) || null,
        packId: pack.packId,
        area: pack.area || null,
        ruleKey: rule.ruleKey,
        twinOf: rule.twinOf,
        catalog: rule.catalog,
        source: rule.source,
        connectorType: rule.connectorType || null,
        criticality: rule.criticality,
        cooldownMinutes: rule.cooldownMinutes,
        notify: rule.notify,
        suppressionKeyFields: rule.suppressionKeyFields,
        definition: rule.definition,
      };
      regras.push(item);
      if (!item.twinOf) regraPorCtx.set(`${pack.packId}/${rule.ruleKey}`, item);
    }
  }

  return {
    manifestoPresente: manifesto !== null,
    arquivoManifesto: MANIFESTO,
    reference: (manifesto && manifesto.reference) || null,
    areaByClass: (manifesto && manifesto.areaByClass) || {},
    entradas,
    linhaDaChave,
    regras,
    regraPorCtx,
    produtores: produtoresPorOrigem(raiz),
    disjuncao: vereditosDaDisjuncao(raiz, entradas, regraPorCtx),
  };
}

// ── Verificação (pura) ──────────────────────────────────────────────────────

/** As folhas do `all` de topo de uma condição em árvore. */
const folhasDoTopo = (def) => {
  const w = def && def.when;
  if (!w) return [];
  return Array.isArray(w.all) ? w.all.filter((n) => n && typeof n.field === 'string') : [];
};

/** Comparação de listas de chaves — ausência dos dois lados é igualdade. */
function mesmasChaves(a, b) {
  const na = Array.isArray(a) ? a : [];
  const nb = Array.isArray(b) ? b : [];
  return na.length === nb.length && na.every((x, i) => x === nb[i]);
}

/** `dedupKeyFields` da referência traduzido para o vocabulário do produto. */
function chaveDeSupressaoEsperada(metadata) {
  const d = metadata && metadata.dedupKeyFields;
  let lista = null;
  if (Array.isArray(d)) lista = d;
  else if (typeof d === 'string' && d.trim()) { try { lista = JSON.parse(d); } catch (_e) { lista = null; } }
  if (!Array.isArray(lista) || !lista.length) return [];
  return lista.map((k) => MAPPING_KEYS[k] || k);
}

function verificar(m) {
  const problemas = [];
  const emEntrada = (e, oQue, oQueFazer) =>
    problemas.push(problema(m.arquivoManifesto, m.linhaDaChave.get(e.key) || null, `\`${e.key}\`: ${oQue}`, oQueFazer));
  const emRegra = (r, oQue, oQueFazer) =>
    problemas.push(problema(r.arquivo, r.linha, `\`${r.packId}/${r.ruleKey}\`: ${oQue}`, oQueFazer));

  const porChave = new Map(m.entradas.map((e) => [e.key, e]));

  // ── I1 — status e classe no vocabulário ───────────────────────────────────
  for (const e of m.entradas) {
    if (e.status === 'unreviewed') {
      emEntrada(e, 'ficou `unreviewed`', 'classifique a entrada: rode `--curar` e decida o que ele não decidir');
    } else if (!STATUS.includes(e.status)) {
      emEntrada(e, `status fora do vocabulário: ${JSON.stringify(e.status)}`, `use um de: ${STATUS.filter((s) => s !== 'unreviewed').join(', ')}`);
    }
    if (e.reasonClass !== null && e.reasonClass !== undefined && !CLASSES_DE_MOTIVO.includes(e.reasonClass)) {
      emEntrada(e, `classe de motivo fora do vocabulário: ${JSON.stringify(e.reasonClass)}`, `use uma de: ${CLASSES_DE_MOTIVO.join(', ')}`);
    }
    if (e.status !== 'equivalent' && !String(e.reason || '').trim()) {
      emEntrada(e, `status \`${e.status}\` sem motivo escrito`, 'escreva em `reason` o que falta ou o que mudou — status sem motivo não se revisa');
    }
  }

  // ── I2 — `ctx` ⇔ `equivalent`/`adapted`, e a prova de cada um ─────────────
  const COM_CTX = ['equivalent', 'adapted'];
  for (const e of m.entradas) {
    const temCtx = !!e.ctx;
    if (temCtx && !COM_CTX.includes(e.status)) {
      emEntrada(e, `tem \`ctx\` com status \`${e.status}\``, 'só `equivalent` e `adapted` viram regra: corrija o status ou tire o `ctx`');
    }
    const desdobrada = e.adaptation && e.adaptation.kind === 'split';
    if (!temCtx && COM_CTX.includes(e.status) && !desdobrada) {
      emEntrada(e, `status \`${e.status}\` sem \`ctx\``, 'aponte a regra viva em `ctx: { pack, ruleKey }`, ou registre o desdobramento em `adaptation.kind = "split"`');
    }
    if (!temCtx) continue;
    const comVeredito = (e.fixtures || []).filter((f) => typeof f.expect === 'boolean');
    if (!comVeredito.some((f) => f.expect === true)) {
      emEntrada(e, 'vira regra e não tem positivo', 'acrescente uma fixture `expect: true` — regra sem positivo não prova que detecta');
    }
    if (!comVeredito.some((f) => f.expect === false)) {
      emEntrada(e, 'vira regra e não tem negativo', 'acrescente uma fixture `expect: false` — regra sem negativo não prova que DISTINGUE');
    }
    for (const f of e.fixtures || []) {
      if (typeof f.expect !== 'boolean') {
        emEntrada(e, 'fixture sem veredito booleano em `expect`', 'toda fixture de entrada que virou regra é caso executável: declare `expect`');
      }
      if (!String(f.origin || '').trim()) {
        emEntrada(e, 'fixture sem `origin`', 'escreva de onde o registro veio — e, se foi adaptado, qual é a diferença');
      }
    }
  }

  // ── I3 — bijeção entrada ↔ regra viva ─────────────────────────────────────
  for (const e of m.entradas) {
    if (!e.ctx) continue;
    if (!m.regraPorCtx.has(`${e.ctx.pack}/${e.ctx.ruleKey}`)) {
      emEntrada(e, `aponta \`${e.ctx.pack}/${e.ctx.ruleKey}\`, que não existe`, 'crie a regra no pack ou tire o `ctx` e registre o motivo');
    }
  }
  const donoDaEntrada = new Map();
  for (const r of m.regras) {
    if (r.catalog === undefined) {
      emRegra(r, 'sem `catalog`', 'declare `catalog: { id, connector, variant }` da entrada do manifesto, ou `catalog: null` com `source` dizendo de onde a regra veio');
      continue;
    }
    if (r.catalog === null) {
      if (!String(r.source || '').trim()) {
        emRegra(r, '`catalog: null` sem `source`', 'regra que não vem do catálogo herdado ainda precisa dizer de onde veio');
      }
      continue;
    }
    const chave = `${r.catalog.id}/${r.catalog.connector}/${r.catalog.variant}`;
    if (!porChave.has(chave)) {
      emRegra(r, `\`catalog\` aponta \`${chave}\`, que não está no manifesto`, 'reimporte a referência (`--importar`) ou corrija a chave');
      continue;
    }
    if (r.twinOf) {
      const casa = m.regraPorCtx.get(r.twinOf.split('/').slice(0, 2).join('/'));
      if (casa && casa.catalog && canon(casa.catalog) !== canon(r.catalog)) {
        emRegra(r, 'gêmea com `catalog` diferente do da casa', 'a gêmea é a MESMA regra num segundo público: a proveniência é a mesma');
      }
      continue;
    }
    const anterior = donoDaEntrada.get(chave);
    if (anterior) {
      emRegra(r, `divide a entrada \`${chave}\` com \`${anterior}\``, 'uma entrada do catálogo vira UMA regra (a gêmea não conta): desdobre em variantes ou corrija o `catalog`');
    } else { donoDaEntrada.set(chave, `${r.packId}/${r.ruleKey}`); }
  }

  // ── I4 — paridade da definição ────────────────────────────────────────────
  for (const e of m.entradas) {
    if (!e.ctx) continue;
    const r = m.regraPorCtx.get(`${e.ctx.pack}/${e.ctx.ruleKey}`);
    if (!r) continue;
    if (e.status === 'equivalent') {
      let traduzida;
      try { traduzida = translate(e.definition); } catch (_e) { traduzida = null; }
      if (!traduzida || canon(traduzida) !== canon(r.definition)) {
        // Ancorado no PACK, e não no manifesto: quem diverge é a condição que
        // alguém editou, e é lá que se decide entre desfazer a edição e mudar
        // o status. A entrada é nomeada na própria frase.
        emRegra(r, `a condição difere da definição que a referência publica em \`${e.key}\`, e o manifesto diz \`equivalent\``,
          'desfaça a edição, ou reclassifique a entrada como `adapted` com `adaptation.kind = "diff"` e o diff em `what`');
      }
    }
    if (e.status === 'adapted' && e.adaptation && e.adaptation.kind === 'diff'
        && !(Array.isArray(e.adaptation.what) && e.adaptation.what.length)) {
      emEntrada(e, '`adapted` por diff com `what` vazio', 'escreva uma linha por folha diferente: caminho, valor da referência, valor do pack');
    }
  }

  // ── I5 — requisitos produzidos pela origem ────────────────────────────────
  for (const e of m.entradas) {
    if (!e.ctx) continue;
    if (!ORIGENS_DO_PRODUTO.includes(e.connector)) continue;   // origem sem adaptador não tem o que conferir
    const produz = new Set(m.produtores[e.connector] || []);
    if (!produz.size) continue;
    const faltam = (e.requires || []).filter((k) => !produz.has(k));
    if (faltam.length) {
      emEntrada(e, `a condição exige chave que \`${e.connector}\` não produz: ${faltam.join(', ')}`,
        'derive a chave no mapper daquela origem, ou a regra instala e nunca casa nada');
    }
  }

  // ── I6 — metadados herdados ───────────────────────────────────────────────
  for (const e of m.entradas) {
    if (!e.ctx || !e.metadata) continue;
    const r = m.regraPorCtx.get(`${e.ctx.pack}/${e.ctx.ruleKey}`);
    if (!r) continue;
    const overrides = (e.ctx && e.ctx.overrides) || {};

    const esperada = CRITICIDADE[e.metadata.critLevelId];
    if (esperada && r.criticality !== esperada && !String((overrides.criticality || {}).reason || '').trim()) {
      emEntrada(e, `criticidade \`${r.criticality}\` na regra viva, \`${esperada}\` na referência`,
        'herde a da referência, ou declare `ctx.overrides.criticality.reason` dizendo por que o produto decidiu diferente');
    }
    if (e.metadata.notify !== undefined && r.notify !== (e.metadata.notify === true)
        && !String((overrides.notify || {}).reason || '').trim()) {
      emEntrada(e, `aviso \`${r.notify}\` na regra viva, \`${e.metadata.notify === true}\` na referência`,
        'herde o da referência, ou declare `ctx.overrides.notify.reason`');
    }
    const chaves = chaveDeSupressaoEsperada(e.metadata);
    if (!mesmasChaves(r.suppressionKeyFields, chaves)) {
      emEntrada(e, `chave de supressão \`${JSON.stringify(r.suppressionKeyFields ?? null)}\` na regra viva, \`${JSON.stringify(chaves)}\` traduzida da referência`,
        'a chave de supressão é herdada: traduza `dedupKeyFields` pelo mapa, sem reescrever');
    }

    // O tempo de silêncio é EDITORIAL por padrão (a referência traz 0 s em
    // quase toda regra). Quem quiser herdá-lo declara — e aí ele é conferido.
    const inherits = (e.ctx && e.ctx.inherits) || [];
    if (Array.isArray(inherits) && inherits.includes('cooldownMinutes')) {
      const seg = e.metadata.dedupCooldownSec;
      if (seg === null || seg === undefined) {
        emEntrada(e, 'declara herdar `cooldownMinutes`, e a referência não traz `dedupCooldownSec`', 'tire da lista de herdados: não há o que herdar');
      } else if (seg % 60 !== 0) {
        emEntrada(e, `declara herdar \`cooldownMinutes\`, e a referência traz ${seg}s — não múltiplo de 60`,
          'nunca arredondado: ou o silêncio é editorial (tire da lista), ou a referência muda');
      } else if (r.cooldownMinutes !== seg / 60) {
        emEntrada(e, `silêncio \`${r.cooldownMinutes}\` min na regra viva, \`${seg / 60}\` min na referência`, 'herde o da referência ou tire da lista de herdados');
      }
    }

    // A restrição por categoria é o que impede a regra de avaliar evento de
    // outra natureza. Ela tem de EXISTIR sempre que a referência a declara; o
    // VALOR pode divergir, e aí é declaração escrita — foi assim que se viu que
    // cinco registros de Cloud Foundry no seed da referência trazem a categoria
    // do Audit Log.
    if (e.metadata.appliesToCategory) {
      const folhas = folhasDoTopo(r.definition).filter((f) => f.field === 'category' && f.op === 'eq');
      if (!folhas.length) {
        emEntrada(e, `a referência restringe à categoria \`${e.metadata.appliesToCategory}\` e a condição da regra viva não tem folha \`category eq\``,
          'acrescente `category eq <valor>` sob o `all` de topo — sem ela a regra avalia eventos de outra categoria');
      } else if (!folhas.some((f) => f.value === e.metadata.appliesToCategory)
                 && !String((overrides.category || {}).reason || '').trim()) {
        emEntrada(e, `categoria \`${folhas.map((f) => f.value).join(', ')}\` na regra viva, \`${e.metadata.appliesToCategory}\` na referência`,
          'herde a da referência, ou declare `ctx.overrides.category.reason` dizendo por que o produto decidiu diferente');
      }
    }

    // A COMPLIANCE fica FORA da conferência de área, e isto é declarado, não
    // omissão: ela é a área transversal — recebe regra de qualquer classe
    // porque o recorte dela é regulatório, não taxonômico, e é por isso que ela
    // tem gêmeas de outras áreas. Exigir que a classe a liste tornaria cada
    // gêmea um achado. Uma regra da COMPLIANCE que estivesse na área errada não
    // seria pega aqui; seria pela bijeção (I3) e pelos casos do pack.
    if (e.metadata.classId && !r.twinOf && r.packId !== 'btp-auditlog-compliance') {
      const areas = m.areaByClass[e.metadata.classId];
      const overrideArea = String((overrides.area || {}).reason || '').trim();
      if (Array.isArray(areas) && areas.length && r.area && !areas.includes(r.area) && !overrideArea) {
        emEntrada(e, `a regra viva está na área \`${r.area}\`, e a classe \`${e.metadata.classId}\` declara ${areas.join(', ')}`,
          'mova a regra para uma área que a classe lista, ou declare `ctx.overrides.area.reason`');
      }
    }
  }

  // ── I7 — desdobramento por papel ──────────────────────────────────────────
  for (const e of m.entradas) {
    if (!e.adaptation || e.adaptation.kind !== 'split') continue;
    const porPapel = (((e.metadata || {}).doc || {}).severity || {}).byRole || {};
    const roles = e.adaptation.roles || {};
    for (const papel of Object.keys(porPapel)) {
      if (!roles[papel]) {
        emEntrada(e, `o papel \`${papel}\` da referência não tem alvo em \`adaptation.roles\``, 'todo papel que a referência distingue vira alvo, ou o desdobramento perde cobertura');
      }
    }
    for (const [papel, chaveAlvo] of Object.entries(roles)) {
      const alvo = porChave.get(chaveAlvo);
      if (!alvo) {
        emEntrada(e, `o alvo \`${chaveAlvo}\` do papel \`${papel}\` não existe no manifesto`, 'crie a variante ou corrija a chave');
        continue;
      }
      if (!alvo.ctx) {
        emEntrada(alvo, `é alvo do desdobramento de \`${e.key}\` e não tem \`ctx\``, 'alvo de desdobramento vira regra: aponte-a, ou tire o papel do desdobramento');
      }
      if (!alvo.adaptation || alvo.adaptation.kind !== 'split-target' || alvo.adaptation.of !== e.key) {
        emEntrada(alvo, `é alvo de \`${e.key}\` e não declara \`adaptation.kind = "split-target"\` apontando a base`, 'o vínculo é declarado dos dois lados — senão o alvo vira variante solta');
      }
      const esperada = (porPapel[papel] || {}).critLevelId;
      if (esperada && (alvo.metadata || {}).critLevelId !== esperada) {
        emEntrada(alvo, `criticidade \`${(alvo.metadata || {}).critLevelId}\` para o papel \`${papel}\`, \`${esperada}\` na referência`,
          'o desdobramento existe justamente para cada papel ficar com a severidade que a referência dá');
      }
    }
  }
  for (const v of m.disjuncao) {
    if (!v.casou) continue;
    const alvo = porChave.get(v.alvo);
    const oQue = `o positivo deste alvo também casa a regra de \`${v.outro}\` — o desdobramento por papel não separa (${v.origem.slice(0, 80)})`;
    if (alvo) emEntrada(alvo, oQue, 'as condições dos alvos têm de ser disjuntas: um evento pertence a UM papel');
    else problemas.push(problema(m.arquivoManifesto, null, `\`${v.alvo}\`: ${oQue}`, 'as condições dos alvos têm de ser disjuntas'));
  }

  // ── I8 — referência ───────────────────────────────────────────────────────
  const docs = (m.reference && m.reference.docs) || {};
  if (!Object.keys(docs).length) {
    problemas.push(problema(m.arquivoManifesto, null, '`reference.docs` vazio', 'reimporte a referência: sem os documentos lidos não há como saber o que envelheceu'));
  } else {
    for (const e of m.entradas) {
      const doc = e.origin && e.origin.doc;
      if (doc && !Object.prototype.hasOwnProperty.call(docs, doc)) {
        emEntrada(e, `veio de \`${doc}\`, que não está em \`reference.docs\``, 'reimporte: a entrada aponta um documento que o manifesto não registra ter lido');
      }
    }
    // O texto livre de `source` também cita a referência, e a citação tem de
    // apontar documento que o manifesto registra ter lido. Uma âncora em
    // documento fora do hash quebra sem nada acusar — foi o caso de um README
    // citado com número de linha, que a importação não lê e por isso não vigia.
    const CITACAO = /(?:rules-catalog\/)?((?:[A-Z][A-Z0-9_]*\/){2}[A-Za-z0-9_.-]+\.md|Candidatos_Regras\.md)/g;
    for (const r of m.regras) {
      if (typeof r.source !== 'string') continue;
      for (const c of r.source.matchAll(CITACAO)) {
        if (!Object.prototype.hasOwnProperty.call(docs, c[1])) {
          emRegra(r, `cita \`${c[1]}\`, que não está em \`reference.docs\``,
            'cite um documento que a importação lê, ou tire a citação — âncora em documento fora do hash quebra sem nada acusar');
        }
      }
    }
  }

  return problemas;
}

// ── Self-test ───────────────────────────────────────────────────────────────

/**
 * Um modelo MÍNIMO e íntegro: três entradas (uma equivalente com regra, uma
 * base desdobrada e um alvo), duas regras vivas e um desdobramento de um papel.
 * Cada caso muda UMA dimensão — às vezes em dois lugares, quando a dimensão
 * vive nos dois lados (o produtor e o `requires`, a referência e o pack); os
 * controles negativos existem para provar que o
 * que a guarda aceita é o que ela deve aceitar.
 */
const DEF_REF = { when: { all: [{ field: 'eventType', op: 'eq', value: 'user.created' }] } };
const DEF_ALVO = { when: { all: [{ field: 'cfEventType', op: 'eq', value: 'audit.user.space_manager_add' }] } };
const DEF_OUTRO = { when: { all: [{ field: 'cfEventType', op: 'eq', value: 'audit.user.space_developer_add' }] } };

const fixturas = () => ([
  { kind: 'positive', origin: 'doc.md:1-5 · bloco real', raw: { a: 1 }, expect: true },
  { kind: 'negative', origin: 'doc.md:9-12 · cópia adaptada, 1 diferença', raw: { a: 2 }, expect: false },
]);

function modeloBase() {
  const entradas = [
    {
      key: 'USER_CREATED/AUDITLOG/base', connector: 'AUDITLOG', status: 'equivalent', reasonClass: null, reason: '',
      origin: { doc: 'IDENTITY/USER_CREATED/AUDITLOG.md' }, definition: DEF_REF, requires: ['eventType'],
      metadata: { critLevelId: 'P2', notify: true, dedupKeyFields: [] },
      adaptation: null, ctx: { pack: 'btp-auditlog-identity', ruleKey: 'user-created' }, fixtures: fixturas(),
    },
    {
      key: 'GRANT/CF_EVENTS/base', connector: 'CF_EVENTS', status: 'adapted', reasonClass: 'policy',
      reason: 'desdobrada nas variantes por papel', origin: { doc: 'ACCESS/GRANT/CF_EVENTS.md' },
      definition: DEF_ALVO, requires: ['cfEventType'],
      metadata: { doc: { severity: { byRole: { space_manager: { critLevelId: 'P1' } } } } },
      adaptation: { kind: 'split', roles: { space_manager: 'GRANT/CF_EVENTS/space-manager' } },
      ctx: null, fixtures: [],
    },
    {
      key: 'GRANT/CF_EVENTS/space-manager', connector: 'CF_EVENTS', status: 'adapted', reasonClass: 'policy',
      reason: 'variante do papel space_manager', origin: { doc: 'ACCESS/GRANT/CF_EVENTS.md' },
      definition: DEF_ALVO, requires: ['cfEventType'],
      metadata: { critLevelId: 'P1', notify: false, dedupKeyFields: [] },
      adaptation: { kind: 'split-target', of: 'GRANT/CF_EVENTS/base', role: 'space_manager', roles: ['space_manager'] },
      ctx: { pack: 'btp-auditlog-identity', ruleKey: 'grant-cf-space-manager' }, fixtures: fixturas(),
    },
  ];
  const regras = [
    {
      arquivo: 'srv/packs/btp-auditlog-identity.v1.json', linha: 10, packId: 'btp-auditlog-identity', area: 'IDENTITY',
      ruleKey: 'user-created', twinOf: undefined, catalog: { id: 'USER_CREATED', connector: 'AUDITLOG', variant: 'base' },
      connectorType: 'AUDITLOG', criticality: 'MEDIUM', cooldownMinutes: 30, notify: true,
      suppressionKeyFields: undefined, definition: DEF_REF,
    },
    {
      arquivo: 'srv/packs/btp-auditlog-identity.v1.json', linha: 40, packId: 'btp-auditlog-identity', area: 'IDENTITY',
      ruleKey: 'grant-cf-space-manager', twinOf: undefined, catalog: { id: 'GRANT', connector: 'CF_EVENTS', variant: 'space-manager' },
      connectorType: 'CF_EVENTS', criticality: 'HIGH', cooldownMinutes: 30, notify: false,
      suppressionKeyFields: undefined, definition: DEF_ALVO,
    },
  ];
  return {
    manifestoPresente: true,
    arquivoManifesto: MANIFESTO,
    reference: { docs: { 'IDENTITY/USER_CREATED/AUDITLOG.md': 'h1', 'ACCESS/GRANT/CF_EVENTS.md': 'h2' } },
    areaByClass: { IDENTITY_ACCESS: ['IDENTITY'] },
    entradas,
    linhaDaChave: new Map(entradas.map((e, i) => [e.key, 100 + i])),
    regras,
    regraPorCtx: new Map(regras.map((r) => [`${r.packId}/${r.ruleKey}`, r])),
    produtores: { AUDITLOG: ['eventType', 'category'], CF_EVENTS: ['cfEventType', 'category', 'isSystemUser'], S4_EVENTS: ['eventType'] },
    disjuncao: [],
  };
}

/** Clona o modelo e aplica UMA mutação — o resto fica igual, por construção. */
function modeloCom(mutar) {
  const m = modeloBase();
  // `structuredClone` não copia Map com identidade útil aqui; o clone é raso
  // nos índices e profundo nos dados, que é o que as mutações tocam.
  const clone = {
    ...m,
    entradas: JSON.parse(JSON.stringify(m.entradas)),
    regras: JSON.parse(JSON.stringify(m.regras)),
    disjuncao: [...m.disjuncao],
    produtores: JSON.parse(JSON.stringify(m.produtores)),
    areaByClass: JSON.parse(JSON.stringify(m.areaByClass)),
  };
  clone.linhaDaChave = new Map(clone.entradas.map((e, i) => [e.key, 100 + i]));
  clone.regraPorCtx = new Map(clone.regras.map((r) => [`${r.packId}/${r.ruleKey}`, r]));
  mutar(clone);
  clone.regraPorCtx = new Map(clone.regras.filter((r) => !r.twinOf).map((r) => [`${r.packId}/${r.ruleKey}`, r]));
  return clone;
}

const entradaDe = (m, chave) => m.entradas.find((e) => e.key === chave);
const regraDe = (m, chave) => m.regras.find((r) => r.ruleKey === chave);

const guarda = criarGuarda({
  nome: 'check-rules-manifest',
  coletar,
  verificar,
  piso: (m) => {
    if (!m.manifestoPresente) return `${MANIFESTO} ausente ou ilegível: sem ele a guarda não confere nada`;
    if (m.entradas.length < PISO_ENTRADAS) return `só ${m.entradas.length} entrada(s) no manifesto, piso ${PISO_ENTRADAS}: a leitura perdeu o corpus`;
    const comProveniencia = m.regras.filter((r) => r.catalog && typeof r.catalog === 'object').length;
    if (comProveniencia < PISO_REGRAS) return `só ${comProveniencia} regra(s) viva(s) com proveniência, piso ${PISO_REGRAS}: a leitura perdeu os packs`;
    if (!Object.keys(m.produtores).length) return 'nenhuma origem lida de srv/connectors/normalize.js: I5 não conferiria nada';
    return null;
  },
  sumario: (m) => {
    const n = (s) => m.entradas.filter((e) => e.status === s).length;
    const comProveniencia = m.regras.filter((r) => r.catalog && typeof r.catalog === 'object').length;
    return `${m.entradas.length} entradas · ${n('equivalent')} equivalent · ${n('adapted')} adapted · ${n('insufficient-data')} insufficient-data`
      + ` · ${n('out-of-scope')} out-of-scope · ${n('proposal')} proposal · ${n('unreviewed')} unreviewed`
      + ` · ${comProveniencia} regras vivas com proveniência`;
  },
  ok: 'todo conteúdo herdado tem proveniência, motivo, prova e paridade com o manifesto',
  casos: [
    {
      nome: 'entrada `unreviewed` é acusada',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').status = 'unreviewed'; }),
      espera: 'acusa', trecho: 'classifique a entrada',
    },
    {
      nome: '`ctx` num status que não vira regra é acusado',
      modelo: modeloCom((m) => {
        const e = entradaDe(m, 'USER_CREATED/AUDITLOG/base');
        e.status = 'proposal'; e.reason = 'proposta da referência';
      }),
      espera: 'acusa', trecho: 'com status `proposal`',
    },
    {
      nome: 'regra viva sem `catalog` é acusada',
      modelo: modeloCom((m) => { delete regraDe(m, 'user-created').catalog; }),
      espera: 'acusa', trecho: 'sem `catalog`',
    },
    {
      nome: '`catalog` apontando entrada inexistente é acusado',
      modelo: modeloCom((m) => { regraDe(m, 'user-created').catalog.id = 'NAO_EXISTE'; }),
      espera: 'acusa', trecho: 'não está no manifesto',
    },
    {
      nome: '`equivalent` com a condição da regra diferente é acusado',
      modelo: modeloCom((m) => { regraDe(m, 'user-created').definition.when.all[0].value = 'user.deleted'; }),
      espera: 'acusa', trecho: 'difere da definição que a referência publica',
    },
    {
      nome: 'requisito que a origem não produz é acusado',
      modelo: modeloCom((m) => { m.produtores.CF_EVENTS = ['cfEventType', 'category']; entradaDe(m, 'GRANT/CF_EVENTS/space-manager').requires = ['cfEventType', 'isSystemUser']; }),
      espera: 'acusa', trecho: 'não produz',
    },
    {
      nome: 'criticidade fora do mapa, sem override, é acusada',
      modelo: modeloCom((m) => { regraDe(m, 'user-created').criticality = 'CRITICAL'; }),
      espera: 'acusa', trecho: 'criticidade',
    },
    {
      nome: 'desdobramento com papel sem alvo é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'GRANT/CF_EVENTS/base').adaptation.roles = {}; }),
      espera: 'acusa', trecho: 'não tem alvo',
    },
    {
      nome: 'positiva de um alvo casando OUTRO alvo é acusada',
      modelo: modeloCom((m) => {
        m.disjuncao = [{ base: 'GRANT/CF_EVENTS/base', alvo: 'GRANT/CF_EVENTS/space-manager', outro: 'GRANT/CF_EVENTS/developer', origem: 'bloco real', casou: true }];
      }),
      espera: 'acusa', trecho: 'não separa',
    },
    {
      nome: 'regra sem a folha de categoria que a referência declara é acusada',
      modelo: modeloCom((m) => {
        entradaDe(m, 'USER_CREATED/AUDITLOG/base').metadata.appliesToCategory = 'audit.configuration';
      }),
      espera: 'acusa', trecho: 'não tem folha',
    },
    {
      nome: 'silêncio declarado herdado com 90 s é acusado',
      modelo: modeloCom((m) => {
        const e = entradaDe(m, 'USER_CREATED/AUDITLOG/base');
        e.metadata.dedupCooldownSec = 90; e.ctx.inherits = ['cooldownMinutes'];
      }),
      espera: 'acusa', trecho: 'não múltiplo de 60',
    },
    // ── Um caso por ponto de acusação ────────────────────────────────────────
    //
    // A varredura de neutralização da revisão adversarial trocou cada chamada
    // que ACUSA por um `void (…)`, uma de cada vez, e mediu o que caía. Vinte e
    // cinco pontos sobreviveram: contratos que a guarda promete e que nada
    // provava. Os casos abaixo fecham esse buraco — cada um desliga UMA
    // promessa e exige que ela seja cobrada.
    {
      nome: 'status fora do vocabulário é acusado',
      modelo: modeloCom((m) => { const e = entradaDe(m, 'USER_CREATED/AUDITLOG/base'); e.status = 'inventado'; e.reason = 'x'; }),
      espera: 'acusa', trecho: 'status fora do vocabulário',
    },
    {
      nome: 'classe de motivo fora do vocabulário é acusada',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').reasonClass = 'inventada'; }),
      espera: 'acusa', trecho: 'classe de motivo fora do vocabulário',
    },
    {
      nome: 'status que não é `equivalent` sem motivo escrito é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'GRANT/CF_EVENTS/base').reason = '   '; }),
      espera: 'acusa', trecho: 'sem motivo escrito',
    },
    {
      nome: '`equivalent` sem `ctx` e sem desdobramento é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').ctx = null; }),
      espera: 'acusa', trecho: 'sem `ctx`',
    },
    {
      nome: 'entrada que virou regra e não tem positivo é acusada',
      modelo: modeloCom((m) => { const e = entradaDe(m, 'USER_CREATED/AUDITLOG/base'); e.fixtures = e.fixtures.filter((f) => f.expect !== true); }),
      espera: 'acusa', trecho: 'não tem positivo',
    },
    {
      nome: 'entrada que virou regra e não tem negativo é acusada',
      modelo: modeloCom((m) => { const e = entradaDe(m, 'USER_CREATED/AUDITLOG/base'); e.fixtures = e.fixtures.filter((f) => f.expect !== false); }),
      espera: 'acusa', trecho: 'não tem negativo',
    },
    {
      nome: 'fixture sem veredito booleano é acusada',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').fixtures[0].expect = 'sim'; }),
      espera: 'acusa', trecho: 'sem veredito booleano',
    },
    {
      nome: 'fixture sem `origin` é acusada',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').fixtures[0].origin = '  '; }),
      espera: 'acusa', trecho: 'fixture sem `origin`',
    },
    {
      nome: '`ctx` apontando regra que não existe é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').ctx.ruleKey = 'nao-existe'; }),
      espera: 'acusa', trecho: 'que não existe',
    },
    {
      nome: '`catalog: null` sem `source` é acusado',
      modelo: modeloCom((m) => { regraDe(m, 'user-created').catalog = null; }),
      espera: 'acusa', trecho: 'sem `source`',
    },
    {
      nome: 'gêmea com proveniência diferente da casa é acusada',
      modelo: modeloCom((m) => {
        m.regras.push({
          ...regraDe(m, 'user-created'), packId: 'btp-auditlog-compliance', ruleKey: 'user-created',
          // A casa citada EXISTE e a entrada citada também — o defeito é a
          // gêmea apontar uma entrada DIFERENTE da que a casa aponta.
          twinOf: 'btp-auditlog-identity/user-created',
          catalog: { id: 'GRANT', connector: 'CF_EVENTS', variant: 'space-manager' },
        });
      }),
      espera: 'acusa', trecho: 'gêmea com `catalog` diferente',
    },
    {
      nome: 'duas regras dividindo a mesma entrada são acusadas',
      modelo: modeloCom((m) => { m.regras.push({ ...regraDe(m, 'user-created'), ruleKey: 'user-created-bis' }); }),
      espera: 'acusa', trecho: 'divide a entrada',
    },
    {
      nome: '`adapted` por diff com `what` vazio é acusado',
      modelo: modeloCom((m) => {
        const e = entradaDe(m, 'GRANT/CF_EVENTS/space-manager');
        e.adaptation = { kind: 'diff', what: [] };
      }),
      espera: 'acusa', trecho: '`what` vazio',
    },
    {
      nome: 'aviso divergente do herdado, sem override, é acusado',
      modelo: modeloCom((m) => { regraDe(m, 'user-created').notify = false; }),
      espera: 'acusa', trecho: 'aviso `false` na regra viva',
    },
    {
      nome: 'herdar silêncio que a referência não traz é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').ctx.inherits = ['cooldownMinutes']; }),
      espera: 'acusa', trecho: 'não traz `dedupCooldownSec`',
    },
    {
      nome: 'silêncio herdado divergente do da referência é acusado',
      modelo: modeloCom((m) => {
        const e = entradaDe(m, 'USER_CREATED/AUDITLOG/base');
        e.metadata.dedupCooldownSec = 1800; e.ctx.inherits = ['cooldownMinutes'];
        regraDe(m, 'user-created').cooldownMinutes = 10;
      }),
      espera: 'acusa', trecho: 'min na regra viva',
    },
    {
      nome: 'categoria divergente da referência, sem override, é acusada',
      modelo: modeloCom((m) => {
        entradaDe(m, 'GRANT/CF_EVENTS/space-manager').metadata.appliesToCategory = 'audit.configuration';
        regraDe(m, 'grant-cf-space-manager').definition.when.all.push({ field: 'category', op: 'eq', value: 'cf.audit' });
      }),
      espera: 'acusa', trecho: 'na regra viva, `audit.configuration` na referência',
    },
    {
      nome: 'regra numa área que a classe da referência não lista é acusada',
      modelo: modeloCom((m) => {
        entradaDe(m, 'USER_CREATED/AUDITLOG/base').metadata.classId = 'IDENTITY_ACCESS';
        m.areaByClass = { IDENTITY_ACCESS: ['COMPLIANCE'] };
      }),
      espera: 'acusa', trecho: 'declara COMPLIANCE',
    },
    {
      nome: 'papel apontando alvo inexistente é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'GRANT/CF_EVENTS/base').adaptation.roles.space_manager = 'NAO/EXISTE/aqui'; }),
      espera: 'acusa', trecho: 'não existe no manifesto',
    },
    {
      nome: 'alvo de desdobramento sem `ctx` é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'GRANT/CF_EVENTS/space-manager').ctx = null; }),
      espera: 'acusa', trecho: 'é alvo do desdobramento',
    },
    {
      nome: 'alvo que não declara o vínculo com a base é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'GRANT/CF_EVENTS/space-manager').adaptation = null; }),
      espera: 'acusa', trecho: 'não declara `adaptation.kind = "split-target"`',
    },
    {
      nome: 'alvo com severidade diferente da do papel é acusado',
      modelo: modeloCom((m) => { entradaDe(m, 'GRANT/CF_EVENTS/space-manager').metadata.critLevelId = 'P3'; }),
      espera: 'acusa', trecho: 'para o papel `space_manager`',
    },
    {
      nome: 'disjunção quebrada num alvo que o manifesto não tem é acusada',
      modelo: modeloCom((m) => {
        m.disjuncao = [{ base: 'GRANT/CF_EVENTS/base', alvo: 'FANTASMA/CF_EVENTS/x', outro: 'GRANT/CF_EVENTS/space-manager', origem: 'bloco', casou: true }];
      }),
      espera: 'acusa', trecho: 'FANTASMA/CF_EVENTS/x',
    },
    {
      nome: '`reference.docs` vazio é acusado',
      modelo: modeloCom((m) => { m.reference = { docs: {} }; }),
      espera: 'acusa', trecho: '`reference.docs` vazio',
    },
    {
      nome: 'entrada vinda de documento que o manifesto não registra é acusada',
      modelo: modeloCom((m) => { entradaDe(m, 'USER_CREATED/AUDITLOG/base').origin.doc = 'F/OUTRO/AUDITLOG.md'; }),
      espera: 'acusa', trecho: 'que não está em `reference.docs`',
    },

    {
      nome: '`source` citando documento da referência fora do hash é acusado',
      modelo: modeloCom((m) => {
        const r = regraDe(m, 'user-created');
        r.catalog = null;
        r.source = 'srv/packs/btp-audit-baseline.v1.json ruleKey=user-created; sentinel rules-catalog/IDENTITY/USER_CREATED/README.md:53';
      }),
      espera: 'acusa', trecho: 'cita `IDENTITY/USER_CREATED/README.md`',
    },
    { nome: 'controle: modelo íntegro passa limpo', modelo: modeloBase(), espera: 'limpo' },
    {
      nome: 'controle: `source` citando documento sob hash, com linha, passa',
      modelo: modeloCom((m) => {
        const r = regraDe(m, 'user-created');
        r.catalog = null;
        r.source = 'sentinel rules-catalog/IDENTITY/USER_CREATED/AUDITLOG.md:5-10 (prosa, sem bloco)';
      }),
      espera: 'limpo',
    },
    {
      nome: 'controle: criticidade diferente COM override e motivo passa',
      modelo: modeloCom((m) => {
        regraDe(m, 'user-created').criticality = 'CRITICAL';
        entradaDe(m, 'USER_CREATED/AUDITLOG/base').ctx.overrides = { criticality: { reason: 'o produto trata criação de usuário como crítica desde a F7' } };
      }),
      espera: 'limpo',
    },
    {
      nome: 'controle: silêncio diferente do da referência, sem declarar herança, é editorial',
      modelo: modeloCom((m) => {
        entradaDe(m, 'USER_CREATED/AUDITLOG/base').metadata.dedupCooldownSec = 0;
        regraDe(m, 'user-created').cooldownMinutes = 60;
      }),
      espera: 'limpo',
    },
    {
      // Na variante do CF, que é `adapted`: a paridade literal de I4 só vale
      // para `equivalent`, então o caso mede a categoria e nada mais.
      nome: 'controle: categoria diferente COM override e motivo passa',
      modelo: modeloCom((m) => {
        const e = entradaDe(m, 'GRANT/CF_EVENTS/space-manager');
        e.metadata.appliesToCategory = 'audit.configuration';
        e.ctx.overrides = { category: { reason: 'o seed da referência traz a categoria do Audit Log para uma regra do Cloud Foundry' } };
        regraDe(m, 'grant-cf-space-manager').definition.when.all.push({ field: 'category', op: 'eq', value: 'cf.audit' });
      }),
      espera: 'limpo',
    },
  ],
});

// A guarda roda pela linha de comando; a superfície declarada é a que a suíte
// `test/lib/test-rules-manifest.js` exercita — `coletar` contra a árvore real
// (TC-CAT-2) e `verificar` contra modelos montados à mão, um defeito por vez.
module.exports = { coletar, verificar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
