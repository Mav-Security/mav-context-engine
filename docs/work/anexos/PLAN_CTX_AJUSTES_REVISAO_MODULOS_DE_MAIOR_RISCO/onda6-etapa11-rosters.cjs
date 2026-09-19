#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../../..');
const REVISAO = path.join(ROOT, 'docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md');
const PLAN = path.join(ROOT, 'docs/work/done/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md');
const CONSOLIDADA = path.join(ROOT, 'docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md');
const PENDENTES = path.join(ROOT, 'docs/debt/DIVIDAS_PENDENTES.md');
const REPRESADAS = path.join(ROOT, 'docs/debt/DIVIDAS_REPRESADAS.md');
const ROSTER_NORMAS = path.join(__dirname, 'onda6-normas-roster.json');
const ROSTER_DECLARACOES = path.join(__dirname, 'onda6-declaracoes-roster.json');
const SAIDA = path.join(__dirname, 'onda6-etapa11-rosters.json');

function ler(p) { return fs.readFileSync(p, 'utf8'); }
function ids(txt) { return [...txt.matchAll(/\b[AB]\d+\b/g)].map((m) => m[0]); }
function conjunto(xs) { return new Set(xs); }
function ordenar(xs) {
  return [...xs].sort((a, b) => a[0].localeCompare(b[0]) || Number(a.slice(1)) - Number(b.slice(1)));
}
function diferenca(a, b) { return ordenar([...a].filter((x) => !b.has(x))); }
function iguais(nome, esperado, obtido, extrasAceitos = new Set()) {
  const faltantes = diferenca(esperado, obtido);
  const extras = diferenca(obtido, esperado);
  const extrasInesperados = extras.filter((x) => !extrasAceitos.has(x));
  if (faltantes.length || extrasInesperados.length) {
    throw new Error(`${nome}: faltantes=[${faltantes}] extras inesperados=[${extrasInesperados}]`);
  }
  return { esperado: esperado.size, obtido: obtido.size, faltantes, extras, extrasContextuais: ordenar(extrasAceitos) };
}
function linhaDestino(revisao, destino) {
  const linha = revisao.split(/\r?\n/).find((l) => l.startsWith(`| ${destino} |`));
  if (!linha) throw new Error(`linha de destino ausente: ${destino}`);
  return conjunto(ids(linha.split('|')[2]));
}
function trecho(txt, inicio, fim) {
  const a = txt.indexOf(inicio);
  const b = txt.indexOf(fim, a + inicio.length);
  if (a < 0 || b < 0) throw new Error(`trecho ausente: ${inicio} ... ${fim}`);
  return txt.slice(a, b);
}
function idCabecalho(bloco) {
  const m = bloco.match(/^### .*?\b(DT-[A-Za-z0-9_-]+?)(?=\s|—|$)/m);
  return m && m[1].replace(/-$/, '');
}
function idsDeView(txt) {
  return [...txt.matchAll(/^\| (DT-[^ |]+) /gm)].map((m) => m[1]);
}

const revisao = ler(REVISAO);
const plan = ler(PLAN);
const consolidada = ler(CONSOLIDADA);
const pendentes = ler(PENDENTES);
const represadas = ler(REPRESADAS);

const esperados = {
  correcao: linhaDestino(revisao, 'Correção num PROMPT'),
  guarda: linhaDestino(revisao, 'Guarda executável'),
  norma: linhaDestino(revisao, 'Endurecimento de norma'),
  declaracao: linhaDestino(revisao, 'Aceito e declarado'),
  dt: linhaDestino(revisao, 'DT'),
};

// Correções: a tabela-resumo do backend enumera 43 A*; o shell enumera 49
// headings S* e duas entregas concorrentes declaradas sem nova tarefa (B9/B15).
const secaoCorrecao = trecho(plan, '### 4.1 Implementação — backend', '### 4.3 Guardas executáveis');
const tabelaBackend = trecho(secaoCorrecao, '| Item | Sede no estado final | Sonda |', '\n---');
const correcoesBackend = ids(tabelaBackend).filter((id) => id.startsWith('A'));
const correcoesShell = [...secaoCorrecao.matchAll(/^\*\*S\d+ .*$/gm)]
  .flatMap((m) => [...m[0].matchAll(/\[(B\d+)\]/g)].map((x) => x[1]));
const concorrentes = [...secaoCorrecao.matchAll(/^- \[(B(?:9|15))\]\([^\n]+corrigido por /gm)].map((m) => m[1]);
const obtidoCorrecao = conjunto([...correcoesBackend, ...correcoesShell, ...concorrentes]);

// Guardas: todos os ids ligados à revisão dentro da seção são conferidos. A34
// é a única referência contextual: explica a coluna sem leitor que motivou a
// regra (d), sem transformar o achado de destino DT em guarda executável.
const secaoGuarda = trecho(plan, '### 4.3 Guardas executáveis', '### 4.4 Endurecimento de norma');
const obtidoGuarda = conjunto([...secaoGuarda.matchAll(/\[([AB]\d+)\]\((?:done\/)?PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO\.md#4-achados\)/g)].map((m) => m[1]));
if (!/AiConsumptionCounters\.operationGroup[^\n]+\[A34\]/.test(secaoGuarda)) {
  throw new Error('A34 deixou de ser uma referência contextual explícita na seção de guardas');
}

const normas = JSON.parse(ler(ROSTER_NORMAS));
const declaracoes = JSON.parse(ler(ROSTER_DECLARACOES));
const obtidoNorma = conjunto(normas.map((n) => n.origem));
const obtidoDeclaracao = conjunto(declaracoes.map((d) => d.id));
if (normas.some((n) => n.estado !== 'concluído')) throw new Error('roster de normas contém estado não concluído');
if (declaracoes.some((d) => d.estado !== 'concluído')) throw new Error('roster de declarações contém estado não concluído');

const blocos = consolidada.split(/(?=^### )/m).filter((b) => /^### /m.test(b));
const porFinding = new Map();
for (const bloco of blocos) {
  const origem = bloco.split(/\r?\n/).find((l) => l.startsWith('- **Origem:**')) || '';
  const dt = idCabecalho(bloco);
  for (const id of esperados.dt) {
    if (new RegExp(`\\b${id}\\b`).test(origem)) {
      if (!porFinding.has(id)) porFinding.set(id, new Set());
      porFinding.get(id).add(dt);
    }
  }
}
const semOrigem = ordenar([...esperados.dt].filter((id) => !porFinding.has(id)));
if (semOrigem.length) throw new Error(`fronteira sem vínculo estrito em Origem: ${semOrigem.join(', ')}`);

const secao26 = consolidada.slice(consolidada.indexOf('## §26'));
const dtsSecao26 = conjunto(secao26.split(/(?=^### )/m).map(idCabecalho).filter(Boolean));
const findingsNovos = conjunto([...porFinding].filter(([, dts]) => [...dts].some((dt) => dtsSecao26.has(dt))).map(([id]) => id));
const findingsRedimensionados = conjunto([...esperados.dt].filter((id) => !findingsNovos.has(id)));
const blocosRedimensionados = conjunto([...findingsRedimensionados].flatMap((id) => [...porFinding.get(id)]));

const cabecalhos = blocos.map(idCabecalho).filter(Boolean);
const viewsPendentes = idsDeView(pendentes);
const viewsRepresadas = idsDeView(represadas);
const views = [...viewsPendentes, ...viewsRepresadas];
const cabecalhosDuplicados = ordenar([...new Set(cabecalhos.filter((id, i, a) => a.indexOf(id) !== i))]);
const viewsDuplicadas = ordenar([...new Set(views.filter((id, i, a) => a.indexOf(id) !== i))]);
const semView = ordenar(cabecalhos.filter((id) => !views.includes(id)));
const viewSemCabecalho = ordenar(views.filter((id) => !cabecalhos.includes(id)));
if (cabecalhosDuplicados.length || viewsDuplicadas.length || semView.length || viewSemCabecalho.length) {
  throw new Error(`registries divergentes: headersDup=${cabecalhosDuplicados} viewsDup=${viewsDuplicadas} semView=${semView} viewSemHeader=${viewSemCabecalho}`);
}
if (findingsNovos.size !== 15 || findingsRedimensionados.size !== 39 || blocosRedimensionados.size !== 23) {
  throw new Error(`fronteira DT divergente: novos=${findingsNovos.size}, redimensionados=${findingsRedimensionados.size}, blocos=${blocosRedimensionados.size}`);
}

const resultado = {
  geradoEm: new Date().toISOString(),
  conjuntos: {
    correcao: iguais('correção', esperados.correcao, obtidoCorrecao),
    guarda: iguais('guarda', esperados.guarda, obtidoGuarda, new Set(['A34'])),
    norma: iguais('norma', esperados.norma, obtidoNorma),
    declaracao: iguais('declaração', esperados.declaracao, obtidoDeclaracao),
    dt: {
      esperado: esperados.dt.size,
      semOrigem,
      novosNaSecao26: findingsNovos.size,
      redimensionados: findingsRedimensionados.size,
      blocosRedimensionados: blocosRedimensionados.size,
    },
  },
  registries: {
    consolidada: cabecalhos.length,
    pendentes: viewsPendentes.length,
    represadas: viewsRepresadas.length,
    cabecalhosDuplicados,
    viewsDuplicadas,
    semView,
    viewSemCabecalho,
  },
};

fs.writeFileSync(SAIDA, JSON.stringify(resultado, null, 2) + '\n', 'utf8');
console.log(`ETAPA 11: correções ${esperados.correcao.size}/${obtidoCorrecao.size}; guardas ${esperados.guarda.size}/${obtidoGuarda.size - 1} (+A34 contextual); normas ${esperados.norma.size}/${obtidoNorma.size}; declarações ${esperados.declaracao.size}/${obtidoDeclaracao.size}; DT ${esperados.dt.size}/54`);
console.log(`registries atuais: ${cabecalhos.length} canônicas = ${viewsPendentes.length} pendentes + ${viewsRepresadas.length} represadas; conjuntos sem diferenças`);
