'use strict';

/**
 * content-packs.js — catálogo de content packs do produto.
 *
 * Packs são ARQUIVOS versionados em `srv/packs/*.json` — deliberadamente não
 * são CSV em `db/data`: seed CSV é aplicado pelo deployer em TODO container de
 * tenant, e pack é decisão do cliente (instalar é uma action, por tenant).
 *
 * Validação tudo-ou-nada: todas as regras do pack são compiladas pelo
 * avaliador ANTES de qualquer INSERT — pack quebrado não instala nada.
 *
 * Sem dependência de @sap/cds: carregável em unit direto.
 */

const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('./rule-evaluator');
const { assertKeyFields, SuppressionKeyError } = require('./suppression');
const { pickText, translationViolations } = require('./i18n-content');
// Nenhum dos dois importa este módulo — a validação do pack fica na ponta da
// cadeia (catálogo → normalizador → motor), sem ciclo.
const ruleAttributes = require('./rule-attributes');
const systemTypes = require('./system-types');

/**
 * O enum `Criticality` de `db/schema.cds`, pela SEDE (`criticality.js`).
 *
 * Reescrevê-lo aqui seria a quinta cópia da mesma lista — e a que a validação
 * do pack usa, o que a torna a cópia mais cara de divergir: um valor aceito
 * aqui e recusado pelo banco instala o pack e derruba o tenant depois.
 */
const { ORDEM: CRITICIDADES } = require('./criticality');

const PACKS_DIR = path.join(__dirname, '..', 'packs');
// Diretório LIDO por catalog(): variável de módulo para a costura de teste
// `_setPacksDir` (harness de sync sobre fixture própria — nenhuma reorganização
// de conteúdo do produto reescreve TC-M13..M15). Produção nunca a chama.
let packsDir = PACKS_DIR;

/** Vocabulário avaliável do produto (ADR-0034) — o default do gate. */
function vocabularioAvaliavel() {
  return ruleAttributes.catalogFields().map((f) => f.key);
}

/**
 * Texto CANÔNICO de um campo do catálogo — o que vai para o BANCO.
 *
 * Canônico é **inglês** ([ADR-0032]): o idioma universal do produto. O campo
 * pode vir como `{pt, en}` (texto que o cliente lê) ou como string pura
 * (valor literal, ex.: um `Type` de destination) — `pickText` devolve a
 * string como está.
 *
 * Todo consumidor que trate o campo como string (comparação, `Set`, `where`,
 * interpolação em mensagem) tem de passar por aqui: objeto cru vira
 * `[object Object]` em log e NUNCA colide num `Set` — guarda inerte, a classe
 * mais perigosa de defeito.
 */
function canonicalText(value) {
  return pickText(value, 'en');
}

/**
 * TODOS os textos que o catálogo conhece para um campo — a base da CONDIÇÃO
 * do swap na leitura ([ADR-0032], decisão 4).
 *
 * A pergunta que a condição faz não é "o gravado é o texto canônico?", e sim
 * "o gravado é ALGUM texto que o catálogo conhece?". A diferença importa em
 * dois momentos: (a) tenant instalado sob o ADR-0031 tem o texto gravado em
 * **pt** e continua sendo traduzido corretamente, sem script de migração —
 * `name`/`description` não fazem parte de `CONTENT_FIELDS`, então o sync não
 * os converge sozinho; (b) uma futura troca de canônico não quebra a
 * detecção. O que a condição preserva é a regra que importa: texto que não é
 * nenhum dos conhecidos = o cliente renomeou, e renomeação do cliente nunca é
 * sobrescrita.
 *
 * @returns {Array<string>} textos conhecidos, sem nulos e sem repetição
 */
function knownTexts(value) {
  if (value === null || value === undefined) return [];
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || Array.isArray(value)) return [];
  return [...new Set(Object.values(value).filter((v) => typeof v === 'string' && v.trim()))];
}

/** Erro tipado (contrato snake_case — docs/api/00_Contrato_de_Erro.md). */
function invalidPack(detail) {
  const err = new Error(`content pack inválido: ${detail}`);
  err.code = 'content_pack_invalid';
  err.detail = detail;
  return err;
}

