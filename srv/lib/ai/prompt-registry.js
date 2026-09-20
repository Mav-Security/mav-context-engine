'use strict';

/**
 * prompt-registry.js — templates de prompt VERSIONADOS como artefato do
 * repositório (master §11.1: "Prompt Registry — templates versionados, id
 * imutável; concatenação livre em runtime é proibida").
 *
 * O par (id, versão) é IMUTÁVEL: mudar o texto de um prompt publicado é criar
 * `v2`, nunca editar o `v1`. Isso não é burocracia — o `promptVersion` é chave
 * do cache e do trace (`AiTraces`): editar o v1 no lugar faria explicações
 * antigas serem servidas como se tivessem nascido do texto novo, e o trace
 * mentiria sobre como o texto foi produzido.
 *
 * Formato do arquivo (`srv/ai/prompts/<id>.<versão>.md`): frontmatter YAML
 * simples + seções `# system` e `# user`. O parse é deliberadamente burro
 * (split por cabeçalho, sem dependência de YAML): o arquivo é artefato nosso,
 * versionado, não entrada de usuário.
 */

const fs = require('node:fs');
const path = require('node:path');

const PROMPTS_DIR = path.join(__dirname, '..', '..', 'ai', 'prompts');

/** Cache de leitura por (id, versão) — arquivo é imutável, lê-se uma vez. */
const cache = new Map();

/**
 * Carrega o template. Id/versão desconhecidos FALHAM ALTO: um default
 * silencioso mandaria um prompt errado ao modelo e gravaria um trace que
 * atribui o texto ao prompt que não o produziu.
 *
 * @returns {{ id, version, system, user, raw }}
 */
function load(id, version) {
  const chave = `${id}::${version}`;
  if (cache.has(chave)) return cache.get(chave);

  if (!id || !version || /[^a-z0-9._-]/i.test(id) || /[^a-z0-9]/i.test(version)) {
    throw new Error(`[prompt-registry] id/versão inválidos: ${JSON.stringify({ id, version })}`);
  }
  const arquivo = path.join(PROMPTS_DIR, `${id}.${version}.md`);
  let raw;
  try {
    // Fim de linha normalizado: o template chega com CRLF num checkout Windows
    // (`core.autocrlf=true`) e o prompt renderizado passa a carregar `\r` — a
    // moldura `CONTEXT:\n\nINHERITED CONTEXT:` deixa de casar e o modelo recebe
    // bytes que ninguém escreveu. O conteúdo do prompt é o mesmo nos dois
    // checkouts; o hash do contexto também tem de ser (medido em 2026-09-19).
    raw = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    throw new Error(`[prompt-registry] template inexistente: ${id}.${version} (${arquivo})`);
  }

  const corpo = raw.replace(/^---[\s\S]*?\n---\n/, '');   // descarta o frontmatter
  const sys = corpo.match(/^#\s*system\s*$([\s\S]*?)(?=^#\s*user\s*$)/m);
  const usr = corpo.match(/^#\s*user\s*$([\s\S]*)$/m);
  if (!sys || !usr) {
    throw new Error(`[prompt-registry] ${id}.${version} sem as seções '# system' e '# user'`);
  }
  const tpl = Object.freeze({
    id, version,
    system: sys[1].trim(),
    user: usr[1].trim(),
    raw,
  });
  cache.set(chave, tpl);
  return tpl;
}

/**
 * Substitui `{nome}` pelos valores. Sem eval, sem expressão: placeholder
 * desconhecido no template fica LITERAL (e o teste de template o pega), e
 * valor não usado é ignorado.
 */
function render(texto, valores = {}) {
  return String(texto).replace(/\{(\w+)\}/g, (m, k) =>
    (Object.prototype.hasOwnProperty.call(valores, k) ? String(valores[k]) : m));
}

/** Hook de teste: esquece o cache de leitura. */
function _clearCache() { cache.clear(); }

module.exports = { load, render,};
