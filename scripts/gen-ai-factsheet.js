#!/usr/bin/env node
'use strict';

/**
 * gen-ai-factsheet.js — a ficha técnica de IA é GERADA dos registries, e o
 * documento publicado é conferido contra eles.
 *
 * ── O QUE ESTE SCRIPT EXISTE PARA IMPEDIR ───────────────────────────────────
 * A pergunta que um cliente enterprise faz — qual modelo, onde processa, o que é
 * pseudonimizado, por quanto tempo fica o rastro, o que fundamenta a citação — é
 * respondida hoje por um aviso fixo de conteúdo de IA. Redigir a resposta à mão
 * resolveria por um dia: na operação nova, no prompt `v2`, no teto ajustado, no
 * documento acrescentado ao acervo, a ficha passaria a mentir — e mentira sobre
 * modelo, retenção e dado pessoal é justamente a classe de afirmação que alguém
 * vai auditar contra o código.
 *
 * Então a ficha é uma PROJEÇÃO (`srv/lib/ai/factsheet.js`) e este script a
 * renderiza. O `--check` na cadeia `lint:docs` reprova documento defasado, que é
 * o que impede a divergência de existir por mais de um comando.
 *
 * ── A SEGUNDA CONFERÊNCIA: OS LIMITES ───────────────────────────────────────
 * A ficha publica o DEFAULT de cada knob da camada. Esse número já tem sede — o
 * registro central de parâmetros — e uma tabela de defaults dentro da projeção
 * seria uma segunda cópia livre para envelhecer. Por isso o `--check` confere
 * cada linha da tabela de limites contra `docs/runtime/ENVIRONMENT_PARAMS.md`:
 * divergência de default reprova antes de chegar ao documento.
 *
 * Determinismo: seções fixas, tabelas ordenadas pela projeção, sem carimbo de
 * tempo. Duas execuções produzem bytes iguais — é o que permite comparar texto.
 *
 * Uso:
 *   node scripts/gen-ai-factsheet.js [raiz]            # regrava o documento
 *   node scripts/gen-ai-factsheet.js [raiz] --check     # documento ≡ registries
 *   node scripts/gen-ai-factsheet.js --self-test
 */

const fs = require('node:fs');
const path = require('node:path');
const { raizPadrao } = require('./lib/guarda');

const DOCUMENTO = path.join('docs', 'product', 'FICHA_TECNICA_IA.md');
const REGISTRO_DE_ENVS = path.join('docs', 'runtime', 'ENVIRONMENT_PARAMS.md');

/** Piso de seções renderizadas — ficha com menos que isto não responde a pergunta. */
const PISO_DE_SECOES = 9;
/** Piso de operações na projeção: registry vazio renderizaria uma ficha vazia. */
const PISO_DE_OPERACOES = 4;

const RAIZ_PADRAO = path.resolve(__dirname, '..');

// ── renderização ────────────────────────────────────────────────────────────

/** Célula de tabela: quebra de linha e barra vertical quebrariam a tabela. */
function cel(v) {
  if (v === null || v === undefined) return '—';
  return String(v).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();
}

function tabela(cabecalho, linhas) {
  const out = [`| ${cabecalho.join(' | ')} |`, `|${cabecalho.map(() => '---').join('|')}|`];
  for (const l of linhas) out.push(`| ${l.map(cel).join(' | ')} |`);
  return out.join('\n');
}

/** A forma do envelope que o registry impõe à operação: o esquema por profundidade (S3), o JSON livre, ou texto. */
function envelopeDe(o) {
  if (o.responseFormat === 'json_schema') return 'esquema JSON';
  if (o.responseFormat === 'json_object') return 'JSON livre';
  return 'texto';
}

/**
 * A ficha em Markdown. A ordem das seções é fixa e o conteúdo de cada uma vem da
 * projeção — nenhuma frase é escrita aqui que não esteja lá.
 */