let cache = null;

/**
 * Lê e devolve o catálogo (memoizado — os arquivos são estáticos no droplet).
 *
 * Conferido ANTES de memoizar, em duas camadas: a estrutura de CADA pack
 * (`assertValid` — a mesma do install e do sync) e a consistência entre packs
 * (`assertCatalogConsistent`). Catálogo reprovado nunca entra em cache, e toda
 * chamada seguinte falha de novo nomeando o mesmo pack/regra. O boot do srv e
 * do worker chamam catalog(): pack que o install ou o sync recusariam derruba o
 * boot, em vez de cair no tenant (ADR-0022 r.1).
 *
 * @returns {Array<object>} packs em ordem estável por packId
 */
function catalog() {
  if (cache) return cache;
  if (!fs.existsSync(packsDir)) return (cache = []);
  const files = fs.readdirSync(packsDir).filter((f) => f.endsWith('.json')).sort();
  const lidos = files.map((file) => {
    const raw = fs.readFileSync(path.join(packsDir, file), 'utf8');
    try {
      return { file, pack: JSON.parse(raw) };
    } catch (e) {
      throw invalidPack(`${file}: JSON malformado (${e.message})`);
    }
  }).sort((a, b) => String(a.pack?.packId).localeCompare(String(b.pack?.packId)));
  // Pack que só o install ou o sync recusariam passaria pelo boot e derrubaria,
  // no tenant, a passada inteira da política pack-sync. A mensagem do
  // assertValid nomeia a regra; o prefixo nomeia o pack (ou o arquivo, quando
  // o que falta é o próprio packId).
  for (const { file, pack } of lidos) {
    try {
      assertValid(pack);
    } catch (e) {
      if (e.code !== 'content_pack_invalid') throw e;
      const quem = typeof pack?.packId === 'string' && pack.packId ? pack.packId : file;
      throw invalidPack(String(e.detail).startsWith(`${quem}:`) ? e.detail : `${quem}: ${e.detail}`);
    }
  }
  const loaded = lidos.map((x) => x.pack);
  assertCatalogConsistent(loaded);
  return (cache = loaded);
}

/** Pack pelo id, ou `undefined`. */
function byId(packId) {
  return catalog().find((p) => p.packId === packId);
}

/**
 * Valida o pack inteiro: metadados + TODAS as regras compiláveis.
 * Lança no primeiro problema — o call site não instala nada em caso de erro.
 *
 * O metadado de cada regra é validado JUNTO da condição, e não depois: uma
 * criticidade fora do enum, um silêncio em texto ou um aviso `"yes"` instalam
 * uma regra que o banco recusa ou que o classificador lê torto, e o pack
 * passaria pelo boot por ter a árvore compilável. O que se confere aqui é a
 * FORMA; a resolução da proveniência — se a entrada citada em `catalog` existe
 * no manifesto — é da guarda do lint, que tem o manifesto.
 *
 * `opts.knownKeys` é o vocabulário avaliável (ADR-0034). O default é o
 * vocabulário REAL do produto, de propósito: o gate precisa valer também no
 * `syncPlan`, que valida o pack do catálogo sem passar por service nenhum.
 * Gate que depende de todo chamador lembrar de ligá-lo é gate que um dia não
 * roda — e o pack com chave inexistente instala uma regra que nunca casa nada.
 * O parâmetro fica para injeção em teste, não como interruptor.
 *
 * @param {object} pack
 * @param {{knownKeys?: string[]}} [opts]
 */
