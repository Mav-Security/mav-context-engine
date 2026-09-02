'use strict';
/**
 * Cliente HTTP com cookie jar que imita o suficiente de um navegador para o
 * fluxo OAuth do approuter: segue 3xx, segue o `location="…"` que o approuter
 * emite por JavaScript, e reenvia os cookies por host.
 *
 * Credenciais SEMPRE de variável de ambiente (CTX_USER / CTX_PASS) — nunca no
 * arquivo. Ambiente e usuário de TESTE, autorizados pelo operador.
 */
const https = require('https');
const { URL } = require('url');

const jar = new Map(); // host -> Map(nome -> valor)

function guardarCookies(host, setCookie) {
  if (!setCookie) return;
  if (!jar.has(host)) jar.set(host, new Map());
  const m = jar.get(host);
  for (const linha of setCookie) {
    const [par] = String(linha).split(';');
    const i = par.indexOf('=');
    if (i < 0) continue;
    const nome = par.slice(0, i).trim();
    const valor = par.slice(i + 1).trim();
    if (/expires=Thu, 01 Jan 1970/i.test(linha) || valor === '') m.delete(nome);
    else m.set(nome, valor);
  }
}

function cabecalhoCookie(host) {
  const m = jar.get(host);
  if (!m || !m.size) return null;
  return [...m.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

/** Cookie posto por JS (`document.cookie="k=v;path=/"`). */
function setarCookieManual(host, nome, valor) {
  if (!jar.has(host)) jar.set(host, new Map());
  jar.get(host).set(nome, valor);
}

function pedir(metodo, url, { corpo, tipo, extra } = {}) {
  return new Promise((res, rej) => {
    const u = new URL(url);
    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      ...(extra || {}),
    };
    const ck = cabecalhoCookie(u.host);
    if (ck) headers.Cookie = ck;
    if (corpo) {
      headers['Content-Type'] = tipo || 'application/x-www-form-urlencoded';
      headers['Content-Length'] = Buffer.byteLength(corpo);
    }
    const r = https.request(
      { hostname: u.hostname, path: u.pathname + u.search, method: metodo, headers },
      (rr) => {
        const partes = [];
        rr.on('data', (c) => partes.push(c));
        rr.on('end', () => {
          guardarCookies(u.host, rr.headers['set-cookie']);
          res({ status: rr.statusCode, headers: rr.headers, corpo: Buffer.concat(partes).toString('utf8'), url });
        });
      }
    );
    r.on('error', rej);
    r.end(corpo);
  });
}

/** Segue 3xx e o redirect por JS do approuter. Devolve a última resposta. */
async function navegar(url, opts = {}, saltos = 12) {
  let atual = url;
  let resp = await pedir(opts.metodo || 'GET', atual, opts);
  for (let i = 0; i < saltos; i++) {
    if (resp.status >= 300 && resp.status < 400 && resp.headers.location) {
      atual = new URL(resp.headers.location, atual).toString();
      resp = await pedir('GET', atual);
      continue;
    }
    // XSUAA com trust OIDC: `<meta name="redirect" content="…">` + samlRedirect()
    const meta = resp.corpo.match(/<meta\s+name=["']redirect["']\s+content=["']([^"']+)["']/i);
    if (meta && /samlRedirect\(\)/.test(resp.corpo)) {
      atual = new URL(meta[1].replace(/&amp;/g, '&'), atual).toString();
      resp = await pedir('GET', atual);
      continue;
    }
    // redirect por JavaScript do approuter, com os cookies que ele mesmo escreve
    const js = resp.corpo.match(/location\s*=\s*"([^"]+)"/);
    if (js && /<script/i.test(resp.corpo)) {
      const host = new URL(atual).host;
      for (const [, nome, valor] of resp.corpo.matchAll(/document\.cookie\s*=\s*"([^"=]+)=([^";]*)/g)) {
        setarCookieManual(host, nome, valor);
      }
      for (const [, nome, expr] of resp.corpo.matchAll(/document\.cookie\s*=\s*"([^"=]+)="\s*\+\s*encodeURIComponent\(([^)]*)\)/g)) {
        // `location.hash` é vazio; `location.href…` é o caminho pedido
        const valor = /hash/.test(expr) ? '' : encodeURIComponent(new URL(atual).pathname + new URL(atual).search);
        setarCookieManual(host, nome, valor);
      }
      atual = new URL(js[1], atual).toString();
      resp = await pedir('GET', atual);
      continue;
    }
    break;
  }
  return resp;
}

module.exports = { pedir, navegar, jar, setarCookieManual, cabecalhoCookie };

if (require.main === module) {
  (async () => {
    const alvo = process.argv[2];
    const r = await navegar(alvo);
    console.log(`status ${r.status} · ${r.headers['content-type']} · ${r.corpo.length}b`);
    console.log(`url final: ${r.url}`);
    const t = r.corpo;
    console.log('title:', (t.match(/<title>([^<]*)</i) || [])[1] || '(sem)');
    const forms = [...t.matchAll(/<form[^>]*>/gi)].map((m) => m[0]);
    console.log('forms:', forms.length);
    forms.slice(0, 3).forEach((f) => console.log('   ' + f.slice(0, 200)));
    const inputs = [...t.matchAll(/<input[^>]*>/gi)].map((m) => m[0]);
    console.log('inputs:', inputs.length);
    inputs.slice(0, 14).forEach((i) => console.log('   ' + i.slice(0, 160)));
  })().catch((e) => { console.log('ERRO: ' + e.message); process.exit(1); });
}