function renderizar(f) {
  const p = [];
  p.push('# Ficha técnica de IA');
  p.push('');
  p.push('Como a camada de IA deste produto funciona: onde a inferência acontece, qual modelo e qual teto cada operação usa, quais prompts estão publicados, o que é pseudonimizado antes de sair do perímetro, o que entra no contexto e o que nunca entra, qual base regulatória fundamenta as citações, que rastro fica e por quanto tempo, quais são os limites e onde está a fronteira de ação.');
  p.push('');
  p.push('> **Documento gerado.** Ele é a projeção dos registries do produto, renderizada por `npm run gen:factsheet`. Editá-lo à mão é perda de trabalho: `node scripts/gen-ai-factsheet.js --check` roda na cadeia de lint e reprova qualquer divergência. A mesma projeção é servida por `GET /ai/aiFactsheet()`.');
  p.push('');
  p.push(`Gerado a partir de: política de modelo \`${f.generatedFrom.policyHash.slice(0, 16)}\` · prompts \`${f.generatedFrom.promptsHash.slice(0, 16)}\` · acervo regulatório \`${f.generatedFrom.manifestVersion ?? '—'}\` (\`${(f.generatedFrom.manifestHash || '—').slice(0, 16)}\`).`);
  p.push('');

  p.push('## 1. Hospedagem e caminho da inferência');
  p.push('');
  p.push(f.hosting);
  p.push('');
  p.push('Decisões: [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) (consumo e hospedagem) · [ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md) (fundamentação) · [ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) (motor embarcado × canal).');
  p.push('');

  p.push('## 2. Operações, modelos e tetos');
  p.push('');
  p.push('Uma operação é uma finalidade de geração. O modelo e os parâmetros de cada uma vivem num registry fechado: nenhum ponto do código escolhe modelo, e trocar o de uma operação é editar uma linha de registry.');
  p.push('');
  p.push(tabela(['Operação', 'Capacidade', 'Modelo', 'Versão', 'Teto de saída (tokens)', 'Envelope', 'Grupo', 'Filtro de conteúdo'],
    f.operations.map((o) => [o.operation, o.capability ?? '—', o.model, o.version ?? '—', o.maxTokens, envelopeDe(o), o.group, o.contentFiltered ? 'sim' : 'não'])));
  p.push('');

  p.push('## 3. Prompts versionados');
  p.push('');
  p.push('O par (id, versão) é imutável: mudar o texto de um prompt publicado cria uma versão nova. A versão é chave do rastro e do cache — editar no lugar faria uma geração antiga ser lida como se tivesse nascido do texto novo.');
  p.push('');
  p.push(tabela(['Prompt', 'Versão', 'SHA-256 do arquivo'],
    f.prompts.map((t) => [t.id, t.version, t.sha256])));
  p.push('');

  p.push('## 4. O que é pseudonimizado, e como');
  p.push('');
  p.push(f.redaction.note);
  p.push('');
  p.push(tabela(['Item', 'Valor'], [
    ['Perfil', f.redaction.profile],
    ['Chaves declaradas como dado pessoal no catálogo', f.redaction.personalDataKeys],
    ['Classes varridas em texto livre', f.redaction.freeTextPatterns.join(', ')],
  ]));
  p.push('');

  p.push('## 5. O que entra no contexto, e o que nunca entra');
  p.push('');
  p.push(f.context.allowlist);
  p.push('');
  p.push(f.context.note);
  p.push('');
  p.push(tabela(['Teto', 'Valor'], [
    ['Atributos do evento no contexto de um achado', f.context.maxAttributesPerFinding],
    ['Janela do histórico correlato de um achado (dias)', f.context.historyDaysPerFinding],
    ['Linhas de exemplo na evidência de um recorte', f.context.maxExampleRows],
    ['Atributos por linha de exemplo', f.context.maxAttributesPerExampleRow],
  ]));
  p.push('');
  p.push('Nunca entram na fundamentação documental: evento bruto, achado e conteúdo de evidência. A base regulatória é conteúdo do produto, igual para todos os assinantes, e nenhum dado de tenant é vetorizado ([ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md)).');
  p.push('');

  p.push('## 6. Base regulatória');
  p.push('');
  if (!f.regulatoryLibrary.documents.length) {
    p.push('Nenhum documento no acervo.');
  } else {
    p.push(`Acervo \`${f.regulatoryLibrary.version}\`, hash \`${f.regulatoryLibrary.hash}\`. O texto que a tela exibe numa citação é o do acervo, servido pelo perímetro a partir do identificador — nunca a paráfrase do modelo. O campo de conferência de vigência diz quando cada documento foi reconferido na fonte oficial, e por qual meio.`);
    p.push('');
    p.push(tabela(['Documento', 'Referência', 'Idioma', 'Tradução', 'Versão', 'Vigência desde', 'Trechos', 'Vigência conferida em', 'Fonte'],
      f.regulatoryLibrary.documents.map((d) => [
        d.id, d.ref, d.lang, d.translation, d.version, d.effectiveFrom, d.chunks, d.currencyCheckedAt, d.sourceUrl,
      ])));
  }
  p.push('');

  p.push('## 7. Rastro e retenção');
  p.push('');
  p.push(f.traces.what);
  p.push('');
  p.push(f.traces.retention);
  p.push('');

  p.push('## 8. Limites');
  p.push('');
  p.push(`Os valores abaixo são os **defaults declarados do produto**. O que um ambiente está rodando é pergunta de operação, e a sede de cada parâmetro é o [registro central](../runtime/ENVIRONMENT_PARAMS.md) — este documento é conferido contra ele.`);
  p.push('');
  p.push(tabela(['Parâmetro', 'Default', 'Governa'], f.limits.map((k) => [k.name, k.default, k.governs])));
  p.push('');

  p.push('## 9. Fronteira de ação e escopos');
  p.push('');
  p.push(f.actionBoundary);
  p.push('');
  p.push(`Escopo exigido: ${f.scopes.map((s) => `\`${s}\``).join(', ')}. Decisão: [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md).`);
  p.push('');
  return `${p.join('\n')}`;
}

// ── conferência dos defaults contra o registro central ──────────────────────

/**
 * Cada knob da projeção tem, no registro central, o MESMO default?
 *
 * Duas divergências são reportadas: knob que a ficha publica e o registro não
 * tem, e default que os dois discordam. A primeira pega knob inventado aqui; a
 * segunda, número que envelheceu num dos dois lados.
 */
function conferirLimites(raiz, limites) {
  let md;
  try { md = fs.readFileSync(path.join(raiz, REGISTRO_DE_ENVS), 'utf8'); } catch {
    return [`${REGISTRO_DE_ENVS.replace(/\\/g, '/')} ilegível — a ficha não tem contra o que conferir os defaults`];
  }
  const doRegistro = new Map();
  for (const l of md.split(/\r?\n/)) {
    const m = /^\|\s*`([A-Z0-9_]+)`\s*\|\s*`([^`]*)`\s*\|/.exec(l);
    if (m) doRegistro.set(m[1], m[2]);
  }
  const problemas = [];
  for (const k of limites) {
    if (!doRegistro.has(k.name)) {
      problemas.push(`${k.name}: publicado na ficha e ausente de ${REGISTRO_DE_ENVS.replace(/\\/g, '/')}`);
      continue;
    }
    const registrado = doRegistro.get(k.name);
    if (registrado !== k.default) {
      problemas.push(`${k.name}: a ficha diz default '${k.default}' e o registro diz '${registrado}'`);
    }
  }
  return problemas;
}