function assertValid(pack, opts = {}) {
  const knownKeys = opts.knownKeys ?? vocabularioAvaliavel();
  if (!pack || typeof pack !== 'object') throw invalidPack('esperado objeto');
  // `name` aceita string OU {pt,en} (ADR-0032); os demais continuam string.
  for (const key of ['packId', 'area', 'version']) {
    if (!pack[key] || typeof pack[key] !== 'string') throw invalidPack(`'${key}' obrigatório`);
  }
  if (!canonicalText(pack.name)) throw invalidPack("'name' obrigatório");
  if (!Array.isArray(pack.rules) || pack.rules.length === 0) {
    throw invalidPack('pack sem regras');
  }
  // AFINIDADE DE CONECTOR (opcional): declara para que tipo de fonte as regras
  // deste pack fazem sentido, e a matriz gerenciada a herda. Valor inventado
  // seria pior que ausente — a matriz nasceria com uma afinidade que nenhuma
  // fonte casa e o pack instalaria 32 regras que nunca são avaliadas.
  if (pack.connectorType !== undefined && pack.connectorType !== null) {
    const conhecidos = systemTypes.knownConnectorTypes();
    if (typeof pack.connectorType !== 'string' || !conhecidos.includes(pack.connectorType)) {
      throw invalidPack(`'connectorType' inválido: ${JSON.stringify(pack.connectorType)} (conhecidos: ${conhecidos.join(', ')})`);
    }
  }
  // Pack DESCONTINUADO: continua no catálogo (o arquivo é a fixture histórica e o
  // índice de texto das matrizes já instaladas), mas não é oferecido nem instalado,
  // e o sync esvazia o que houver instalado. `replacedBy` aponta para onde o
  // conteúdo foi — é o que o 409 devolve ao cliente.
  if (pack.deprecated !== undefined) {
    const rb = pack.deprecated?.replacedBy;
    if (!Array.isArray(rb) || !rb.length || rb.some((id) => typeof id !== 'string' || !id)) {
      throw invalidPack(`${pack.packId}: 'deprecated.replacedBy' obrigatório e não-vazio`);
    }
    if (rb.includes(pack.packId)) throw invalidPack(`${pack.packId}: 'deprecated.replacedBy' aponta para o próprio pack`);
  }
  const names = new Set();
  const keys = new Set();
  pack.rules.forEach((rule, i) => {
    const nome = canonicalText(rule.name);   // dedup/mensagem sempre sobre o TEXTO
    if (!nome) throw invalidPack(`regra #${i + 1} sem 'name'`);
    if (names.has(nome)) throw invalidPack(`nome de regra duplicado: '${nome}'`);
    names.add(nome);
    // `ruleKey` é a IDENTIDADE da regra no pack (P5): é por ela que o sync
    // reencontra a instalada. Chave ausente ou repetida faria o rename virar
    // remove+create — o estado do cliente seria perdido em silêncio.
    if (!rule.ruleKey || typeof rule.ruleKey !== 'string') throw invalidPack(`regra '${nome}' sem 'ruleKey'`);
    if (keys.has(rule.ruleKey)) throw invalidPack(`ruleKey duplicado: '${rule.ruleKey}'`);
    keys.add(rule.ruleKey);

    // Metadado inválido instalaria uma regra que o banco recusa (enum) ou que o
    // classificador lê torto (cooldown texto, aviso "yes") — e o pack passaria
    // pelo boot. A recusa é aqui, com a regra e o campo nomeados.
    if (rule.criticality !== undefined && !CRITICIDADES.includes(rule.criticality)) {
      throw invalidPack(`regra '${nome}': 'criticality' inválida: ${JSON.stringify(rule.criticality)} (aceitas: ${CRITICIDADES.join(', ')})`);
    }
    if (rule.cooldownMinutes !== undefined && !(Number.isInteger(rule.cooldownMinutes) && rule.cooldownMinutes >= 0)) {
      throw invalidPack(`regra '${nome}': 'cooldownMinutes' deve ser inteiro ≥ 0`);
    }
    if (rule.notify !== undefined && typeof rule.notify !== 'boolean') {
      throw invalidPack(`regra '${nome}': 'notify' deve ser booleano`);
    }
    for (const campo of ['name', 'description']) {
      // String crua continua aceita (ADR-0032); objeto exige os dois idiomas.
      const v = translationViolations(rule[campo], campo);
      if (v.length) throw invalidPack(`regra '${nome}': ${v.join('; ')}`);
    }
    // A FORMA da proveniência. Se a entrada citada existe no manifesto é outra
    // pergunta, e quem a responde é a guarda do lint, que tem o manifesto em mãos.
    if (rule.catalog !== undefined && rule.catalog !== null) {
      for (const k of ['id', 'connector', 'variant']) {
        if (typeof rule.catalog[k] !== 'string' || !rule.catalog[k]) throw invalidPack(`regra '${nome}': 'catalog.${k}' obrigatório`);
      }
    }

    // GÊMEA: `twinOf` tem forma "<packId>/<ruleKey>" e aponta para OUTRO pack; a
    // PARIDADE é conferida em catalog() (precisa dos dois packs).
    if (rule.twinOf !== undefined) {
      const m = /^([^/]+)\/([^/]+)$/.exec(String(rule.twinOf));
      if (!m) throw invalidPack(`regra '${nome}': 'twinOf' deve ter a forma "<packId>/<ruleKey>"`);
      if (m[1] === pack.packId) throw invalidPack(`regra '${nome}': gêmea no próprio pack`);
    }
    // ── AFINIDADE DE CONECTOR POR REGRA (a sede canônica) ──────────────────
    // A matriz é a ÁREA e pode reunir variantes de vários conectores; quem diz
    // de que fonte a regra trata é a REGRA. O cabeçalho do pack continua
    // valendo como DEFAULT (e como afinidade da matriz gerenciada).
    //
    // Valor inventado seria pior que ausente pelo mesmo motivo do cabeçalho: a
    // regra instalaria com um tipo que nenhuma fonte casa e nunca seria
    // avaliada — alarme instalado e mudo.
    if (rule.connectorType !== undefined && rule.connectorType !== null) {
      const conhecidos = systemTypes.knownConnectorTypes();
      const tipo = String(rule.connectorType).trim();
      if (!tipo || !conhecidos.includes(tipo)) {
        throw invalidPack(`regra '${nome}': 'connectorType' inválido: ${JSON.stringify(rule.connectorType)} (conhecidos: ${conhecidos.join(', ')})`);
      }
      // Cabeçalho tipado ⇒ matriz gerenciada tipada: uma regra de OUTRO tipo
      // dentro dela nunca seria avaliada (é o que a guarda de vínculo do
      // service recusa). Recusar no catálogo é achar isso no CI, e não no tenant.
      const doPack = pack.connectorType ? String(pack.connectorType).trim() : null;
      if (doPack && tipo !== doPack) {
        throw invalidPack(`regra '${nome}': connectorType '${tipo}' ≠ cabeçalho do pack '${doPack}'`);
      }
    }
    // ── Um modo por regra, e a árvore SÓ dentro de `definition` (ADR-0033 r.2)
    // `when`/`aggregate` no TOPO compila (é uma árvore válida) e passaria daqui,
    // mas o install lê a árvore de `definition` e essa fica vazia: a regra
    // instalaria INERTE, com a condição perdida em silêncio. Recusar nomeando é
    // a única saída — o autor do pack corrige movendo a árvore para dentro.
    for (const chave of ['when', 'aggregate']) {
      if (rule[chave] !== undefined) {
        throw invalidPack(`regra '${nome}': '${chave}' no topo — a árvore vive dentro de 'definition' (ADR-0033)`);
      }
    }
    const temArvore = rule.definition !== undefined && rule.definition !== null;
    const discretas = ['field', 'operator', 'value'].filter((f) => rule[f] !== undefined && rule[f] !== null);
    if (temArvore && discretas.length) {
      throw invalidPack(`regra '${nome}': 'definition' e ${discretas.join('/')} na mesma regra — um modo por regra (ADR-0033)`);
    }

    try {
      // Regra de pack vive em UM de dois modos (ADR-0033 r.2): v1 discreto
      // (`field`/`operator`/`value` no topo) ou árvore aninhada em `definition`.
      // Compilar o objeto CRU só enxerga o primeiro: a árvore em `definition`
      // seria invisível, a regra cairia no modo v1 e a recusa viria como
      // "'field' é obrigatório" — mensagem que não descreve o problema.
      // A chave de supressão passa pelo MESMO gate do vocabulário: pack com
      // chave inexistente instalaria uma política que canoniza tudo para a
      // mesma string vazia — uma regra que silencia todos os públicos menos um.
      assertKeyFields(rule.suppressionKeyFields, knownKeys);
      compile(rule.definition ? rule.definition : rule, { knownKeys });
    } catch (e) {
      // O detalhe do pack é técnico e não passa por bundle (o catálogo é da
      // MAV, não do tenant): a razão do módulo entra como está, com o campo.
      const detalhe = e instanceof SuppressionKeyError
        ? `suppressionKeyFields ${e.reason}${e.params.field ? `: '${e.params.field}'` : ''}${e.params.max ? `: max ${e.params.max}` : ''}`
        : (e.detail || e.message);
      throw invalidPack(`regra '${nome}': ${detalhe}`);
    }
  });
  return true;
}

