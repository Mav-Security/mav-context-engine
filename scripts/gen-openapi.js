#!/usr/bin/env node
'use strict';

/**
 * gen-openapi.js — gera UM contrato OpenAPI POR SERVIÇO a partir do CDS, com
 * o mesmo regime do `gen-index.js`: o arquivo é GERADO e versionado, e o lint
 * recusa artefato defasado (`--check`).
 *
 * O corpus é todo `srv/*.cds` que declare um `service`. Enquanto era um
 * arquivo só (`ai-service.cds`), acrescentar um elemento a uma entidade de
 * `srv/service.cds` passava verde — medido na mutação `M-A-12d` em 2026-09-13,
 * no repositório vivo: `--check` saiu 0 com a entidade `Systems` alterada. O
 * contrato do serviço principal simplesmente não existia.
 *
 * POR QUE UM CONTRATO PUBLICADO JÁ NA IA-F1: a granularidade do OpenAPI é
 * "uma skill por action" (master §11.6), e é este arquivo que os canais de
 * agente da IA-F7 (A2A/BYOA, Joule Studio) consomem. Publicá-lo agora custa um
 * script; publicá-lo depois custaria reescrever o serviço para caber no canal
 * — que é exatamente a inversão que o ADR-0037 proíbe (motor antes de canal).
 *
 * `x-sap-` e os metadados de descrição saem do próprio CDS; o que este script
 * garante é DETERMINISMO (mesma entrada ⇒ mesmo byte), porque o lint compara
 * byte a byte.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const RAIZ = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(__dirname, '..'));
const PASTA_CDS = path.join(RAIZ, 'srv');
const PASTA_ALVO = path.join(RAIZ, 'docs', 'api', 'openapi');

/**
 * Nome do artefato por serviço.
 *
 * `ai-service.cds` mantém `ai-assist.v1.json`: o arquivo é PUBLICADO e
 * consumido pelos canais de agente (A2A/BYOA) — renomeá-lo quebraria quem já
 * o aponta. Serviço sem entrada aqui deriva o nome do próprio arquivo.
 */
const NOME_PUBLICADO = { "ai-service": "ai-assist", "service": "main" };

/** Ordena chaves recursivamente — sem isso, a ordem do compilador vira ruído. */
/** Piso anti-vacuidade: contrato com menos caminhos que isto é CDS não lido. */
const PISO_PATHS = 5;

/** Piso anti-vacuidade do corpus: `srv/` sem serviço é varredura quebrada. */
const PISO_SERVICOS = 2;

/**
 * O gerador prova que MORDE antes de comparar (contrato de guarda §4.3).
 *
 * Positivo: dois contratos com elementos diferentes têm formas canônicas
 * diferentes — se `canonical` achatasse, o `--check` diria "em dia" para um
 * contrato defasado. Negativo: a MESMA estrutura com as chaves em outra
 * ordem é igual, porque ordem de chave em JSON não é mudança de contrato.
 */
function selfTest() {
  let falhas = 0;
  const a = canonical({ paths: { '/x': { get: {} } } });
  const b = canonical({ paths: { '/x': { get: {}, post: {} } } });
  if (JSON.stringify(a) === JSON.stringify(b)) {
    falhas += 1;
    process.stderr.write('FAIL  self-test: canonical achatou dois contratos DIFERENTES — o --check aprovaria um contrato defasado\n');
  }
  const c1 = canonical({ b: 1, a: 2 });
  const c2 = canonical({ a: 2, b: 1 });
  if (JSON.stringify(c1) !== JSON.stringify(c2)) {
    falhas += 1;
    process.stderr.write('FAIL  self-test: canonical passou a distinguir ORDEM de chave — o --check reprovaria contrato em dia\n');
  }
  if (falhas) {
    process.stderr.write('[gen-openapi] self-test FALHOU — ' + falhas + ' caso(s).\n');
    return false;
  }
  console.log('[gen-openapi] self-test OK — 1 mutação detectada, 1 controle negativo limpo');
  return true;
}

function canonical(v) {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) out[k] = canonical(v[k]);
    return out;
  }
  return v;
}

/**
 * Compila pelo CLI do **cds-dk**, e não pela API — três fatos MEDIDOS em
 * 2026-09-03 que juntos fecham o caminho:
 *   • `cds.compile.to.openapi` não existe no runtime instalado (`compile.to`
 *     expõe só `json`): o alvo `openapi` é plugin do cds-dk;
 *   • `@sap/cds` local não publica bin `cds` (só `cds-deploy`/`cds-serve`), e
 *     `node_modules/.bin/cds` é shell script — `node` sobre ele dá SyntaxError;
 *   • `execFileSync('npx.cmd', …)` falha no Windows deste projeto.
 * Resta o entry JS do cds-dk, resolvido dinamicamente (o caminho global varia
 * por máquina; sem ele o script diz o que instalar em vez de quebrar torto).
 */
