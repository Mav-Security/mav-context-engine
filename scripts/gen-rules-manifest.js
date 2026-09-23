#!/usr/bin/env node
'use strict';

/**
 * gen-rules-manifest.js — o conteúdo herdado do produto de referência tem UMA
 * sede legível por máquina, e os derivados dela são gerados, nunca editados.
 *
 * ── O QUE ESTE SCRIPT EXISTE PARA IMPEDIR ───────────────────────────────────
 * O catálogo do produto de referência é markdown e só: variantes são títulos,
 * maturidade é prosa, e não há versão abaixo da matriz. As regras que o produto
 * portou de lá carregavam a proveniência em texto livre — nove formatos
 * distintos —, o que torna impossível responder por máquina três perguntas que
 * um catálogo compartilhado precisa responder:
 *
 *   1. esta regra ainda é o que a referência diz?
 *   2. o que mudou lá desde que portamos?
 *   3. por que as outras variantes não estão aqui?
 *
 * O manifesto responde as três. Este script o IMPORTA da referência (lida como
 * DADO, nunca como código: nenhum `require` atravessa a fronteira), preserva a
 * curadoria humana por identidade de CONTEÚDO, e gera os derivados.
 *
 * ── AS DUAS METADES, E POR QUE SÃO DIFERENTES ───────────────────────────────
 * `--importar` toca a referência e é ato de desenvolvimento: roda quando o
 * catálogo de lá muda, e o relatório diz o que entrou, o que saiu e o que
 * voltou a precisar de classificação. O modo PADRÃO não toca a referência:
 * regrava os derivados a partir do manifesto que já está no repositório, e é
 * ele que o `--check` da cadeia de lint confere. É o que mantém `npm test` e
 * `npm run lint` independentes do outro checkout.
 *
 * Determinismo: chaves em ordem fixa, entradas ordenadas por
 * `(family, id, connector, variant)`, sem timestamp. Duas execuções seguidas
 * produzem bytes iguais — é o que permite ao `--check` comparar texto.
 *
 * Uso:
 *   node scripts/gen-rules-manifest.js [raiz]                                  # regrava os derivados
 *   node scripts/gen-rules-manifest.js [raiz] --check                          # derivados ≡ manifesto
 *   node scripts/gen-rules-manifest.js [raiz] --importar <raiz-da-referência> [--anexo <dir>]
 *   node scripts/gen-rules-manifest.js [raiz] --semear-fixtures <arquivo>      # os casos do arquivo entram nas entradas
 *   node scripts/gen-rules-manifest.js [raiz] --curar                          # aplica as regras de classificação
 *   node scripts/gen-rules-manifest.js [raiz] --relatorio <arquivo.md>         # a tabela de variantes
 *   node scripts/gen-rules-manifest.js --self-test
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { raizPadrao } = require('./lib/guarda');

// ── Constantes do contrato ──────────────────────────────────────────────────

const MANIFESTO = path.join('content', 'rules-manifest.v1.json');
const REFERENCIA_DE_FIXTURES = path.join('test', 'fixtures', 'auditlog-payloads-referencia.json');
const RAIZ_DO_CATALOGO = path.join('docs', 'rule-classifier', 'rules-catalog');
const CAMINHO_DO_SEED = path.join('scripts', 'seed', 'rules-baseline.jsonl');

/** Os arquivos de conector do catálogo de referência, pelo nome-base. */
const CONECTORES_DA_REFERENCIA = Object.freeze(['AUDITLOG', 'CF_EVENTS', 'IAS_CHANGELOG', 'CPI', 'S4_PRIVATE']);
/** O documento de candidatos entra no escopo: proposta declarada é conteúdo. */
const ARQUIVO_DE_CANDIDATOS = 'Candidatos_Regras.md';
/** As origens que este produto tem adaptador para normalizar. */
const ORIGENS_DO_PRODUTO = Object.freeze(['AUDITLOG', 'CF_EVENTS', 'S4_EVENTS']);
/** Sufixo do `ruleId` do seed, por conector. */
const SUFIXO_DO_SEED = Object.freeze({ AUDITLOG: '_AUDITLOG', CF_EVENTS: '_CF_EVENTS', IAS_CHANGELOG: '_IAS_CHANGELOG', CPI: '_CPI' });

/**
 * A tabela de tradução de chaves (ADR-0034 r.5) — dado do conteúdo, não do
 * motor. Copiada do levantamento que a mediu; toda regra importada passa por
 * aqui antes de virar `requires` ou de ser comparada com uma regra do produto.
 */
const MAPPING_KEYS = Object.freeze({
  user: 'actorId',
  crudTypeResolved: 'crudType',
  successResolved: 'success',
  'message.object.type': 'objectType',
  'message.object.id.loggedBy': 'loggedBy',
  'message.object.id.operationType': 'operationType',
  'message.object.id.entity': 'objectEntity',
  'message.object.id.onBehalfOf': 'onBehalfOf',
  'message.object.id.user_id': 'targetUserId',
  'message.object.id.type': 'objectIdType',
  'message.status': 'objectStatus',
  'message.attributes': 'attributes',
  'message.data': 'secData',
  'secEvent.eventType': 'eventName',
  'secEvent.principalRef': 'principalRef',
  'data.level': 'secLevel',
  'data.origin': 'secOrigin',
  'actor.guid': 'actorGuid',
  'actor.type': 'actorType',
  'actor.name': 'actorName',
  'target.guid': 'targetGuid',
  'target.type': 'targetType',
  'target.name': 'targetName',
  'space.guid': 'spaceGuid',
  'organization.guid': 'orgGuid',
});

/** A escala de severidade da referência × a criticidade do produto (decidida na E2). */
const CRITICIDADE = Object.freeze({ P0: 'CRITICAL', P1: 'HIGH', P2: 'MEDIUM', P3: 'LOW' });

/** Vocabulário fechado da classificação. `unreviewed` é transitório: o lint o recusa. */
const STATUS = Object.freeze(['equivalent', 'adapted', 'insufficient-data', 'out-of-scope', 'proposal', 'unreviewed']);
/** Por que a entrada não é equivalente — a classe do motivo, não o motivo. */
const CLASSES_DE_MOTIVO = Object.freeze(['language', 'metadata', 'policy', 'data', 'scope']);

/**
 * O que o pack HERDA da referência e o que ele decide.
 *
 * Medido nas 49 regras vivas com origem no seed: o aviso bate em 49 de 49 e a
 * criticidade em 47 de 49 — as duas que divergem declaram o motivo em
 * `ctx.overrides.criticality.reason`, e é assim que uma divergência entra. O
 * tempo de silêncio bate em ZERO: a referência traz 0 s em 55 dos 56 registros
 * e o produto escolhe o seu — a calibração por criticidade é o padrão, e todo
 * desvio é declarado por chave em `test/lib/test-pack-areas.js` (TC-AREA-20).
 * Essa escolha é editorial, e é a primeira vez que ela fica escrita.
 */
const POLICY = Object.freeze({
  criticality: 'inherited',
  notify: 'inherited',
  suppressionKeyFields: 'inherited-translated',
  cooldownMinutes: 'editorial',
});

/**
 * Classe taxonômica da referência → área do pack no produto.
 *
 * Cada classe foi medida nas entradas que a citam. Cinco só aparecem em
 * entradas do Cloud Foundry — `CRED_SVCKEY`, `CONN_CLOUDCONN`, `DEV_BAS`,
 * `PLAT_LIFECYCLE` e `AUDIT_INTEGRITY` —, e são as que o recorte trouxe; as
 * demais já vinham das regras vivas do Audit Log. A ordem da lista é editorial
 * e não separa as duas origens: quem quiser a separação mede pelas entradas.
 * Lista por classe, e não valor único, porque uma classe pode legitimamente
 * morar em duas áreas.
 */
const AREA_BY_CLASS = Object.freeze({
  ACCESS_GROUP: ['IDENTITY'],
  ACCESS_PRINCIPAL: ['IDENTITY'],
  BEHAVIOR_MASS: ['IDENTITY', 'BASIS'],
  AUTH_LOGIN: ['SECURITY'],
  AUTH_IDP: ['SECURITY'],
  CRED_OAUTH_CLIENT: ['SECURITY'],
  CRED_DEST_SECRET: ['SECURITY'],
  CRED_CERT: ['SECURITY'],
  CRED_SVCKEY: ['SECURITY'],
  INT_DATA: ['SECURITY'],
  CONN_DEST: ['SECURITY'],
  CONN_CLOUDCONN: ['SECURITY'],
  DEV_BAS: ['SECURITY'],
  PLAT_LIFECYCLE: ['BASIS'],
  PLAT_ENTITLEMENT: ['BASIS'],
  INT_IFLOW: ['BASIS'],
  AUDIT_INTEGRITY: ['COMPLIANCE'],
});

/** Piso anti-vacuidade do self-test: menos que isto é varredura quebrada. */
const PISO_ENTRADAS = 4;