// ══════════════════════════════════════════════════════════════════════════
// Ciclo de vida do conteúdo managed (ADR-0022)
// ══════════════════════════════════════════════════════════════════════════

/**
 * Dimensão CONTEÚDO de uma regra — o que pertence à MAV e é imutável no tenant.
 * Tudo que NÃO está aqui (enabled/notify/cooldownMinutes) é **estado
 * operacional do cliente** e o sync preserva.
 *
 * `suppressionKeyFields` é CONTEÚDO: a chave decide QUEM é avisado (um aviso por
 * ator, por objeto, ou um só para a regra inteira), e isso é semântica da
 * detecção, não preferência operacional. Quem quiser desligá-la no seu tenant
 * usa o override do vínculo, que é estado do cliente.
 *
 * FONTE ÚNICA: o guard do service, o diff do sync e o teste leem desta lista.
 * Campo novo entra aqui **ou** vira estado do cliente — nunca fica implícito.
 */
const CONTENT_FIELDS = ['field', 'operator', 'value', 'criticality', 'definition', 'connectorType', 'suppressionKeyFields'];

/**
 * `value` do catálogo pode ser array (IN_LIST) e `definition` pode ser objeto
 * (árvore ADR-0033) — no banco ambos são sempre string.
 */
function normalizeValue(value) {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value) || typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Afinidade de conector EFETIVA de uma regra de catálogo: a da regra manda; sem
 * ela, o cabeçalho do pack é o default. Aparada — valor com espaço de borda
 * deixa de casar por igualdade em todo consumidor (o filtro do classificador, o
 * diff daqui, a guarda de vínculo do service) e a regra fica muda sem erro.
 *
 * PONTO ÚNICO: install, sync e diff leem daqui. Duas implementações da mesma
 * resolução divergiriam, e a divergência apareceria como sync que "atualiza" as
 * mesmas regras a cada tick.
 *
 * @param {object} rule  regra do catálogo (ou linha do banco, sem `pack`)
 * @param {object} [pack] pack do catálogo, quando o default do cabeçalho vale
 * @returns {string|null}
 */