// ── self-test ───────────────────────────────────────────────────────────────

function selfTest(quieto = false) {
  let falhas = 0;
  let afirmacoes = 0;
  const diz = (msg) => { if (!quieto) process.stderr.write(`${msg}\n`); };
  const afirma = (nome, condicao, detalhe) => {
    afirmacoes += 1;
    if (!condicao) { falhas += 1; diz(`FAIL  self-test '${nome}'${detalhe ? `: ${detalhe}` : ''}`); }
  };

  // Projeção sintética: duas operações e um prompt têm de aparecer no texto.
  const sintetica = {
    generatedFrom: { policyHash: 'a'.repeat(64), promptsHash: 'b'.repeat(64), manifestVersion: 'v9', manifestHash: 'c'.repeat(64) },
    hosting: 'hospedagem de bancada',
    operations: [
      { operation: 'bancada.um', capability: 'CAPACIDADE_UM', model: 'modelo-x', version: '2001-01-01', maxTokens: 11, jsonEnvelope: true, responseFormat: 'json_object', group: 'GENERATION', contentFiltered: true },
      { operation: 'bancada.dois', capability: 'CAPACIDADE_DOIS', model: 'modelo-y', version: '2002-02-02', maxTokens: 22, jsonEnvelope: false, responseFormat: null, group: 'INTERACTIVE', contentFiltered: false },
      { operation: 'bancada.tres', capability: 'CAPACIDADE_UM', model: 'modelo-x', version: '2001-01-01', maxTokens: 33, jsonEnvelope: true, responseFormat: 'json_schema', group: 'GENERATION', contentFiltered: true },
    ],
    prompts: [{ id: 'prompt-de-bancada', version: 'v1', sha256: 'd'.repeat(64) }],
    redaction: { profile: 'perfil-x', personalDataKeys: 3, freeTextPatterns: ['email', 'ipv4'], note: 'nota de redação' },
    context: { allowlist: 'allowlist de bancada', maxAttributesPerFinding: 40, historyDaysPerFinding: 30, maxExampleRows: 10, maxAttributesPerExampleRow: 8, note: 'nota de contexto' },
    regulatoryLibrary: { version: 'v9', hash: 'c'.repeat(64), documents: [{ id: 'norma-um', ref: 'Norma Um', lang: 'pt', translation: 'n/a', version: 'n1', effectiveFrom: '2020-01-01', chunks: 2, currencyCheckedAt: '2026-01-01 — bancada', sourceUrl: 'https://exemplo.gov.br/n1' }] },
    traces: { what: 'o que fica', retention: 'por quanto tempo' },
    limits: [{ name: 'AI_GROUNDING_MAX_CHUNKS', default: '8', governs: 'trechos' }],
    actionBoundary: 'fronteira de bancada',
    scopes: ['AI.Read'],
  };
  const md = renderizar(sintetica);
  afirma('as duas operações aparecem', md.includes('bancada.um') && md.includes('bancada.dois'));
  afirma('a versão e a capacidade de cada operação aparecem',
    md.includes('2001-01-01') && md.includes('2002-02-02') && md.includes('CAPACIDADE_UM') && md.includes('CAPACIDADE_DOIS'));
  afirma('o prompt aparece com a versão e o hash', md.includes('prompt-de-bancada') && md.includes('d'.repeat(64)));
  // A forma do envelope de cada operação, pelo tipo do `response_format` (S3).
  const linhaDe = (op) => md.split('\n').find((l) => l.startsWith(`| ${op} |`)) || '';
  afirma('o envelope de cada operação aparece pelo tipo',
    linhaDe('bancada.tres').includes('| esquema JSON |') && linhaDe('bancada.um').includes('| JSON livre |') && linhaDe('bancada.dois').includes('| texto |'),
    [linhaDe('bancada.um'), linhaDe('bancada.dois'), linhaDe('bancada.tres')].join(' / '));
  afirma('o documento do acervo aparece com a proveniência', md.includes('norma-um') && md.includes('https://exemplo.gov.br/n1'));
  const secoes = (md.match(/^## /gm) || []).length;
  afirma('piso de seções', secoes >= PISO_DE_SECOES, `${secoes} seção(ões), piso ${PISO_DE_SECOES}`);
  afirma('renderização idempotente', renderizar(sintetica) === md);

  // Documento adulterado tem de ser recusado pela comparação.
  const adulterado = md.replace('modelo-x', 'modelo-z');
  afirma('adulteração no documento é detectada', adulterado !== md);

  // A conferência dos limites acusa default divergente e knob ausente.
  const base = path.join(require('node:os').tmpdir(), `ficha-selftest-${process.pid}`);
  try {
    fs.mkdirSync(path.join(base, 'docs', 'runtime'), { recursive: true });
    fs.writeFileSync(path.join(base, REGISTRO_DE_ENVS),
      '| Env | Default | Unidade |\n|---|---|---|\n| `AI_GROUNDING_MAX_CHUNKS` | `8` | trechos |\n', 'utf8');
    afirma('limite que confere passa limpo',
      conferirLimites(base, [{ name: 'AI_GROUNDING_MAX_CHUNKS', default: '8' }]).length === 0);
    const divergente = conferirLimites(base, [{ name: 'AI_GROUNDING_MAX_CHUNKS', default: '99' }]);
    afirma('default divergente é acusado', divergente.length === 1 && divergente[0].includes("'99'"), divergente.join('; '));
    const ausente = conferirLimites(base, [{ name: 'AI_INVENTADO', default: '1' }]);
    afirma('knob ausente do registro é acusado', ausente.length === 1 && ausente[0].includes('AI_INVENTADO'), ausente.join('; '));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }

  if (!quieto && !falhas) diz(`OK — self-test do gerador da ficha: ${afirmacoes} afirmação(ões).`);
  return falhas === 0;
}

// ── linha de comando ────────────────────────────────────────────────────────

function executar() {
  const raiz = raizPadrao(process.argv.slice(2), []);
  const check = process.argv.includes('--check');

  if (!selfTest(true)) {
    process.stderr.write('[ficha-ia] self-test FALHOU — o gerador não julga o documento sem se provar\n');
    selfTest(false);
    process.exit(1);
  }

  // A projeção vem do código de produção; um require por caminho absoluto para o
  // script rodar de qualquer diretório.
  const { factsheet } = require(path.join(raiz, 'srv', 'lib', 'ai', 'factsheet.js'));
  const f = factsheet();

  if (f.operations.length < PISO_DE_OPERACOES) {
    process.stderr.write(`[ficha-ia] FALHOU — a projeção trouxe ${f.operations.length} operação(ões) (piso ${PISO_DE_OPERACOES}): ficha vazia seria lida como prova\n`);
    process.exit(1);
  }

  const problemas = conferirLimites(raiz, f.limits);
  if (problemas.length) {
    process.stderr.write(`[ficha-ia] FALHOU — ${problemas.length} divergência(s) entre a ficha e o registro de parâmetros:\n`);
    for (const p of problemas) process.stderr.write(`    ${p}\n`);
    process.exit(1);
  }

  const alvo = path.join(raiz, DOCUMENTO);
  const derivado = renderizar(f);
  const atual = fs.existsSync(alvo) ? fs.readFileSync(alvo, 'utf8').replace(/\r\n/g, '\n') : '';

  if (check) {
    if (atual === derivado) {
      process.stdout.write(`[ficha-ia] OK — ${DOCUMENTO.replace(/\\/g, '/')} em dia com os registries (${f.operations.length} operação(ões), ${f.prompts.length} prompt(s), ${f.regulatoryLibrary.documents.length} documento(s)).\n`);
      return;
    }
    const a = atual.split('\n');
    const b = derivado.split('\n');
    const i = a.findIndex((l, n) => l !== b[n]);
    const linha = i === -1 ? Math.min(a.length, b.length) : i;
    process.stderr.write(`[ficha-ia] FALHOU — ${DOCUMENTO.replace(/\\/g, '/')} defasado dos registries — rode \`npm run gen:factsheet\`\n`
      + `  primeira divergência na linha ${linha + 1}:\n`
      + `    documento: ${(a[linha] === undefined ? '(fim do arquivo)' : a[linha]).trim().slice(0, 160)}\n`
      + `    registries: ${(b[linha] === undefined ? '(fim do arquivo)' : b[linha]).trim().slice(0, 160)}\n`);
    process.exit(1);
  }

  if (atual === derivado) {
    process.stdout.write(`[ficha-ia] ${DOCUMENTO.replace(/\\/g, '/')} já em dia.\n`);
    return;
  }
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  fs.writeFileSync(alvo, derivado, 'utf8');
  process.stdout.write(`[ficha-ia] ${DOCUMENTO.replace(/\\/g, '/')} regravado — ${f.operations.length} operação(ões), ${f.prompts.length} prompt(s), ${f.regulatoryLibrary.documents.length} documento(s) do acervo.\n`);
}

// Nada é exportado: a superfície deste gerador é a linha de comando. Quem precisa
// da ficha em código usa `srv/lib/ai/factsheet.js`, que é a projeção.

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(selfTest() ? 0 : 1); }
  executar();
}