function cdsDkEntry() {
  const candidatos = [
    path.join(RAIZ, 'node_modules', '@sap', 'cds-dk', 'bin', 'cds.js'),
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@sap', 'cds-dk', 'bin', 'cds.js'),
    path.join(process.env.HOME || '', '.npm-global', 'lib', 'node_modules', '@sap', 'cds-dk', 'bin', 'cds.js'),
    '/usr/local/lib/node_modules/@sap/cds-dk/bin/cds.js',
  ];
  const achado = candidatos.find((c) => c && fs.existsSync(c));
  if (!achado) {
    throw new Error('[gen-openapi] cds-dk não encontrado — instale com `npm i -g @sap/cds-dk` '
      + `(procurado em: ${candidatos.filter(Boolean).join(' | ')})`);
  }
  return achado;
}

/** Os `.cds` de `srv/` que declaram um serviço — um contrato para cada. */
function servicos() {
  const out = [];
  for (const nome of fs.readdirSync(PASTA_CDS).sort()) {
    if (!nome.endsWith('.cds')) { continue; }
    const fonte = path.join(PASTA_CDS, nome);
    if (!/^\s*(@[^\n]*\n\s*)*service\s+\w+/m.test(fs.readFileSync(fonte, 'utf8'))) { continue; }
    const base = nome.replace(/\.cds$/, '');
    out.push({
      base,
      fonte,
      alvo: path.join(PASTA_ALVO, `${NOME_PUBLICADO[base] || base}.v1.json`),
    });
  }
  return out;
}

function gerar(fonte) {
  const bruto = execFileSync(process.execPath, [cdsDkEntry(), 'compile', fonte, '--to', 'openapi'], {
    cwd: RAIZ, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  const doc = canonical(JSON.parse(bruto));
  return `${JSON.stringify(doc, null, 2)}\n`;
}

// O self-test vem ANTES de qualquer compilação: gerador que não se prova não
// decide se um contrato publicado está defasado.
if (!selfTest()) { process.exit(1); }

const alvos = servicos();

// Piso anti-vacuidade do CORPUS: zero serviço é varredura quebrada, e o
// `--check` sairia 0 sem comparar nada.
if (alvos.length < PISO_SERVICOS) {
  console.error('[gen-openapi] FAIL — só ' + alvos.length + ' serviço(s) em srv/*.cds, piso ' + PISO_SERVICOS +
    ': a varredura perdeu o corpus e um OK aqui seria lido como prova.');
  process.exit(1);
}

const check = process.argv.includes('--check');
let defasados = 0;

for (const servico of alvos) {
  const conteudo = gerar(servico.fonte);

  // Piso anti-vacuidade do CONTRATO: contrato sem caminhos é CDS não lido — e
  // um arquivo vazio gravado por engano passaria no `--check` da execução seguinte.
  const caminhos = Object.keys(JSON.parse(conteudo).paths || {}).length;
  if (caminhos < PISO_PATHS) {
    console.error('[gen-openapi] FAIL — o contrato de ' + servico.base + ' saiu com ' + caminhos +
      ' caminho(s), piso ' + PISO_PATHS + ': o CDS não foi lido (compilador ausente, caminho mudado),' +
      ' e gravar isto apagaria o contrato publicado.');
    process.exit(1);
  }

  if (check) {
    const atual = fs.existsSync(servico.alvo) ? fs.readFileSync(servico.alvo, 'utf8') : null;
    if (atual !== conteudo) {
      defasados += 1;
      console.error('[gen-openapi] FAIL — ' + path.relative(RAIZ, servico.alvo).split(path.sep).join('/') +
        ' está defasado em relação a srv/' + servico.base + '.cds. Rode `npm run gen:openapi` e inclua o arquivo na mudança.');
    }
  } else {
    fs.mkdirSync(PASTA_ALVO, { recursive: true });
    fs.writeFileSync(servico.alvo, conteudo);
    console.log('[gen-openapi] ' + path.relative(RAIZ, servico.alvo).split(path.sep).join('/') +
      ' gravado (' + conteudo.length + ' bytes).');
  }
}

if (check) {
  if (defasados) { process.exit(1); }
  console.log('[gen-openapi] OK — ' + alvos.length + ' contrato(s) OpenAPI em dia com o CDS.');
}