function effectiveConnectorType(rule, pack = null) {
  const bruto = rule?.connectorType ?? pack?.connectorType ?? null;
  if (bruto === null || bruto === undefined) return null;
  return String(bruto).trim() || null;
}

/**
 * Consistência do catálogo INTEIRO — o que `assertValid` não enxerga, porque
 * olha um pack por vez (a forma de `twinOf` e o "outro pack" ficam lá):
 * `replacedBy` do descontinuado existe e é um pack vivo, e toda gêmea
 * (`twinOf`) resolve para uma regra-casa que existe, não é gêmea, tem a mesma
 * `ruleKey`, vive num pack vivo (quando a gêmea é viva) e tem a mesma condição
 * nos dois modos (`definition`, ou `field`/`operator`/`value` na v1) e o mesmo
 * `connectorType` efetivo. Lança `content_pack_invalid` nomeando pack/regra;
 * roda dentro de catalog() antes de memoizar.
 *
 * @param {Array<object>} packs  catálogo lido (todos os packs)
 */
function assertCatalogConsistent(packs) {
  const byId = new Map(packs.map((p) => [p.packId, p]));
  for (const p of packs) {
    for (const id of p.deprecated?.replacedBy ?? []) {
      if (!byId.has(id)) throw invalidPack(`${p.packId}: replacedBy '${id}' não existe no catálogo`);
      // O 409 manda instalar `replacedBy`: apontar outro descontinuado seria
      // mandar o cliente para uma segunda recusa.
      if (byId.get(id).deprecated) throw invalidPack(`${p.packId}: replacedBy '${id}' é descontinuado`);
    }
    for (const r of p.rules ?? []) {
      if (!r.twinOf) continue;
      const [homeId, homeKey] = String(r.twinOf).split('/');
      const homePack = byId.get(homeId);
      const home = homePack?.rules?.find((h) => h.ruleKey === homeKey);
      if (!home) throw invalidPack(`${p.packId}/${r.ruleKey}: twinOf '${r.twinOf}' não existe`);
      if (home.twinOf) throw invalidPack(`${p.packId}/${r.ruleKey}: gêmea de gêmea`);
      // A gêmea conta pela chave (achados, co-disparos, texto por pack): chave
      // diferente seria outra regra com a condição da casa.
      if (r.ruleKey !== homeKey) throw invalidPack(`${p.packId}/${r.ruleKey}: ruleKey difere da casa '${r.twinOf}'`);
      // Casa descontinuada é desligada pelo sync; a gêmea viva seguiria
      // detectando sobre um arquivo congelado.
      if (!p.deprecated && homePack.deprecated) {
        throw invalidPack(`${p.packId}/${r.ruleKey}: casa '${r.twinOf}' em pack descontinuado`);
      }
      // PARIDADE DA CONDIÇÃO nos dois modos da ADR-0033: só `definition`
      // aceitaria gêmea v1 com outro `value` (as duas ausentes normalizam a null).
      const divergente = ['field', 'operator', 'value', 'definition']
        .find((f) => normalizeValue(r[f]) !== normalizeValue(home[f]));
      if (divergente) {
        throw invalidPack(`${p.packId}/${r.ruleKey}: ${divergente} diverge da casa '${r.twinOf}'`);
      }
      // PARIDADE DO TIPO: os dois públicos precisam avaliar a MESMA fonte.
      if (effectiveConnectorType(r, p) !== effectiveConnectorType(home, homePack)) {
        throw invalidPack(`${p.packId}/${r.ruleKey}: connectorType diverge da casa '${r.twinOf}'`);
      }
    }
  }
}

