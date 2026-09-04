#!/usr/bin/env node
'use strict';

/**
 * gen-openapi.js — gera o contrato OpenAPI do `AiAssistService` a partir do
 * CDS, com o mesmo regime do `gen-index.js`: o arquivo é GERADO e versionado,
 * e o lint recusa artefato defasado (`--check`).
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

const RAIZ = path.join(__dirname, '..');
const FONTE = path.join(RAIZ, 'srv', 'ai-service.cds');
const ALVO = path.join(RAIZ, 'docs', 'api', 'openapi', 'ai-assist.v1.json');

/** Ordena chaves recursivamente — sem isso, a ordem do compilador vira ruído. */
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

function gerar() {
  const bruto = execFileSync(process.execPath, [cdsDkEntry(), 'compile', FONTE, '--to', 'openapi'], {
    cwd: RAIZ, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  const doc = canonical(JSON.parse(bruto));
  return `${JSON.stringify(doc, null, 2)}\n`;
}

const conteudo = gerar();
const check = process.argv.includes('--check');

if (check) {
  const atual = fs.existsSync(ALVO) ? fs.readFileSync(ALVO, 'utf8') : null;
  if (atual !== conteudo) {
    console.error('[gen-openapi] FAIL — docs/api/openapi/ai-assist.v1.json está defasado '
      + 'em relação a srv/ai-service.cds. Rode `npm run gen:openapi` e inclua o arquivo na mudança.');
    process.exit(1);
  }
  console.log('[gen-openapi] OK — contrato OpenAPI em dia com o CDS.');
} else {
  fs.mkdirSync(path.dirname(ALVO), { recursive: true });
  fs.writeFileSync(ALVO, conteudo);
  console.log(`[gen-openapi] docs/api/openapi/ai-assist.v1.json gravado (${conteudo.length} bytes).`);
}