// ── Helpers puros ───────────────────────────────────────────────────────────

/**
 * Hash do CONTEÚDO do documento, indiferente ao fim de linha — o repositório
 * converte terminadores no checkout, e um hash sobre os bytes acusaria mudança
 * na referência onde ninguém tocou.
 */
const shaConteudo = (abs) => crypto.createHash('sha256').update(fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n')).digest('hex');

/** JSON canônico: chaves ordenadas em profundidade. É a identidade de uma definição. */
function canon(valor) {
  if (Array.isArray(valor)) return `[${valor.map(canon).join(',')}]`;
  if (valor && typeof valor === 'object') {
    return `{${Object.keys(valor).sort().map((k) => `${JSON.stringify(k)}:${canon(valor[k])}`).join(',')}}`;
  }
  return JSON.stringify(valor);
}

const sha = (valor) => crypto.createHash('sha256').update(typeof valor === 'string' ? valor : canon(valor)).digest('hex');

/** Todo arquivo sob o diretório, recursivo. */
function varrer(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const filho = path.join(dir, e.name);
    return e.isDirectory() ? varrer(filho) : [filho];
  });
}

/** Visita todo nó de objeto de uma árvore, em profundidade. */
function visitar(no, fn) {
  if (!no || typeof no !== 'object') return;
  fn(no);
  for (const v of Object.values(no)) {
    if (Array.isArray(v)) v.forEach((x) => visitar(x, fn));
    else if (v && typeof v === 'object') visitar(v, fn);
  }
}

/** Uma chave da referência na chave equivalente do produto (ou ela mesma). */
const traduzirChave = (f) => MAPPING_KEYS[f] || f;

/**
 * A definição com as chaves traduzidas para o vocabulário do produto — é a
 * forma em que ela pode ser comparada com uma regra de pack.
 */
function translate(def) {
  const out = JSON.parse(JSON.stringify(def));
  visitar(out.when, (no) => {
    if (typeof no.field === 'string') no.field = traduzirChave(no.field);
    if (typeof no.valueField === 'string') no.valueField = traduzirChave(no.valueField);
  });
  if (out.aggregate) {
    if (Array.isArray(out.aggregate.groupBy)) out.aggregate.groupBy = out.aggregate.groupBy.map(traduzirChave);
    if (out.aggregate.distinctField) out.aggregate.distinctField = traduzirChave(out.aggregate.distinctField);
  }
  return out;
}

/** As chaves do produto que a definição endereça, ordenadas e sem repetição. */
function chavesExigidas(def) {
  const t = translate(def);
  const chaves = new Set();
  visitar(t.when, (no) => {
    if (typeof no.field === 'string') chaves.add(no.field);
    if (typeof no.valueField === 'string') chaves.add(no.valueField);
  });
  if (t.aggregate) {
    for (const g of t.aggregate.groupBy || []) chaves.add(g);
    if (t.aggregate.distinctField) chaves.add(t.aggregate.distinctField);
  }
  return [...chaves].sort();
}