/**
 * Extrai só a dimensão conteúdo, normalizada para comparação/escrita.
 *
 * @param {object} rule   regra do catálogo, ou a linha instalada
 * @param {object} [pack] pack do catálogo — só para resolver o default de
 *                        `connectorType` do lado do CATÁLOGO. A linha do banco
 *                        já carrega o valor efetivo e não recebe pack.
 */
function contentOf(rule, pack = null) {
  const out = {};
  for (const f of CONTENT_FIELDS) {
    if (f === 'connectorType') {
      // SEMPRE presente, nunca `continue`: é assim que o diff enxerga a regra
      // que herda o cabeçalho do pack. Omitir a chave quando a regra não a
      // declara faria o sync jamais convergir o campo — a regra instalada
      // ficaria sem tipo para sempre, e o filtro do motor a avaliaria em toda
      // fonte (silenciosamente errado, nunca visível).
      out[f] = effectiveConnectorType(rule, pack);
      continue;
    }
    if (rule[f] === undefined) continue;
    // `value`, `definition` e `suppressionKeyFields` podem vir como array/objeto
    // do catálogo e são sempre string no banco — normalizar aqui é o que faz o
    // diff comparar as duas pontas na mesma forma.
    out[f] = (f === 'value' || f === 'definition' || f === 'suppressionKeyFields')
      ? normalizeValue(rule[f])
      : rule[f];
  }
  return out;
}

