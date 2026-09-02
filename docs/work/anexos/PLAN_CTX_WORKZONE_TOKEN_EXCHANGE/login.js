'use strict';
/**
 * Faz o login OAuth completo (approuter → XSUAA → IAS → callback) e devolve o
 * cookie jar autenticado, para exercitar as URLs de dados como um navegador.
 *
 * Credenciais SÓ de env (CTX_USER / CTX_PASS). Ambiente e usuário de TESTE,
 * uso autorizado pelo operador em 2026-09-01.
 */
const { pedir, navegar, jar } = require('./navegador.js');
const { URL } = require('url');

const desHtml = (s) => String(s || '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
  .replace(/&#x2713;/g, '✓').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** Extrai um <form> e seus campos. */
function lerForm(html, marcador) {
  const ini = marcador ? html.indexOf(marcador) : html.search(/<form[^>]*>/i);
  if (ini < 0) return null;
  const abre = html.lastIndexOf('<form', ini === 0 ? html.length : ini + 1);
  const p = abre >= 0 && abre <= ini ? abre : ini;
  const fim = html.indexOf('</form>', p);
  const bloco = html.slice(p, fim < 0 ? html.length : fim);
  const tag = (bloco.match(/<form[^>]*>/i) || [''])[0];
  const action = desHtml((tag.match(/action=["']([^"']*)["']/i) || [])[1] || '');
  const metodo = ((tag.match(/method=["']([^"']*)["']/i) || [])[1] || 'GET').toUpperCase();
  const campos = {};
  for (const m of bloco.matchAll(/<input[^>]*>/gi)) {
    const nome = (m[0].match(/name=["']([^"']+)["']/) || [])[1];
    if (!nome) continue;
    campos[nome] = desHtml((m[0].match(/value=["']([^"']*)["']/) || [])[1] || '');
  }
  return { action, metodo, campos, tag };
}

const corpoForm = (o) => Object.entries(o)
  .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');

/** Segue formulários auto-submetidos (o retorno do IdP ao SP). */
async function seguirAutoSubmit(resp, saltos = 6) {
  for (let i = 0; i < saltos; i++) {
    const temAuto = /onload\s*=\s*["'][^"']*submit|\.submit\(\)/i.test(resp.corpo);
    const f = temAuto ? lerForm(resp.corpo) : null;
    if (!f || !f.action) break;
    const url = new URL(f.action, resp.url).toString();
    resp = await pedir(f.metodo === 'POST' ? 'POST' : 'GET', url, { corpo: corpoForm(f.campos) });
    // pode encadear 3xx
    let g = 0;
    while (resp.status >= 300 && resp.status < 400 && resp.headers.location && g++ < 8) {
      const prox = new URL(resp.headers.location, resp.url).toString();
      resp = await pedir('GET', prox);
      resp.url = prox;
    }
  }
  return resp;
}

async function logar(urlInicial) {
  const user = process.env.CTX_USER;
  const pass = process.env.CTX_PASS;
  if (!user || !pass) throw new Error('defina CTX_USER e CTX_PASS no ambiente');

  let r = await navegar(urlInicial);
  if (!/logOnForm/.test(r.corpo)) {
    return { resp: r, jaAutenticado: true };
  }
  const f = lerForm(r.corpo, '<form id="logOnForm"');
  if (!f) throw new Error('logOnForm não encontrado');
  f.campos.j_username = user;
  f.campos.j_password = pass;
  const acao = new URL(f.action, r.url).toString();

  r = await pedir('POST', acao, { corpo: corpoForm(f.campos) });
  let g = 0;
  while (r.status >= 300 && r.status < 400 && r.headers.location && g++ < 10) {
    const prox = new URL(r.headers.location, r.url).toString();
    r = await pedir('GET', prox);
    r.url = prox;
  }
  r = await seguirAutoSubmit(r);
  // o approuter pode devolver de novo o redirect por JS
  r = await (async () => {
    const js = r.corpo.match(/location\s*=\s*"([^"]+)"/);
    if (js && /<script/i.test(r.corpo)) return navegar(new URL(js[1], r.url).toString());
    return r;
  })();
  return { resp: r, jaAutenticado: false };
}

module.exports = { logar, lerForm, corpoForm, seguirAutoSubmit };

if (require.main === module) {
  (async () => {
    const alvo = process.argv[2];
    const { resp } = await logar(alvo);
    console.log(`status ${resp.status} · ${resp.headers['content-type']} · ${resp.corpo.length}b`);
    console.log(`url final: ${resp.url}`);
    console.log('ainda pede login?', /logOnForm|j_password/.test(resp.corpo) ? 'SIM' : 'não');
    console.log('hosts com cookie:', [...jar.keys()].join(', '));
    console.log('trecho:', resp.corpo.slice(0, 200).replace(/\s+/g, ' '));
  })().catch((e) => { console.log('ERRO: ' + e.message); process.exit(1); });
}