/** Sem acento, minúsculo, hifenizado. */
function kebab(texto) {
  return String(texto)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * O nome da variante, tirado do título mais próximo acima do bloco.
 *
 * O prefixo editorial do catálogo de referência (`Definicao da regra`,
 * `Variante oficial`, `Sugestao`) descreve o PAPEL do bloco, não a variante —
 * removê-lo é o que faz a definição oficial virar `base` e a variante por papel
 * virar o nome do papel. Removido só quando ABRE o título: `Correlacao com
 * variantes de outros conectores` fala de variantes e não é uma.
 */
function nomeDaVariante(titulo) {
  const semParenteses = String(titulo || '').replace(/\([^)]*\)/g, ' ').replace(/`/g, '');
  const semAcento = semParenteses.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const semPrefixo = semAcento.replace(/^\s*(definicao da regra|variantes?\s+oficia(?:l|is)|variantes?\s+opcionais|variantes?|sugestao|proposta)\b[\s:—–-]*/i, '');
  const slug = kebab(semPrefixo);
  return slug || 'base';
}

/**
 * A amostra achatada do documento no registro CRU que o adaptador recebe.
 *
 * Determinístico e sem invenção: chave com ponto vira objeto aninhado, os dois
 * nomes que a referência troca voltam ao nome da origem, e o identificador que
 * falta é derivado do próprio bloco — declarado na origem da fixture. O que não
 * existe no bloco não aparece no registro.
 */
function desachatar(plano, connector, semente) {
  const out = {};
  for (const [k, v] of Object.entries(plano)) {
    if (!k.includes('.')) { out[k] = v; continue; }
    const partes = k.split('.');
    let no = out;
    for (let i = 0; i < partes.length - 1; i += 1) {
      if (!no[partes[i]] || typeof no[partes[i]] !== 'object') no[partes[i]] = {};
      no = no[partes[i]];
    }
    no[partes[partes.length - 1]] = v;
  }
  if (connector === 'CF_EVENTS') {
    if (out.time && !out.created_at) { out.created_at = out.time; delete out.time; }
    if (out.cfEventType && !out.type) { out.type = out.cfEventType; delete out.cfEventType; }
    // A categoria é derivada pelo mapper, não vem do registro da origem.
    delete out.category;
    if (!out.guid) out.guid = semente.slice(0, 32);
  }
  return out;
}

/** Os blocos ```json de um texto, com a linha inicial e final de cada um. */
function blocosJson(texto) {
  const out = [];
  for (const m of texto.matchAll(/```json\s*\r?\n([\s\S]*?)```/g)) {
    const antes = texto.slice(0, m.index).split('\n').length;
    const corpo = m[1];
    out.push({ corpo, indice: m.index, linhaIni: antes + 1, linhaFim: antes + corpo.split('\n').length });
  }
  return out;
}

/** O título (`##`/`###`) mais próximo acima de um índice de caractere. */
function tituloAcima(texto, indice) {
  const trecho = texto.slice(0, indice);
  const achados = [...trecho.matchAll(/^#{1,4}\s+(.+)$/gm)];
  return achados.length ? achados[achados.length - 1][1].trim() : '';
}

/** A ordem de leitura de uma entrada — o que o arquivo grava, sempre igual. */
const CHAVES_DA_ENTRADA = Object.freeze(['key', 'hash', 'id', 'family', 'connector', 'variant', 'origin', 'definition', 'metadata', 'requires', 'status', 'reasonClass', 'reason', 'adaptation', 'ctx', 'fixtures']);

const ordenarEntrada = (e) => Object.fromEntries(CHAVES_DA_ENTRADA.map((k) => [k, e[k]]));

function ordenarEntradas(entradas) {
  return [...entradas].sort((a, b) => (
    a.family.localeCompare(b.family) || a.id.localeCompare(b.id)
    || a.connector.localeCompare(b.connector) || a.variant.localeCompare(b.variant)
  )).map(ordenarEntrada);
}

const serializar = (obj) => `${JSON.stringify(obj, null, 2)}\n`;

const manifestoVazio = () => ({
  manifestVersion: '1.0.0',
  reference: { product: 'SENTINEL', root: RAIZ_DO_CATALOGO.replace(/\\/g, '/'), seed: CAMINHO_DO_SEED.replace(/\\/g, '/'), revision: null, docs: {} },
  mapping: { keys: { ...MAPPING_KEYS } },
  policy: { ...POLICY },
  areaByClass: JSON.parse(JSON.stringify(AREA_BY_CLASS)),
  nativeFixtures: [],
  entries: [],
});

function lerManifesto(raiz) {
  const abs = path.join(raiz, MANIFESTO);
  if (!fs.existsSync(abs)) return manifestoVazio();
  return JSON.parse(fs.readFileSync(abs, 'utf8'));
}

/**
 * A chave da entrada cuja amostra satisfaz a definição desta, ou `null`.
 *
 * Procura só entre as entradas do MESMO id e da MESMA origem: é onde uma
 * variante teria a amostra que a prova, e comparar com o manifesto inteiro
 * acharia coincidência em vez de parentesco. Definição que não compila devolve
 * `null` sem ruído — quem acusa a linguagem é a regra R-C, antes desta.
 *
 * @param {object} e          a entrada sem positivo próprio
 * @param {object} manifesto  o manifesto inteiro
 * @param {function} compile  o compilador do motor do produto
 * @param {function} normalize  o normalizador do produto, pela fachada
 * @param {string[]} knownKeys  o vocabulário avaliável
 * @returns {string|null} a `key` da entrada dona da amostra
 */
function amostraQueSatisfaz(e, manifesto, compile, normalize, knownKeys) {
  let pred;
  try { pred = compile(translate(e.definition), { knownKeys }); } catch (_erro) { return null; }
  for (const outra of manifesto.entries) {
    if (outra === e || outra.id !== e.id || outra.connector !== e.connector) continue;
    for (const f of outra.fixtures || []) {
      if (f.expect !== true || !f.raw) continue;
      try {
        if (pred.test(JSON.parse(normalize(e.connector, f.raw).normalized))) return outra.key;
      } catch (_erro) { /* registro que a origem recusa não prova nada */ }
    }
  }
  return null;
}

/**
 * A severidade que a referência declara para o papel de um ALVO de desdobramento.
 *
 * Devolve `null` para qualquer entrada que não seja alvo, e também quando os
 * papéis do alvo discordam entre si — discordância é corte errado do
 * desdobramento, e isso não se resolve escrevendo um valor: quem acusa é a
 * invariante I7 de `check-rules-manifest.js`.
 *
 * @param {object} entrada  a entrada candidata
 * @param {object[]} todas  as entradas já lidas nesta importação
 * @returns {string|null} o `critLevelId` do papel, ou null
 */
function severidadeDoPapel(entrada, todas) {
  const a = entrada.adaptation;
  if (!a || a.kind !== 'split-target') return null;
  const base = todas.find((x) => x.key === a.of);
  const byRole = (((base && base.metadata) || {}).doc || {}).severity || {};
  const papeis = Array.isArray(a.roles) && a.roles.length ? a.roles : [a.role];
  const niveis = [...new Set(papeis.map((p) => ((byRole.byRole || {})[p] || {}).critLevelId).filter(Boolean))];
  return niveis.length === 1 ? niveis[0] : null;
}

function gravarManifesto(raiz, m) {
  const abs = path.join(raiz, MANIFESTO);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, serializar({
    manifestVersion: m.manifestVersion,
    reference: m.reference,
    mapping: m.mapping,
    policy: m.policy,
    areaByClass: m.areaByClass,
    nativeFixtures: m.nativeFixtures,
    entries: ordenarEntradas(m.entries),
  }), 'utf8');
}

// ── Importação ──────────────────────────────────────────────────────────────

/**
 * (Re)importa a referência. Preserva a curadoria de toda entrada cujo bloco não
 * mudou — a identidade é o hash do CONTEÚDO da definição, não a posição no
 * arquivo, então mover um bloco de lugar não perde a classificação.
 *
 * @param {string} raiz            a raiz deste repositório
 * @param {string} raizReferencia  a raiz do checkout da referência (lida como dado)
 * @returns {{manifesto: object, relatorio: object}}
 */
function importar(raiz, raizReferencia) {
  const catalogo = path.join(raizReferencia, RAIZ_DO_CATALOGO);
  const seedAbs = path.join(raizReferencia, CAMINHO_DO_SEED);
  if (!fs.existsSync(catalogo)) throw new Error(`referência sem catálogo: ${catalogo}`);
  if (!fs.existsSync(seedAbs)) throw new Error(`referência sem seed: ${seedAbs}`);

  const atual = lerManifesto(raiz);
  // Uma FILA por identidade de conteúdo, não um valor: o catálogo de referência
  // repete a mesma definição em documentos diferentes (a variante de um
  // conector reaproveitada noutro), e um mapa de valor único colapsaria as
  // repetidas — a segunda nasceria "nova" a cada importação, apagando a
  // curadoria dela e destruindo a idempotência. Medido: 3 pares assim.
  const preservaveis = new Map();
  for (const e of atual.entries || []) {
    const chave = `${e.connector}|${e.hash}`;
    if (!preservaveis.has(chave)) preservaveis.set(chave, []);
    preservaveis.get(chave).push(e);
  }
  /** Consome a próxima entrada preservável daquela identidade, na ordem de leitura. */
  const pegarPreservada = (chave) => {
    const fila = preservaveis.get(chave);
    if (!fila || !fila.length) return null;
    const e = fila.shift();
    if (!fila.length) preservaveis.delete(chave);
    return e;
  };

  const rel = { novas: [], preservadas: 0, removidas: [], invalidos: [], amostras: 0, amostrasSemInstante: [], docsMudados: [], seedSemDocumento: [] };
  const docs = {};
  const entradas = [];
  const amostrasPorArquivo = new Map();

  const arquivos = varrer(catalogo).filter((f) => {
    const base = path.basename(f, '.md');
    return f.endsWith('.md') && (CONECTORES_DA_REFERENCIA.includes(base) || path.basename(f) === ARQUIVO_DE_CANDIDATOS);
  }).sort();

  for (const abs of arquivos) {
    const rel2 = path.relative(catalogo, abs).replace(/\\/g, '/');
    const texto = fs.readFileSync(abs, 'utf8');
    docs[rel2] = shaConteudo(abs);
    if (atual.reference && atual.reference.docs && atual.reference.docs[rel2] && atual.reference.docs[rel2] !== docs[rel2]) rel.docsMudados.push(rel2);

    const ehCandidato = path.basename(abs) === ARQUIVO_DE_CANDIDATOS;
    const partes = rel2.split('/');
    const connectorDoArquivo = ehCandidato ? null : path.basename(abs, '.md');
    const familiaDoArquivo = ehCandidato ? 'CANDIDATOS' : partes[0];
    const idDoArquivo = ehCandidato ? null : partes[1];
    const usados = new Set();

    for (const bloco of blocosJson(texto)) {
      let obj;
      try { obj = JSON.parse(bloco.corpo); } catch (e) {
        rel.invalidos.push(`${rel2}:${bloco.linhaIni} (${e.message.split('\n')[0]})`);
        continue;
      }
      const def = obj.when ? obj : (obj.ruleDefinition && obj.ruleDefinition.when ? obj.ruleDefinition : null);
      const titulo = tituloAcima(texto, bloco.indice);

      if (!def) {
        if (!ehCandidato && (obj.time || obj.created_at || obj.category)) {
          if (!obj.time && !obj.created_at) { rel.amostrasSemInstante.push(`${rel2}:${bloco.linhaIni}`); continue; }
          const semente = sha(bloco.corpo);
          const lista = amostrasPorArquivo.get(rel2) || [];
          lista.push({
            kind: 'sample',
            origin: `${rel2}:${bloco.linhaIni}-${bloco.linhaFim} (desachatado: chaves com ponto viram objeto; time → created_at; cfEventType → type; guid = sha256 do bloco)`,
            raw: desachatar(obj, connectorDoArquivo, semente),
            expect: null,
          });
          amostrasPorArquivo.set(rel2, lista);
          rel.amostras += 1;
        }
        continue;
      }

      // Identidade do bloco e da entrada.
      const corpoDaDefinicao = { ...def };
      const doc = {};
      for (const k of ['severity', 'dedupKeyFields', 'dedupCooldownSec', 'type', 'ruleId']) {
        if (corpoDaDefinicao[k] !== undefined) { doc[k] = corpoDaDefinicao[k]; delete corpoDaDefinicao[k]; }
      }
      let id = idDoArquivo;
      let connector = connectorDoArquivo;
      if (ehCandidato) {
        const tok = /\b([A-Z][A-Z0-9_]{3,})\b/.exec(titulo);
        id = tok ? tok[1] : `CANDIDATO-${entradas.length + 1}`;
        const cat = [];
        visitar(corpoDaDefinicao.when, (no) => { if (no.field === 'category' && typeof no.value === 'string') cat.push(no.value); });
        const c = cat[0] || '';
        connector = c.startsWith('cf.') ? 'CF_EVENTS'
          : c.startsWith('ias.') ? 'IAS_CHANGELOG'
            : c.startsWith('integration.') ? 'CPI'
              : c.startsWith('s4.') ? 'S4_PRIVATE'
                : c.startsWith('audit.') ? 'AUDITLOG' : 'DESCONHECIDO';
      }
      let variant = nomeDaVariante(titulo);
      while (usados.has(`${id}|${connector}|${variant}`)) {
        const m = /-(\d+)$/.exec(variant);
        variant = m ? variant.replace(/-(\d+)$/, `-${Number(m[1]) + 1}`) : `${variant}-2`;
      }
      usados.add(`${id}|${connector}|${variant}`);

      const hash = sha(corpoDaDefinicao);
      const preservada = pegarPreservada(`${connector}|${hash}`);
      const base = {
        key: `${id}/${connector}/${variant}`,
        hash,
        id,
        family: familiaDoArquivo,
        connector,
        variant,
        origin: { doc: rel2, heading: titulo, lines: `${bloco.linhaIni}-${bloco.linhaFim}` },
        definition: corpoDaDefinicao,
        metadata: Object.keys(doc).length ? { doc } : null,
        requires: chavesExigidas(corpoDaDefinicao),
        status: 'unreviewed',
        reasonClass: null,
        reason: null,
        adaptation: null,
        ctx: null,
        fixtures: [],
      };
      if (preservada) {
        rel.preservadas += 1;
        entradas.push({
          ...base,
          variant: preservada.variant,
          key: `${id}/${connector}/${preservada.variant}`,
          metadata: preservada.metadata && preservada.metadata.doc && !Object.keys(doc).length ? preservada.metadata : base.metadata,
          status: preservada.status,
          reasonClass: preservada.reasonClass,
          reason: preservada.reason,
          adaptation: preservada.adaptation,
          ctx: preservada.ctx,
          fixtures: preservada.fixtures || [],
        });
      } else {
        // Proposta declarada no título, ou origem sem adaptador: classificação
        // mecânica, decidida aqui porque não depende de nada do produto.
        if (!ORIGENS_DO_PRODUTO.includes(connector)) {
          base.status = 'out-of-scope';
          base.reasonClass = 'scope';
          base.reason = 'origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029';
        } else if (ehCandidato || /sugest|candidat|propost|futur|on-demand/i.test(titulo)) {
          base.status = 'proposal';
          base.reasonClass = 'data';
          base.reason = 'sem sinal comprovado na referência';
        }
        rel.novas.push(base.key);
        entradas.push(base);
      }
    }
  }

  // O seed é o "implementado" da referência: registro sem bloco igual em
  // documento nenhum ganha entrada própria, senão a regra que o produto portou
  // ficaria sem origem no manifesto.
  const seed = fs.readFileSync(seedAbs, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  const porChaveDeConteudo = new Map();
  for (const e of entradas) porChaveDeConteudo.set(`${e.connector}|${e.hash}`, e);

  for (const registro of seed) {
    const connector = Object.keys(SUFIXO_DO_SEED).find((c) => registro.ruleId.endsWith(SUFIXO_DO_SEED[c]));
    if (!connector) continue;
    const id = registro.ruleId.slice(0, -SUFIXO_DO_SEED[connector].length);
    const meta = {
      seedRuleId: registro.ruleId,
      classId: registro.classId ?? null,
      critLevelId: registro.critLevelId ?? null,
      bucket: registro.bucket ?? null,
      notify: registro.notify ?? null,
      notifyChannel: registro.notifyChannel ?? null,
      dedupCooldownSec: registro.dedupCooldownSec ?? null,
      dedupKeyFields: registro.dedupKeyFields ?? null,
      appliesToCategory: registro.appliesToCategory ?? null,
      ruleType: registro.ruleType ?? null,
      name: registro.name ?? null,
      seedMatch: false,
    };
    const hashDoSeed = sha(registro.ruleDefinition);
    let casou = false;
    for (const e of entradas) {
      if (e.id !== id || e.connector !== connector) continue;
      e.metadata = { ...meta, ...(e.metadata && e.metadata.doc ? { doc: e.metadata.doc } : {}), seedMatch: e.hash === hashDoSeed };
      // O seed tem um registro por REGRA, não por variante: aplicá-lo a todas
      // devolve ao ALVO de um desdobramento a severidade da regra base e
      // reverte o desdobramento em silêncio — a regra viva continua certa e o
      // manifesto passa a dizer outra coisa. A severidade do alvo é a que a
      // referência declara para o PAPEL dele, em `severity.byRole` do
      // documento da base; ela é relida aqui, e não congelada, para que mudar
      // o `byRole` na referência chegue ao manifesto na próxima importação.
      const nivel = severidadeDoPapel(e, entradas);
      if (nivel) e.metadata.critLevelId = nivel;
      if (e.hash === hashDoSeed) casou = true;
    }
    if (!casou) {
      const chave = `${connector}|${hashDoSeed}`;
      const preservada = pegarPreservada(chave);
      const family = entradas.find((e) => e.id === id)?.family
        || (fs.existsSync(catalogo) ? (varrer(catalogo).map((f) => path.relative(catalogo, f).replace(/\\/g, '/')).find((r) => r.includes(`/${id}/`)) || '').split('/')[0] : '') || 'SEED';
      const nova = {
        key: `${id}/${connector}/${preservada ? preservada.variant : 'seed'}`,
        hash: hashDoSeed,
        id,
        family: family || 'SEED',
        connector,
        variant: preservada ? preservada.variant : 'seed',
        origin: { seed: CAMINHO_DO_SEED.replace(/\\/g, '/'), ruleId: registro.ruleId },
        definition: registro.ruleDefinition,
        metadata: { ...meta, seedMatch: true },
        requires: chavesExigidas(registro.ruleDefinition),
        status: preservada ? preservada.status : 'unreviewed',
        reasonClass: preservada ? preservada.reasonClass : null,
        reason: preservada ? preservada.reason : null,
        adaptation: preservada ? preservada.adaptation : null,
        ctx: preservada ? preservada.ctx : null,
        fixtures: preservada ? (preservada.fixtures || []) : [],
      };
      if (!ORIGENS_DO_PRODUTO.includes(connector) && !preservada) {
        nova.status = 'out-of-scope';
        nova.reasonClass = 'scope';
        nova.reason = 'origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029';
      }
      if (preservada) { rel.preservadas += 1; } else { rel.novas.push(nova.key); }
      rel.seedSemDocumento.push(registro.ruleId);
      entradas.push(nova);
    }
  }

  // As amostras de cada arquivo vão para a entrada que o seed casou; sem seed,
  // para a primeira entrada do arquivo.
  for (const [rel2, amostras] of amostrasPorArquivo) {
    const doArquivo = entradas.filter((e) => e.origin.doc === rel2);
    if (!doArquivo.length) continue;
    const alvo = doArquivo.find((e) => e.metadata && e.metadata.seedMatch) || doArquivo[0];
    for (const a of amostras) {
      if (alvo.fixtures.some((f) => canon(f.raw) === canon(a.raw))) continue;
      alvo.fixtures.push(a);
    }
  }

  for (const [, fila] of preservaveis) {
    for (const e of fila) rel.removidas.push(`${e.key} (${e.status}${e.ctx ? `, ctx ${e.ctx.pack}/${e.ctx.ruleKey}` : ''})`);
  }

  // A revisão é diagnóstico: um diretório que não é repositório (a bancada do
  // self-test, um tarball) devolve `null` sem ruído no stderr de quem chamou.
  let revisao;
  try { revisao = execFileSync('git', ['-C', raizReferencia, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { revisao = null; }

  const manifesto = {
    ...manifestoVazio(),
    reference: { product: 'SENTINEL', root: RAIZ_DO_CATALOGO.replace(/\\/g, '/'), seed: CAMINHO_DO_SEED.replace(/\\/g, '/'), revision: revisao, docs },
    nativeFixtures: atual.nativeFixtures || [],
    entries: entradas,
  };
  rel.unreviewed = entradas.filter((e) => e.status === 'unreviewed').length;
  return { manifesto, relatorio: rel };
}

function textoDoRelatorioDeImportacao(rel, manifesto) {
  const l = [];
  l.push(`revisão da referência: ${manifesto.reference.revision || '(indisponível)'}`);
  l.push(`documentos lidos: ${Object.keys(manifesto.reference.docs).length}`);
  l.push(`novas ${rel.novas.length} · preservadas ${rel.preservadas} · removidas ${rel.removidas.length} · unreviewed ${rel.unreviewed} · invalidos ${rel.invalidos.length} · amostras ${rel.amostras} (sem instante ${rel.amostrasSemInstante.length}) · docs mudados ${rel.docsMudados.length}`);
  const bloco = (titulo, itens) => { if (itens.length) { l.push('', `${titulo} (${itens.length}):`); for (const i of itens) l.push(`  ${i}`); } };
  bloco('documentos mudados desde a última importação', rel.docsMudados);
  bloco('entradas removidas (o bloco sumiu da referência)', rel.removidas);
  bloco('blocos JSON inválidos', rel.invalidos);
  bloco('amostras sem instante (não viram fixture)', rel.amostrasSemInstante);
  bloco('registros do seed sem bloco igual em documento', rel.seedSemDocumento);
  bloco('entradas novas', rel.novas);
  return `${l.join('\n')}\n`;
}

// ── Semeadura de fixtures a partir do arquivo de casos do repositório ───────

/**
 * Leva os casos do arquivo de payloads de referência para as entradas, uma vez.
 *
 * O casamento é pela regra viva: o caso nomeia um `ruleKey`, a regra carrega a
 * proveniência, e é ela que diz de qual entrada o caso é evidência. Caso sem
 * registro de origem (o evento que o próprio produto fabrica) não pertence a
 * entrada nenhuma e fica na lista própria do manifesto.
 */
function semearFixtures(manifesto, casos, packs) {
  const porChave = new Map(manifesto.entries.map((e) => [e.key, e]));
  const catalogoPorRuleKey = new Map();
  for (const p of packs) {
    for (const r of p.rules || []) {
      if (r.catalog && !catalogoPorRuleKey.has(r.ruleKey)) catalogoPorRuleKey.set(r.ruleKey, r.catalog);
    }
  }
  // A lista própria do manifesto é a sede de todo caso que NÃO pertence a uma
  // entrada do catálogo de referência: o evento que o próprio produto fabrica e
  // os casos das regras que o produto derivou da PROSA da referência, sem bloco
  // de definição correspondente. Sem ela, gerar o arquivo de payloads a partir
  // do manifesto perderia esses casos — e eles são registros reais.
  const nativa = (caso) => {
    if (manifesto.nativeFixtures.some((n) => n.ruleKey === caso.ruleKey && n.origem === caso.origem)) return false;
    const item = { ruleKey: caso.ruleKey, origem: caso.origem, casa: caso.casa };
    if (caso.raw !== undefined && caso.raw !== null) item.raw = caso.raw;
    if (caso.normalized) item.normalized = caso.normalized;
    manifesto.nativeFixtures.push(item);
    return true;
  };

  const rel = { semeadas: 0, repetidas: 0, nativas: 0, semEntrada: [] };
  for (const caso of casos) {
    if (caso.raw === undefined || caso.raw === null) {
      nativa(caso);
      rel.nativas += 1;
      continue;
    }
    const cat = catalogoPorRuleKey.get(caso.ruleKey);
    const entrada = cat ? porChave.get(`${cat.id}/${cat.connector}/${cat.variant}`) : null;
    if (!entrada) {
      // A regra existe e o caso é dela; o que falta é entrada de catálogo.
      if (nativa(caso)) rel.nativas += 1; else rel.repetidas += 1;
      rel.semEntrada.push(`${caso.ruleKey} (${String(caso.origem).slice(0, 60)}…)`);
      continue;
    }
    if (entrada.fixtures.some((f) => canon(f.raw) === canon(caso.raw))) { rel.repetidas += 1; continue; }
    entrada.fixtures.push({
      kind: caso.casa ? 'positive' : 'negative',
      origin: caso.origem,
      raw: caso.raw,
      expect: caso.casa === true,
    });
    rel.semeadas += 1;
  }
  return rel;
}

// ── Curadoria mecânica ──────────────────────────────────────────────────────

/**
 * Aplica as regras de classificação às entradas ainda sem classificação.
 *
 * A ordem importa: o que não compila no dialeto do produto nunca chega a ser
 * comparado com um pack, e o que endereça uma chave que a origem não produz é
 * recusado antes de alguém afirmar equivalência. É a recusa que o produto não
 * tinha: a regra portada compilava contra a união do vocabulário e ficava muda
 * na origem que não emite a chave.
 *
 * @param {object} manifesto
 * @param {object} deps { packs, produtores, compile, knownKeys }
 */
function curar(manifesto, deps) {
  const { packs, produtores, compile, normalize, knownKeys } = deps;
  const regrasPorChaveDeCatalogo = new Map();
  for (const p of packs) {
    for (const r of p.rules || []) {
      if (!r.catalog) continue;
      const k = `${r.catalog.id}/${r.catalog.connector}/${r.catalog.variant}`;
      // A casa responde pela chave; a gêmea aponta para a mesma entrada.
      if (!regrasPorChaveDeCatalogo.has(k) || !r.twinOf) regrasPorChaveDeCatalogo.set(k, { pack: p.packId, rule: r });
    }
  }
  /**
   * Duas razões de `insufficient-data` são TRANSITÓRIAS: elas dizem que a
   * bancada ainda não tem o dado, não que a entrada é inadequada. Quando o dado
   * chega — uma amostra nova, uma cópia adaptada nomeada —, a entrada volta a
   * ser decidida. As outras razões (a linguagem recusa, a origem não produz a
   * chave, o escopo) são propriedades do conteúdo e não se revisitam sozinhas;
   * e nada que a curadoria humana decidiu é tocado aqui.
   */
  const TRANSITORIAS = ['sem amostra que prove a variante', 'sem registro no seed da referência'];
  /**
   * Proposta que o produto IMPLEMENTOU não é proposta.
   *
   * A classificação de proposta sai do título do bloco, e o título descreve o
   * bloco, não a decisão do produto: medido, "V1 — Burst severo (candidato a
   * brute-force ativo)" chama o EVENTO de candidato e tem regra viva há
   * entregas. A existência da regra é fato do produto e vence a heurística.
   */
  /**
   * A regra viva é procurada pela chave de catálogo E pelo CONTEÚDO.
   *
   * A chave sozinha não basta: o `id` de uma variante sai do título do bloco, e
   * um título como "2.4 Auto-concessão (SELF) — candidatos implementáveis hoje"
   * produz `id = SELF`, que nunca casa a `catalog.id` da regra viva. Medido: uma
   * entrada `proposal` tinha o MESMO hash de conteúdo de uma `equivalent` com
   * regra viva e definição bit a bit igual, e a heurística do título nunca era
   * derrubada pelo fato. O hash é a identidade que o resto do importador usa.
   */
  const chavesVivasPorHash = new Set();
  for (const outra of manifesto.entries) {
    if (regrasPorChaveDeCatalogo.has(outra.key)) chavesVivasPorHash.add(`${outra.connector}|${outra.hash}`);
  }
  const temRegraViva = (e) => regrasPorChaveDeCatalogo.has(e.key) || chavesVivasPorHash.has(`${e.connector}|${e.hash}`);
  const revisitavel = (e) => e.status === 'unreviewed'
    || (e.status === 'insufficient-data' && TRANSITORIAS.some((t) => String(e.reason).startsWith(t)))
    || (e.status === 'proposal' && temRegraViva(e));

  const mudaram = [];
  /** O que uma passada pode mudar — é o que decide se ela mudou algo. */
  const retrato = (e) => canon({ status: e.status, reasonClass: e.reasonClass, reason: e.reason, adaptation: e.adaptation, ctx: e.ctx });
  for (const e of manifesto.entries) {
    if (!revisitavel(e)) continue;
    const antesDeTudo = retrato(e);
    const registrar = (linha) => { if (retrato(e) !== antesDeTudo) mudaram.push(linha); };
    const traduzida = translate(e.definition);

    // R-C — a linguagem do produto recusa a definição.
    try {
      compile(traduzida, { knownKeys });
    } catch (err) {
      e.status = 'insufficient-data';
      e.reasonClass = 'language';
      e.reason = `não compila no dialeto do produto: ${err.detail || err.message}`;
      registrar(`${e.key} → ${e.status} (${e.reasonClass})`);
      continue;
    }

    // R-D — a origem não produz alguma chave que a regra endereça.
    const produzidas = new Set(produtores[e.connector] || []);
    const faltam = e.requires.filter((k) => !produzidas.has(k));
    if (faltam.length) {
      e.status = 'insufficient-data';
      e.reasonClass = 'data';
      e.reason = `chaves não produzidas por ${e.connector}: ${faltam.join(', ')}`;
      registrar(`${e.key} → ${e.status} (${e.reasonClass}: ${faltam.join(', ')})`);
      continue;
    }

    // R-E — severidade por papel: o produto instancia uma variante por papel.
    if (e.metadata && e.metadata.doc && e.metadata.doc.severity && e.metadata.doc.severity.byRole) {
      e.status = 'adapted';
      e.reasonClass = 'policy';
      e.reason = 'severidade por papel não é lógica do avaliador; desdobrada nas variantes por papel';
      e.adaptation = { kind: 'split', roles: e.adaptation && e.adaptation.roles ? e.adaptation.roles : {} };
      e.ctx = null;
      registrar(`${e.key} → ${e.status} (split)`);
      continue;
    }

    const viva = regrasPorChaveDeCatalogo.get(e.key);
    if (viva) {
      // R-F / R-G — a regra do produto existe: igual ou diferente.
      const diferencas = diferencaDeDefinicao(traduzida, typeof viva.rule.definition === 'string' ? JSON.parse(viva.rule.definition) : viva.rule.definition);
      if (!diferencas.length) {
        e.status = 'equivalent';
        e.reasonClass = null;
        e.reason = null;
        e.adaptation = null;
      } else {
        e.status = 'adapted';
        e.reasonClass = 'data';
        e.reason = `a regra do produto difere da referência em ${diferencas.length} ponto(s)`;
        e.adaptation = { kind: 'diff', what: diferencas };
      }
      e.ctx = { pack: viva.pack, ruleKey: viva.rule.ruleKey };
      registrar(`${e.key} → ${e.status}${diferencas.length ? ` (${diferencas.length} diferença(s))` : ''}`);
      continue;
    }

    // R-H — sem amostra PRÓPRIA que prove a variante, não há o que portar.
    //
    // A medição é "esta entrada não tem positivo no próprio bloco". Escrever
    // "não existe amostra que prove a variante" seria afirmar mais do que se
    // mediu — e foi o que se media: em 15 entradas havia, no MESMO manifesto,
    // uma amostra do mesmo id e da mesma origem que a variante aceita. Ela não
    // porta a variante sozinha (a decisão de portar é humana), mas o motivo
    // passa a dizer que ela existe, com a chave de onde está.
    if (!e.fixtures.some((f) => f.expect === true)) {
      e.status = 'insufficient-data';
      e.reasonClass = 'data';
      const prova = normalize ? amostraQueSatisfaz(e, manifesto, compile, normalize, knownKeys) : null;
      e.reason = prova
        ? `sem amostra própria que prove a variante; há amostra em ${prova} que a satisfaz — portar exige decidir se a variante acrescenta sinal`
        : 'sem amostra própria que prove a variante';
      registrar(`${e.key} → ${e.status} (sem positivo${prova ? `, mas ${prova} satisfaz` : ''})`);
      continue;
    }

    // R-I — o recorte: a origem produz tudo, o seed declara a regra e há
    // positivo. Basta o seed declarar o par (regra, origem) — não que ele
    // declare ESTA variante: quando o documento e o seed divergem, o exemplo
    // vive no documento e o metadado vem do seed do mesmo par, e portar a
    // variante sem exemplo seria portar o que ninguém provou. Uma regra por
    // par, sempre: a primeira variante com positivo leva o `ctx`.
    const jaTemRegra = manifesto.entries.some((o) => o !== e && o.ctx && o.id === e.id && o.connector === e.connector);
    if (e.metadata && e.metadata.seedRuleId && e.metadata.classId && !jaTemRegra) {
      const areas = manifesto.areaByClass[e.metadata.classId];
      if (!areas || !areas.length) {
        e.status = 'insufficient-data';
        e.reasonClass = 'metadata';
        e.reason = `classe '${e.metadata.classId}' sem área declarada em areaByClass`;
        registrar(`${e.key} → ${e.status} (classe sem área)`);
        continue;
      }
      e.status = 'equivalent';
      e.reasonClass = null;
      e.reason = null;
      e.ctx = { pack: packDaArea(packs, areas[0]), ruleKey: chaveDeRegraDoRecorte(e) };
      registrar(`${e.key} → ${e.status} (recorte → ${e.ctx.pack}/${e.ctx.ruleKey})`);
      continue;
    }

    e.status = 'insufficient-data';
    e.reasonClass = 'data';
    e.reason = jaTemRegra
      ? 'sem registro no seed da referência: outra variante do mesmo par já é a regra do produto'
      : 'sem registro no seed da referência: o catálogo a descreve, o produto de lá não a instala';
    registrar(`${e.key} → ${e.status} (sem seed)`);
  }
  return { mudaram };
}

/** O pack vivo de uma área. */
function packDaArea(packs, area) {
  const p = packs.find((x) => x.area === area && !x.deprecated);
  return p ? p.packId : null;
}

/** A chave da regra que o recorte cria: a da casa, com a marca da origem. */
function chaveDeRegraDoRecorte(entrada) {
  const base = kebab(entrada.id);
  const sufixo = entrada.variant === 'base' || entrada.variant === 'seed' ? '' : `-${entrada.variant}`;
  return /(^|-)cf(-|$)/.test(base) ? `${base}${sufixo}` : `${base}-cf${sufixo}`;
}

/**
 * Onde duas definições diferem, folha a folha — a lista que uma entrada
 * adaptada carrega para que "adaptada" signifique algo verificável.
 */
function diferencaDeDefinicao(a, b) {
  const out = [];
  const anda = (x, y, caminho) => {
    if (canon(x) === canon(y)) return;
    if (x === undefined) { out.push(`${caminho}: só no produto (${canon(y).slice(0, 80)})`); return; }
    if (y === undefined) { out.push(`${caminho}: só na referência (${canon(x).slice(0, 80)})`); return; }
    const objeto = (v) => v && typeof v === 'object';
    if (!objeto(x) || !objeto(y) || Array.isArray(x) !== Array.isArray(y)) {
      out.push(`${caminho}: referência ${JSON.stringify(x)} × produto ${JSON.stringify(y)}`);
      return;
    }
    if (Array.isArray(x)) {
      if (x.length !== y.length) { out.push(`${caminho}: ${x.length} item(ns) na referência × ${y.length} no produto`); return; }
      x.forEach((v, i) => anda(v, y[i], `${caminho}[${i}]`));
      return;
    }
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) anda(x[k], y[k], caminho ? `${caminho}.${k}` : k);
  };
  anda(a, b, '');
  return out;
}

// ── Derivados ───────────────────────────────────────────────────────────────

/**
 * O arquivo de payloads de referência, gerado do manifesto.
 *
 * Ele existe desde antes do manifesto e tem três consumidores; o que muda aqui
 * é a SEDE: os casos passam a ser projeção das fixtures das entradas, e a
 * conferência do lint impede que as duas formas divirjam.
 */
function gerarReferencia(manifesto, packs) {
  const porChave = new Map(manifesto.entries.map((e) => [e.key, e]));
  const casos = [];
  const vistos = new Set();
  for (const p of packs) {
    if (p.deprecated) continue;
    for (const r of p.rules || []) {
      if (!r.catalog || r.twinOf) continue;
      const e = porChave.get(`${r.catalog.id}/${r.catalog.connector}/${r.catalog.variant}`);
      if (!e) continue;
      for (const f of e.fixtures) {
        if (typeof f.expect !== 'boolean') continue;
        const marca = `${r.ruleKey}|${canon(f.raw)}`;
        if (vistos.has(marca)) continue;
        vistos.add(marca);
        const caso = { ruleKey: r.ruleKey, origem: f.origin, casa: f.expect, raw: f.raw };
        if (e.connector !== 'AUDITLOG') caso.connectorType = e.connector;
        casos.push(caso);
      }
    }
  }
  for (const n of manifesto.nativeFixtures) {
    const caso = { ruleKey: n.ruleKey, origem: n.origem, casa: n.casa };
    if (n.raw !== undefined) caso.raw = n.raw;
    if (n.normalized) caso.normalized = n.normalized;
    casos.push(caso);
  }
  return {
    _comentario: 'GERADO de content/rules-manifest.v1.json por `npm run gen:manifest` — não editar à mão. Um caso por fixture das regras vivas dos packs, com a origem no próprio caso; no fim, os casos das regras que não têm entrada no catálogo de referência (o evento que o produto fabrica e as regras derivadas da prosa da referência). A conferência do lint impede que este arquivo e o manifesto divirjam.',
    casos,
  };
}

/** A tabela de variantes do anexo — uma linha por entrada, ordenada. */
function relatorio(manifesto, packs = []) {
  // O silêncio do PRODUTO sai da regra viva, não de um marcador: é a coluna que
  // torna a decisão editorial visível lado a lado com o valor da referência, e
  // um "ver outro arquivo" ali obrigaria o revisor a abrir dois documentos para
  // responder a pergunta que a tabela existe para responder.
  const silencioDoProduto = new Map();
  for (const p of packs) {
    for (const r of p.rules || []) {
      if (r.catalog && !r.twinOf) silencioDoProduto.set(`${p.packId}/${r.ruleKey}`, r.cooldownMinutes);
    }
  }
  const porStatus = {};
  for (const e of manifesto.entries) porStatus[e.status] = (porStatus[e.status] || 0) + 1;
  const l = [];
  l.push('# Variantes do catálogo de referência — classificação');
  l.push('');
  l.push(`Gerado por \`node scripts/gen-rules-manifest.js --relatorio <arquivo>\` a partir de \`content/rules-manifest.v1.json\`. Revisão da referência: \`${manifesto.reference.revision || '(indisponível)'}\`.`);
  l.push('');
  l.push(`**${manifesto.entries.length} entradas:** ${STATUS.filter((s) => porStatus[s]).map((s) => `${porStatus[s]} ${s}`).join(' · ')}.`);
  l.push('');
  l.push('**Tempo de silêncio é editorial.** A referência traz o valor dela em cada entrada (`dedupCooldownSec`); o produto decide o seu por regra, e a tabela abaixo mostra os dois lado a lado nas entradas que viraram regra. O que o produto **herda** é a criticidade, o aviso e a chave de supressão traduzida.');
  l.push('');
  l.push('| id | conector | variante | status | classe do motivo | motivo | pack/ruleKey | fixtures (+/−) | silêncio ref × produto |');
  l.push('|---|---|---|---|---|---|---|---|---|');
  for (const e of ordenarEntradas(manifesto.entries)) {
    const pos = e.fixtures.filter((f) => f.expect === true).length;
    const neg = e.fixtures.filter((f) => f.expect === false).length;
    const seg = e.metadata && e.metadata.dedupCooldownSec !== null && e.metadata.dedupCooldownSec !== undefined ? `${e.metadata.dedupCooldownSec}s` : '—';
    const min = e.ctx ? silencioDoProduto.get(`${e.ctx.pack}/${e.ctx.ruleKey}`) : undefined;
    const doProduto = min === undefined || min === null ? '—' : `${min}min`;
    l.push(`| ${e.id} | ${e.connector} | ${e.variant} | ${e.status} | ${e.reasonClass || '—'} | ${(e.reason || '—').replace(/\|/g, '\\|')} | ${e.ctx ? `${e.ctx.pack}/${e.ctx.ruleKey}` : '—'} | ${pos}/${neg} | ${seg} × ${doProduto} |`);
  }
  l.push('');
  return `${l.join('\n')}\n`;
}

// ── Leitura do produto (para `--curar`, `--check` e o relatório) ────────────

/** Os packs vivos do produto, na ordem do diretório. */
function packsVivos(raiz) {
  const dir = path.join(raiz, 'srv', 'packs');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((p) => !p.deprecated);
}

// ── Self-test: a bancada prova o importador antes de ele julgar ─────────────

/** Cópia recursiva explícita (`fs.cpSync` aborta o processo nesta árvore — pitfalls §7.7). */
function copiarArvore(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const e of fs.readdirSync(de, { withFileTypes: true })) {
    const origem = path.join(de, e.name);
    const destino = path.join(para, e.name);
    if (e.isDirectory()) copiarArvore(origem, destino);
    else if (e.isFile()) fs.writeFileSync(destino, fs.readFileSync(origem));
  }
}

function selfTest(quieto = false) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-manifest-selftest-'));
  const origemFixture = path.join(RAIZ_PADRAO, 'test', 'fixtures', 'rules-manifest', 'referencia-minima');
  let falhas = 0;
  let afirmacoes = 0;
  const diz = (msg) => { if (!quieto) process.stderr.write(`${msg}\n`); };
  const afirma = (nome, condicao, detalhe) => {
    afirmacoes += 1;
    if (!condicao) { falhas += 1; diz(`FAIL  self-test '${nome}'${detalhe ? `: ${detalhe}` : ''}`); }
  };

  try {
    if (!fs.existsSync(origemFixture)) throw new Error(`referência mínima ausente: ${origemFixture}`);
    const ref = path.join(base, 'referencia');
    copiarArvore(origemFixture, ref);
    const repo = path.join(base, 'repo');
    fs.mkdirSync(path.join(repo, 'content'), { recursive: true });

    // (a) duas importações seguidas produzem bytes iguais
    const um = importar(repo, ref);
    gravarManifesto(repo, um.manifesto);
    const bytes1 = fs.readFileSync(path.join(repo, MANIFESTO), 'utf8');
    const dois = importar(repo, ref);
    gravarManifesto(repo, dois.manifesto);
    const bytes2 = fs.readFileSync(path.join(repo, MANIFESTO), 'utf8');
    afirma('importação idempotente', bytes1 === bytes2, `${bytes1.length} × ${bytes2.length} bytes`);
    afirma('piso de entradas', dois.manifesto.entries.length >= PISO_ENTRADAS, `${dois.manifesto.entries.length} entradas`);

    // (b) a curadoria gravada à mão sobrevive à reimportação
    const m = lerManifesto(repo);
    const alvo = m.entries.find((e) => e.key === 'REGRA_DOIS/AUDITLOG/base');
    alvo.status = 'adapted';
    alvo.reasonClass = 'policy';
    alvo.reason = 'curadoria da bancada';
    alvo.fixtures.push({ kind: 'positive', origin: 'bancada', raw: { time: '2026-01-01T00:00:00Z' }, expect: true });
    gravarManifesto(repo, m);
    const tres = importar(repo, ref);
    const depois = tres.manifesto.entries.find((e) => e.key === 'REGRA_DOIS/AUDITLOG/base');
    afirma('curadoria preservada', depois && depois.status === 'adapted' && depois.reason === 'curadoria da bancada' && depois.fixtures.length === 1, depois ? `${depois.status}, ${depois.fixtures.length} fixture(s)` : 'entrada sumiu');
    gravarManifesto(repo, tres.manifesto);

    // (d) o seed casa por conteúdo, e o registro sem documento ganha entrada própria
    const um2 = tres.manifesto;
    const umAuditlog = um2.entries.find((e) => e.key === 'REGRA_UM/AUDITLOG/base');
    const umCf = um2.entries.find((e) => e.id === 'REGRA_UM' && e.connector === 'CF_EVENTS' && e.variant === 'seed');
    afirma('seed casa a definição oficial', umAuditlog && umAuditlog.metadata && umAuditlog.metadata.seedMatch === true && umAuditlog.metadata.critLevelId === 'P2',
      umAuditlog ? `seedMatch ${umAuditlog.metadata && umAuditlog.metadata.seedMatch}` : 'entrada sumiu');
    afirma('registro do seed sem documento vira entrada', umCf && umCf.metadata.seedMatch === true && umCf.origin.seed, umCf ? 'ok' : 'entrada de seed ausente');

    // (e) a amostra achatada vira registro cru da origem
    const cfBase = um2.entries.find((e) => e.id === 'REGRA_UM' && e.connector === 'CF_EVENTS' && e.variant === 'base');
    const amostra = cfBase && cfBase.fixtures[0];
    afirma('amostra desachatada', amostra && amostra.raw.actor && amostra.raw.actor.type === 'user' && typeof amostra.raw.type === 'string' && typeof amostra.raw.created_at === 'string' && /^[0-9a-f]{32}$/.test(amostra.raw.guid),
      amostra ? JSON.stringify(Object.keys(amostra.raw)) : 'sem fixture');

    // (f) bloco inválido é reportado e não vira entrada
    afirma('bloco inválido reportado', tres.relatorio.invalidos.length === 1 && um2.entries.every((e) => e.definition && e.definition.when), `${tres.relatorio.invalidos.length} inválido(s)`);

    // (g) as regras mecânicas de origem e de proposta
    const sugestao = um2.entries.find((e) => e.variant.startsWith('elevacao-por-dominio'));
    const candidato = um2.entries.find((e) => e.family === 'CANDIDATOS');
    afirma('proposta declarada no título', sugestao && sugestao.status === 'proposal' && sugestao.reasonClass === 'data', sugestao ? sugestao.status : 'entrada da sugestão ausente');
    afirma('candidato é proposta e infere a origem', candidato && candidato.status === 'proposal' && candidato.connector === 'AUDITLOG', candidato ? `${candidato.status}/${candidato.connector}` : 'candidato ausente');
    afirma('nenhuma fora de escopo na bancada', um2.entries.every((e) => e.status !== 'out-of-scope'), 'a bancada só tem origens do produto');

    // (h) a tradução de chaves chegou em `requires`
    afirma('requires traduzido', umAuditlog && umAuditlog.requires.includes('crudType') && !umAuditlog.requires.includes('crudTypeResolved'), umAuditlog ? umAuditlog.requires.join(',') : '—');

    // (i) o desdobramento por papel sobrevive à reimportação.
    //
    // O seed tem um registro por REGRA (`REGRA_UM_CF_EVENTS`, P1) e o documento
    // declara a severidade de cada PAPEL (`space_developer` → P2). Sem a
    // ressalva, o casamento com o seed devolvia P1 ao alvo e revertia o
    // desdobramento em silêncio. A bancada escolhe justamente o papel cuja
    // severidade DIFERE da do seed — com um papel que coincidisse, o caso
    // passaria verde com o defeito presente.
    const mDesdobrado = lerManifesto(repo);
    const baseCf = mDesdobrado.entries.find((e) => e.id === 'REGRA_UM' && e.connector === 'CF_EVENTS' && e.variant === 'base');
    const papelA = mDesdobrado.entries.find((e) => e.id === 'REGRA_UM' && e.connector === 'CF_EVENTS' && e.variant === 'papel-a');
    if (!baseCf || !papelA) throw new Error('a bancada mudou: a base do CF ou a variante por papel sumiu');
    baseCf.adaptation = { kind: 'split', roles: { space_developer: papelA.key } };
    papelA.adaptation = { kind: 'split-target', of: baseCf.key, role: 'space_developer', roles: ['space_developer'] };
    gravarManifesto(repo, mDesdobrado);
    const cinco = importar(repo, ref);
    const alvoDepois = cinco.manifesto.entries.find((e) => e.key === papelA.key);
    afirma('severidade do papel sobrevive à reimportação',
      alvoDepois && alvoDepois.metadata && alvoDepois.metadata.critLevelId === 'P2',
      alvoDepois ? `critLevelId ${alvoDepois.metadata && alvoDepois.metadata.critLevelId} (o seed diz P1, o papel diz P2)` : 'alvo sumiu');
    gravarManifesto(repo, cinco.manifesto);

    // (c) bloco editado na referência: a entrada antiga sai, a nova nasce sem
    // classificação. O bloco escolhido é o que NÃO tem gêmeo no seed — um bloco
    // que o seed também declara continua no manifesto pela entrada do seed, e
    // isso é o comportamento certo, não uma remoção.
    const doc = path.join(ref, RAIZ_DO_CATALOGO, 'ACCESS', 'REGRA_UM', 'CF_EVENTS.md');
    const antesDoDoc = fs.readFileSync(doc, 'utf8');
    const marca = '{ "field": "cfEventType", "op": "eq", "value": "audit.user.space_auditor_add" },\n      { "field": "isSystemUser", "op": "eq", "value": "false" }';
    if (!antesDoDoc.includes(marca)) throw new Error('a bancada mudou: a variante por papel não está mais na forma que o caso (c) edita');
    fs.writeFileSync(doc, antesDoDoc.replace(marca, marca.replace('space_auditor_add', 'space_auditor_add_v2')), 'utf8');
    const quatro = importar(repo, ref);
    const editada = quatro.manifesto.entries.find((e) => e.id === 'REGRA_UM' && e.connector === 'CF_EVENTS' && e.variant === 'papel-a');
    afirma('bloco editado → removida + nova', quatro.relatorio.removidas.length === 1 && quatro.relatorio.novas.length === 1 && editada && editada.status === 'unreviewed',
      `removidas ${quatro.relatorio.removidas.length}, novas ${quatro.relatorio.novas.length}, status ${editada && editada.status}`);
    afirma('documento mudado é reportado', quatro.relatorio.docsMudados.length === 1, `${quatro.relatorio.docsMudados.length} documento(s): ${quatro.relatorio.docsMudados.join(', ')}`);
  } catch (e) {
    falhas += 1;
    diz(`FAIL  self-test: exceção inesperada — ${e.stack || e.message}`);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }

  if (falhas) { diz(`[rules-manifest] self-test FALHOU — ${falhas} de ${afirmacoes} afirmação(ões)`); return false; }
  if (!quieto) process.stdout.write(`[rules-manifest] self-test OK — ${afirmacoes} afirmação(ões)\n`);
  return true;
}

// ── CLI ─────────────────────────────────────────────────────────────────────

const RAIZ_PADRAO = path.resolve(__dirname, '..');

function valorDaOpcao(nome) {
  const i = process.argv.indexOf(nome);
  return i === -1 ? null : process.argv[i + 1] || null;
}

function executar() {
  const raiz = raizPadrao(process.argv.slice(2), ['--importar', '--anexo', '--relatorio', '--semear-fixtures']);
  const modoImportar = valorDaOpcao('--importar');
  const modoRelatorio = valorDaOpcao('--relatorio');
  const modoSemear = valorDaOpcao('--semear-fixtures');
  const anexo = valorDaOpcao('--anexo');
  const check = process.argv.includes('--check');
  const modoCurar = process.argv.includes('--curar');

  if (!selfTest(true)) { process.stderr.write('[rules-manifest] self-test FALHOU — a varredura não julga sem se provar\n'); selfTest(false); process.exit(1); }

  if (modoImportar) {
    const { manifesto, relatorio: rel } = importar(raiz, path.resolve(raiz, modoImportar));
    gravarManifesto(raiz, manifesto);
    const texto = textoDoRelatorioDeImportacao(rel, manifesto);
    process.stdout.write(`[rules-manifest] ${texto.split('\n')[2]}\n`);
    if (anexo) {
      fs.mkdirSync(path.resolve(raiz, anexo), { recursive: true });
      fs.writeFileSync(path.join(path.resolve(raiz, anexo), 'importacao.txt'), texto, 'utf8');
      process.stdout.write(`[rules-manifest] relatório em ${anexo}/importacao.txt\n`);
    } else {
      process.stdout.write(texto);
    }
    return;
  }

  if (modoSemear) {
    const manifesto = lerManifesto(raiz);
    const { casos } = JSON.parse(fs.readFileSync(path.resolve(raiz, modoSemear), 'utf8'));
    const rel = semearFixtures(manifesto, casos, packsVivos(raiz));
    gravarManifesto(raiz, manifesto);
    process.stdout.write(`[rules-manifest] semeadas ${rel.semeadas} · repetidas ${rel.repetidas} · nativas ${rel.nativas}${rel.semEntrada.length ? ` · SEM ENTRADA ${rel.semEntrada.length}: ${rel.semEntrada.join('; ')}` : ''}\n`);
    return;
  }

  if (modoCurar) {
    const manifesto = lerManifesto(raiz);
    const { compile } = require(path.join(raiz, 'srv', 'lib', 'rule-evaluator.js'));
    const { catalogFields } = require(path.join(raiz, 'srv', 'lib', 'rule-attributes.js'));
    const { FIELD_LISTS, normalize } = require(path.join(raiz, 'srv', 'connectors', 'normalize.js'));
    const produtores = Object.fromEntries(Object.entries(FIELD_LISTS).map(([k, v]) => [k, v.map((f) => f.key)]));
    const rel = curar(manifesto, { packs: packsVivos(raiz), produtores, compile, normalize, knownKeys: catalogFields().map((f) => f.key) });
    gravarManifesto(raiz, manifesto);
    const porStatus = {};
    for (const e of manifesto.entries) porStatus[e.status] = (porStatus[e.status] || 0) + 1;
    process.stdout.write(`[rules-manifest] mudaram ${rel.mudaram.length} · ${STATUS.filter((s) => porStatus[s]).map((s) => `${porStatus[s]} ${s}`).join(' · ')}\n`);
    for (const linha of rel.mudaram) process.stdout.write(`  ${linha}\n`);
    return;
  }

  if (modoRelatorio) {
    const manifesto = lerManifesto(raiz);
    const alvo = path.resolve(raiz, modoRelatorio);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.writeFileSync(alvo, relatorio(manifesto, packsVivos(raiz)), 'utf8');
    process.stdout.write(`[rules-manifest] relatório de ${manifesto.entries.length} entrada(s) em ${modoRelatorio}\n`);
    return;
  }

  // Modo padrão e `--check`: os derivados.
  const manifesto = lerManifesto(raiz);
  if (!manifesto.entries.length) {
    process.stderr.write(`[rules-manifest] FALHOU — ${MANIFESTO} ausente ou vazio; rode com --importar <raiz-da-referência>\n`);
    process.exit(1);
  }

  // O CABEÇALHO do manifesto é fotografia das sedes deste arquivo, e só era
  // gravado na criação do manifesto vazio: editar o JSON mudava o
  // comportamento da guarda e deixava a constante mentindo para sempre; editar
  // a constante não mudava nada. Agora os três blocos são conferidos, e no modo
  // padrão são REGRAVADOS — a sede é o código, o arquivo é o retrato.
  const cabecalho = { mapping: { keys: MAPPING_KEYS }, policy: POLICY, areaByClass: AREA_BY_CLASS };
  const divergentes = Object.keys(cabecalho).filter((k) => canon(manifesto[k]) !== canon(cabecalho[k]));
  if (divergentes.length) {
    if (check) {
      process.stderr.write(`[rules-manifest] FALHOU — o cabeçalho do manifesto divergiu da sede em ${divergentes.join(', ')} — rode npm run gen:manifest\n`);
      for (const k of divergentes) {
        process.stderr.write(`    ${k}\n      arquivo:  ${canon(manifesto[k]).slice(0, 150)}\n      sede:     ${canon(cabecalho[k]).slice(0, 150)}\n`);
      }
      process.exit(1);
    }
    for (const k of divergentes) manifesto[k] = JSON.parse(canon(cabecalho[k]));
    gravarManifesto(raiz, manifesto);
    process.stdout.write(`[rules-manifest] cabeçalho regravado da sede: ${divergentes.join(', ')}\n`);
  }
  const derivado = serializar(gerarReferencia(manifesto, packsVivos(raiz)));
  const alvo = path.join(raiz, REFERENCIA_DE_FIXTURES);
  if (check) {
    const atual = fs.existsSync(alvo) ? fs.readFileSync(alvo, 'utf8') : '';
    if (atual.replace(/\r\n/g, '\n') === derivado) {
      process.stdout.write(`[rules-manifest] OK — ${REFERENCIA_DE_FIXTURES.replace(/\\/g, '/')} em dia com o manifesto (${JSON.parse(derivado).casos.length} caso(s)).\n`);
      return;
    }
    const a = atual.replace(/\r\n/g, '\n').split('\n');
    const b = derivado.split('\n');
    const i = a.findIndex((l, n) => l !== b[n]);
    process.stderr.write(`[rules-manifest] FALHOU — derivado defasado — rode npm run gen:manifest\n  primeira divergência na linha ${i + 1}:\n    arquivo: ${(a[i] || '(fim do arquivo)').trim().slice(0, 160)}\n    manifesto: ${(b[i] || '(fim do arquivo)').trim().slice(0, 160)}\n`);
    process.exit(1);
  }
  fs.writeFileSync(alvo, derivado, 'utf8');
  process.stdout.write(`[rules-manifest] ${REFERENCIA_DE_FIXTURES.replace(/\\/g, '/')} regravado — ${JSON.parse(derivado).casos.length} caso(s) de ${manifesto.entries.length} entrada(s).\n`);
}

// Só o que tem leitor FORA daqui: a guarda de paridade
// (`check-rules-manifest.js`) traduz e canoniza definições e usa os
// vocabulários; a suíte `test/lib/test-rules-manifest.js` reimporta numa
// bancada (`importar`) e confere que o arquivo em disco é o derivado
// (`gerarReferencia`). `curar`, `semearFixtures`, `relatorio` e
// `chavesExigidas` são modos da linha de comando e continuam internos —
// superfície declarada sem leitor é afirmação falsa (invariante 11).
module.exports = {
  importar, gerarReferencia, translate, canon,
  MAPPING_KEYS, CRITICIDADE, STATUS, CLASSES_DE_MOTIVO, ORIGENS_DO_PRODUTO,
};

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(selfTest() ? 0 : 1); }
  executar();
}