/**
 * Compara o pack do catálogo com as regras instaladas e devolve o PLANO de
 * sincronização (ADR-0022 regra 4). Função PURA — sem banco, sem cds: o teste
 * cobre a decisão inteira sem subir nada.
 *
 * Casamento por `ruleKey` (identidade estável — P5): `name` é rótulo livre, e
 * casar por ele faria todo rename no catálogo virar remove+create, resetando o
 * estado do cliente. Instalada SEM chave (anterior ao campo) casa por `name`
 * UMA vez e o plano devolve `toKey` — a migração é gravada na primeira passada
 * e da segunda em diante o casamento é sempre por chave.
 *
 * Regras `origin: USER` (cópias do cliente) **nunca** entram no plano — nem
 * para atualizar, nem para desativar; pack inteiro `origin: USER` devolve plano
 * vazio (o sync não alcança conteúdo do cliente, ADR-0022).
 *
 * Pack descontinuado: tudo que está instalado sai de cena (desativado, vínculo
 * removido pelo aplicador), nada é criado nem atualizado.
 *
 * @param {object} catalogPack        pack do catálogo (versão nova)
 * @param {Array<object>} installed   regras do tenant já vinculadas ao pack
 * @param {object} [installedPack]    linha de `ContentPacks` do tenant (origin)
 * @returns {{toUpdate: Array, toCreate: Array, toDeactivate: Array, toKey: Array}}
 */
function syncPlan(catalogPack, installed = [], installedPack = null) {
  assertValid(catalogPack);
  if (installedPack && installedPack.origin === 'USER') {
    return { toUpdate: [], toCreate: [], toDeactivate: [], toKey: [] };
  }
  if (catalogPack.deprecated) {
    // Tudo que está instalado deste pack sai de cena — inclusive o que o cliente
    // já desligou, porque o VÍNCULO dele também sai (o snapshot não lê
    // Rules.enabled) e desativar de novo é no-op. Desativar, nunca deletar:
    // achados históricos apontam para estas regras. Sem toCreate/toUpdate/toKey.
    const gone = installed.filter((r) => r.origin === 'PACK').map((r) => ({ ID: r.ID, name: r.name }));
    return { toUpdate: [], toCreate: [], toDeactivate: gone, toKey: [] };
  }

  const managed = installed.filter((r) => r.origin === 'PACK');
  const byKey = new Map(managed.filter((r) => r.ruleKey).map((r) => [r.ruleKey, r]));
  // Só as SEM chave entram no índice por nome: com chave gravada, o nome deixa
  // de ser critério (é justamente o que permite renomear sem perder o estado).
  const byName = new Map(managed.filter((r) => !r.ruleKey).map((r) => [r.name, r]));
  // Legado sem `ruleKey`: casa por QUALQUER texto conhecido do catálogo — o
  // gravado pode ser en (canônico, ADR-0032) ou pt (tenant do ADR-0031).

  const toUpdate = [];
  const toCreate = [];
  const toKey = [];
  const matched = new Set();

  for (const wanted of catalogPack.rules) {
    let current = byKey.get(wanted.ruleKey);
    if (!current) {
      const legacy = knownTexts(wanted.name).map((t) => byName.get(t)).find(Boolean);
      if (legacy) {
        current = legacy;
        toKey.push({ ID: legacy.ID, ruleKey: wanted.ruleKey });
      }
    }
    if (!current) {
      toCreate.push(wanted);
      continue;
    }
    matched.add(current.ID);
    // O pack entra para resolver o default do cabeçalho (`effectiveConnectorType`).
    // Sem ele, toda regra que herda o tipo do cabeçalho apareceria como "sem
    // tipo" no lado do catálogo e o diff nunca convergiria o campo.
    const next = contentOf(wanted, catalogPack);
    // Só entra no plano o que MUDOU de fato — sync sem diff republicaria
    // versão idêntica a cada tick, poluindo a trilha de auditoria.
    const changed = Object.keys(next).some((f) => String(current[f] ?? '') !== String(next[f] ?? ''));
    if (changed) toUpdate.push({ ID: current.ID, name: current.name, content: next, before: contentOf(current) });
  }

  // Saiu do catálogo = não casou nem por chave nem por nome.
  const toDeactivate = managed
    .filter((r) => !matched.has(r.ID) && r.enabled !== false)
    .map((r) => ({ ID: r.ID, name: r.name }));

  return { toUpdate, toCreate, toDeactivate, toKey };
}

/**
 * Ordem editorial das regras no arquivo do pack, indexada por `ruleKey`.
 *
 * É ela que vira o `sortOrder` do vínculo na matriz gerenciada (ADR-0024): a
 * ordem do catálogo é decisão da MAV — com `firstMatchWins`, é ela que decide
 * QUEM vence. Casar por `ruleKey` (e não por posição do array instalado) é o
 * mesmo motivo do `syncPlan`: a identidade estável sobrevive a rename.
 *
 * Pack sem `rules` (a linha de `ContentPacks`, que não carrega o catálogo)
 * devolve mapa VAZIO — o chamador cai na ordem alfabética por `ruleKey`.
 *
 * @param {object} pack  pack do catálogo (ou qualquer objeto com `rules`)
 * @returns {Map<string, number>} ruleKey → índice no catálogo
 */
function catalogOrder(pack) {
  const out = new Map();
  if (!Array.isArray(pack?.rules)) return out;
  pack.rules.forEach((rule, i) => {
    if (rule?.ruleKey) out.set(rule.ruleKey, i);
  });
  return out;
}

/** Só para teste: descarta o cache de leitura. */
function _resetCache() {
  cache = null;
}

/** Só para teste: troca o diretório do catálogo (`null` restaura o default) e descarta o cache. */
function _setPacksDir(dir) {
  packsDir = dir || PACKS_DIR;
  cache = null;
}

/**
 * Índice de texto localizado do catálogo — o insumo do swap na LEITURA
 * ([ADR-0032], decisão 4).
 *
 * Chaveado por `rule:<packId>/<ruleKey>` para as regras — a identidade de texto
 * é o par (pack, ruleKey), porque a chave se repete entre packs —, mais uma
 * entrada `pack:<packId>` para o texto do próprio pack e uma entrada
 * `matrix:<texto>` **por idioma conhecido** para a matriz gerenciada, que não
 * tem FK de pack: o casamento dela é pelo texto gravado, e o gravado pode ser
 * o canônico (en) ou o legado (pt, dos tenants do ADR-0031).
 *
 * O valor mantém a forma bruta do catálogo (`{pt,en}` ou string): quem serve
 * decide o locale com `pickText`, e quem compara usa `knownTexts`. Devolver o
 * texto já resolvido aqui esconderia do chamador a informação de que existem
 * outros idiomas disponíveis — e é justamente essa informação que sustenta a
 * condição do swap.
 *
 * @returns {Map<string, {name?: any, description?: any}>}
 */
function localizedTextIndex() {
  const idx = new Map();
  for (const pack of catalog()) {
    idx.set(`pack:${pack.packId}`, { name: pack.name, description: pack.description });
    // A matriz gerenciada não tem FK de pack: o índice registra TODOS os
    // textos conhecidos do nome, para casar tanto o canônico quanto o legado.
    for (const t of knownTexts(pack.name)) idx.set(`matrix:${t}`, { name: pack.name, description: pack.description });
    for (const rule of pack.rules || []) {
      // A identidade de texto é (pack, ruleKey): a chave se repete entre packs por
      // desenho (re-alojada × corpus, gêmea × casa, nova × baseline) e com chave
      // nua o último pack na ordem sobrescrevia o texto dos outros.
      if (rule.ruleKey) idx.set(`rule:${pack.packId}/${rule.ruleKey}`, { name: rule.name, description: rule.description });
    }
  }
  return idx;
}

module.exports = {
  PACKS_DIR, catalog, byId, assertValid, _resetCache, _setPacksDir,
  CONTENT_FIELDS, contentOf, normalizeValue, syncPlan, catalogOrder, effectiveConnectorType,
  canonicalText, knownTexts, localizedTextIndex,
};
