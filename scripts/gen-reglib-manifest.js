#!/usr/bin/env node
'use strict';

/**
 * gen-reglib-manifest.js — a biblioteca regulatória tem UMA sede legível por
 * humano (os `.md` de `content/regulatory-library/`) e o que é ingerido no
 * vector store é GERADO dela, nunca editado.
 *
 * ── O QUE ESTE SCRIPT EXISTE PARA IMPEDIR ───────────────────────────────────
 * O grounding cita norma. Se o que foi ingerido puder divergir do que está no
 * repositório, a citação exibida ao usuário deixa de ser verificável — e o modo
 * de falha é silencioso nas duas direções:
 *
 *   1. alguém corrige um artigo no `.md` e ninguém reingere: a tela mostra o
 *      texto novo, o modelo recuperou o velho;
 *   2. alguém edita o JSON ingerido à mão: o `.md` continua sendo a fonte
 *      declarada e não há mais nada que o prove.
 *
 * O `--check` na cadeia de lint fecha as duas: o manifesto é REGERADO em
 * memória a partir do diretório e comparado byte a byte com o arquivo. Qualquer
 * divergência — texto, ordem, frontmatter, número de chunks — reprova a cadeia
 * inteira. E o `hash` do manifesto é DERIVADO do conteúdo, não lido do arquivo:
 * adulterar o campo não compra aprovação.
 *
 * ── POR QUE O `generatedAt` NÃO ENTRA NO HASH ───────────────────────────────
 * Ele é registro de quando a biblioteca foi gerada, não parte do conteúdo. Se
 * entrasse no hash, cada regeração mudaria o hash e a coleção do vector store
 * precisaria nascer de novo sem nada normativo ter mudado. Por isso o modo
 * padrão só o renova quando o hash do conteúdo MUDOU — duas regerações seguidas
 * sem edição produzem bytes iguais, e é isso que permite ao `--check` comparar
 * texto em vez de tentar adivinhar o que é ruído.
 *
 * ── A PARIDADE ENTRE IDIOMAS É INVARIANTE, NÃO ZELO ─────────────────────────
 * A citação casa por ORDINAL de seção: a seção 3 do `pt` e a seção 3 do `en`
 * são o mesmo dispositivo. Documento com contagem de seções diferente entre os
 * idiomas faria a sessão em inglês citar o artigo errado — daí a falha alta.
 * O `pt` é o canônico: `en` sem `pt` também reprova.
 *
 * Determinismo: documentos ordenados por `(id, lang)`, chunks por `n`, chaves
 * em ordem fixa, sem timestamp no hash. Duas execuções produzem bytes iguais.
 *
 * Uso:
 *   node scripts/gen-reglib-manifest.js [raiz]            # regrava o manifesto
 *   node scripts/gen-reglib-manifest.js [raiz] --check     # manifesto ≡ diretório
 *   node scripts/gen-reglib-manifest.js [raiz] --packaged  # gen/srv/content ≡ fonte
 *   node scripts/gen-reglib-manifest.js --self-test
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { raizPadrao } = require('./lib/guarda');

// ── Constantes do contrato ──────────────────────────────────────────────────

const DIRETORIO = path.join('content', 'regulatory-library');
const MANIFESTO = path.join('content', 'regulatory-library.v1.json');
const VERSAO = 'v1';

/**
 * O manifesto DENTRO do pacote que o deploy sobe, e o leitor que o carrega.
 *
 * `cds build` copia `srv/`, `_i18n/` e o `package.json` — **não** copia
 * `content/`. Antes da IA-F2a isso era correto: nenhum caminho de runtime lia
 * este diretório. Agora o perímetro de grounding lê o manifesto em runtime, e
 * sem esta cópia o `require` resolveria para um arquivo inexistente no droplet.
 * O caminho relativo do leitor (`../../../content/…`) foi escolhido para valer
 * nos DOIS layouts: a partir de `srv/lib/ai/` ele aponta para a raiz do repo, e
 * a partir de `gen/srv/srv/lib/ai/` para a raiz do pacote — uma cópia, um
 * caminho, nenhuma ramificação de ambiente no código servido.
 */
const MANIFESTO_NO_PACOTE = path.join('gen', 'srv', 'content', 'regulatory-library.v1.json');
const LEITOR_NO_PACOTE = path.join('gen', 'srv', 'srv', 'lib', 'ai', 'grounding.js');

/** Teto do chunk, em caracteres — regra editorial do `README.md` do diretório. */
const TETO_DO_CHUNK = 1200;

/** O rótulo do dispositivo vai DENTRO do chunk: chunk recuperado sem rótulo não é citável. */
const MARGEM_DO_ROTULO = 6;   // ` #99` + a linha em branco que separa rótulo de texto

const IDIOMAS = Object.freeze(['pt', 'en']);
const IDIOMA_CANONICO = 'pt';
const TRADUCOES = Object.freeze(['official', 'unofficial', 'n/a']);

/** Frontmatter obrigatório, NA ORDEM em que as chaves saem no manifesto. */
const CAMPOS = Object.freeze([
  'id', 'ref', 'title', 'jurisdiction', 'issuer', 'lang',
  'sourceUrl', 'version', 'effectiveFrom', 'translation', 'currencyCheckedAt',
]);

/** Piso do corpus real, por idioma — `OK` com biblioteca vazia é lido como prova. */
const PISO_DE_DOCUMENTOS = 4;

/** Piso de chunks no manifesto inteiro. */
const PISO_DE_CHUNKS = 20;

/** Piso de afirmações do self-test — bancada que encolhe deixa de morder. */
const PISO_DE_AFIRMACOES = 12;

// ── Leitura de um documento ─────────────────────────────────────────────────

function lerFrontmatter(arquivo, src) {
  const texto = src.replace(/\r\n/g, '\n');
  if (!texto.startsWith('---\n')) {
    throw new Error(`${arquivo}: frontmatter ausente — o arquivo tem de começar com uma linha '---'`);
  }
  const fim = texto.indexOf('\n---\n', 3);
  if (fim === -1) throw new Error(`${arquivo}: frontmatter sem a linha '---' de fechamento`);
  const campos = {};
  for (const linha of texto.slice(4, fim + 1).split('\n')) {
    if (!linha.trim()) continue;
    const i = linha.indexOf(':');
    if (i === -1) throw new Error(`${arquivo}: linha de frontmatter sem ':' — ${JSON.stringify(linha)}`);
    campos[linha.slice(0, i).trim()] = linha.slice(i + 1).trim();
  }
  return { campos, corpo: texto.slice(fim + 5) };
}

/** Seções `##` do corpo. `###` não abre seção: só o dispositivo é chunk. */
function emSecoes(corpo) {
  const abertas = [];
  let atual = null;
  for (const linha of corpo.split('\n')) {
    const titulo = /^##\s+(.+?)\s*$/.exec(linha);
    if (titulo) { atual = { titulo: titulo[1], linhas: [] }; abertas.push(atual); continue; }
    if (atual) atual.linhas.push(linha);
  }
  return abertas.map((s) => ({ titulo: s.titulo, texto: s.linhas.join('\n').trim() }));
}

function validar(arquivo, campos, secoes) {
  const nome = /^([a-z0-9-]+)\.(pt|en)\.md$/.exec(path.basename(arquivo));
  if (!nome) {
    throw new Error(`${arquivo}: nome fora do contrato '<id>.<lang>.md' (id em kebab-case, lang em ${IDIOMAS.join('|')})`);
  }
  const [, idDoNome, langDoNome] = nome;
  for (const campo of CAMPOS) {
    if (!campos[campo]) throw new Error(`${arquivo}: campo obrigatório do frontmatter ausente ou vazio — '${campo}'`);
  }
  const extras = Object.keys(campos).filter((k) => !CAMPOS.includes(k));
  if (extras.length) throw new Error(`${arquivo}: campo de frontmatter não previsto — ${extras.join(', ')}`);
  if (campos.id !== idDoNome) throw new Error(`${arquivo}: 'id' do frontmatter ('${campos.id}') não é o do nome do arquivo ('${idDoNome}')`);
  if (campos.lang !== langDoNome) throw new Error(`${arquivo}: 'lang' do frontmatter ('${campos.lang}') não é o do nome do arquivo ('${langDoNome}')`);
  if (!/^[A-Z]{2}$/.test(campos.jurisdiction)) throw new Error(`${arquivo}: 'jurisdiction' fora do formato ISO de duas letras — '${campos.jurisdiction}'`);
  if (!TRADUCOES.includes(campos.translation)) throw new Error(`${arquivo}: 'translation' fora de ${TRADUCOES.join('|')} — '${campos.translation}'`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(campos.effectiveFrom)) throw new Error(`${arquivo}: 'effectiveFrom' fora do formato AAAA-MM-DD — '${campos.effectiveFrom}'`);
  if (!/^\d{4}-\d{2}-\d{2}\b/.test(campos.currencyCheckedAt)) throw new Error(`${arquivo}: 'currencyCheckedAt' tem de começar pela data AAAA-MM-DD da conferência — '${campos.currencyCheckedAt}'`);
  if (!campos.sourceUrl.startsWith('https://')) throw new Error(`${arquivo}: 'sourceUrl' tem de ser a URL oficial em https:// — '${campos.sourceUrl}'`);
  if (!secoes.length) throw new Error(`${arquivo}: corpo sem nenhuma seção '## ' — não há o que citar`);
  const vazia = secoes.find((s) => !s.texto);
  if (vazia) throw new Error(`${arquivo}: seção '${vazia.titulo}' sem texto — chunk vazio não é norma`);
}

// ── Divisão em chunks ───────────────────────────────────────────────────────

/** Último corte de frase dentro do orçamento; sem frase, o último espaço; sem espaço, corte duro. */
function emFrases(paragrafo, orcamento) {
  const pedacos = [];
  let resto = paragrafo;
  while (resto.length > orcamento) {
    const janela = resto.slice(0, orcamento);
    let corte = Math.max(janela.lastIndexOf('. '), janela.lastIndexOf('; '), janela.lastIndexOf(': '));
    if (corte > 0) corte += 1;
    else corte = janela.lastIndexOf(' ');
    if (corte <= 0) corte = orcamento;
    pedacos.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) pedacos.push(resto);
  return pedacos;
}

/** Parágrafos agrupados gulosamente até o orçamento; a fronteira preferida é a do parágrafo. */
function dividir(texto, orcamento) {
  const partes = [];
  let atual = '';
  const empurrar = (pedaco) => {
    if (!atual) { atual = pedaco; return; }
    if (`${atual}\n\n${pedaco}`.length <= orcamento) { atual = `${atual}\n\n${pedaco}`; return; }
    partes.push(atual);
    atual = pedaco;
  };
  for (const paragrafo of texto.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
    if (paragrafo.length <= orcamento) { empurrar(paragrafo); continue; }
    for (const frase of emFrases(paragrafo, orcamento)) empurrar(frase);
  }
  if (atual) partes.push(atual);
  return partes;
}

function montarDocumento(arquivo, src) {
  const { campos, corpo } = lerFrontmatter(arquivo, src);
  const secoes = emSecoes(corpo);
  validar(arquivo, campos, secoes);

  const chunks = [];
  let n = 0;
  for (const secao of secoes) {
    const orcamento = TETO_DO_CHUNK - (secao.titulo.length + MARGEM_DO_ROTULO);
    if (orcamento < 200) throw new Error(`${arquivo}: título de seção longo demais para caber com o texto — '${secao.titulo}'`);
    const partes = dividir(secao.texto, orcamento);
    for (let i = 0; i < partes.length; i += 1) {
      const rotulo = partes.length === 1 ? secao.titulo : `${secao.titulo} #${i + 1}`;
      n += 1;
      const text = `${rotulo}\n\n${partes[i]}`;
      if (text.length > TETO_DO_CHUNK) throw new Error(`${arquivo}: chunk ${n} passou do teto de ${TETO_DO_CHUNK} (${text.length} chars)`);
      chunks.push({ n, text });
    }
  }

  const doc = {};
  for (const campo of CAMPOS) doc[campo] = campos[campo];
  doc.chunks = chunks;
  return { doc, secoes: secoes.length };
}

// ── Manifesto ───────────────────────────────────────────────────────────────

function montarManifesto(raiz, generatedAt) {
  const dir = path.join(raiz, DIRETORIO);
  if (!fs.existsSync(dir)) throw new Error(`diretório da biblioteca ausente: ${DIRETORIO.replace(/\\/g, '/')}`);
  const arquivos = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort();
  if (!arquivos.length) throw new Error(`${DIRETORIO.replace(/\\/g, '/')}: nenhum documento '<id>.<lang>.md'`);

  const documents = [];
  const secoesPorId = new Map();
  for (const nome of arquivos) {
    const rel = `${DIRETORIO.replace(/\\/g, '/')}/${nome}`;
    const { doc, secoes } = montarDocumento(rel, fs.readFileSync(path.join(dir, nome), 'utf8'));
    documents.push(doc);
    if (!secoesPorId.has(doc.id)) secoesPorId.set(doc.id, new Map());
    secoesPorId.get(doc.id).set(doc.lang, secoes);
  }

  documents.sort((a, b) => (a.id === b.id
    ? IDIOMAS.indexOf(a.lang) - IDIOMAS.indexOf(b.lang)
    : (a.id < b.id ? -1 : 1)));

  for (const id of [...secoesPorId.keys()].sort()) {
    const porIdioma = secoesPorId.get(id);
    if (!porIdioma.has(IDIOMA_CANONICO)) {
      throw new Error(`${id}: existe em ${[...porIdioma.keys()].join(', ')} e não em '${IDIOMA_CANONICO}' — o idioma canônico não é opcional`);
    }
    if (new Set(porIdioma.values()).size > 1) {
      const conta = [...porIdioma.entries()].map(([lang, q]) => `${lang}=${q}`).join(', ');
      throw new Error(`${id}: contagem de seções divergente entre idiomas (${conta}) — a citação casa por ordinal de seção`);
    }
  }

  const hash = crypto.createHash('sha256').update(JSON.stringify(documents)).digest('hex');
  return { version: VERSAO, hash, generatedAt, documents };
}

function serializar(manifesto) {
  return `${JSON.stringify(manifesto, null, 2)}\n`;
}

function bytesEmDisco(raiz) {
  const alvo = path.join(raiz, MANIFESTO);
  return fs.existsSync(alvo) ? fs.readFileSync(alvo, 'utf8').replace(/\r\n/g, '\n') : '';
}

/** Regera em memória e compara byte a byte. O `generatedAt` do arquivo é reaproveitado. */
function conferir(raiz) {
  const atual = bytesEmDisco(raiz);
  let generatedAt = '';
  try { generatedAt = JSON.parse(atual).generatedAt || ''; } catch { /* ilegível: a divergência aponta a linha */ }
  const derivado = serializar(montarManifesto(raiz, generatedAt));
  if (atual === derivado) return { ok: true, atual, derivado, linha: -1 };
  const a = atual.split('\n');
  const b = derivado.split('\n');
  const i = a.findIndex((linha, k) => linha !== b[k]);
  return { ok: false, atual, derivado, linha: i === -1 ? Math.min(a.length, b.length) : i };
}

function gravar(raiz) {
  const atual = bytesEmDisco(raiz);
  let anterior = null;
  try { anterior = JSON.parse(atual); } catch { /* sem manifesto legível: nasce agora */ }
  const manifesto = montarManifesto(raiz, '');
  manifesto.generatedAt = (anterior && anterior.hash === manifesto.hash && anterior.generatedAt)
    || new Date().toISOString();
  const bytes = serializar(manifesto);
  if (atual === bytes) return { mudou: false, manifesto };
  const alvo = path.join(raiz, MANIFESTO);
  fs.mkdirSync(path.dirname(alvo), { recursive: true });
  fs.writeFileSync(alvo, bytes, 'utf8');
  return { mudou: true, manifesto };
}

// ── Self-test: a bancada prova o gerador antes de ele julgar a biblioteca ────

function selfTest(quieto = false) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'reglib-selftest-'));
  let falhas = 0;
  let afirmacoes = 0;
  const diz = (msg) => { if (!quieto) process.stderr.write(`${msg}\n`); };
  const afirma = (nome, condicao, detalhe) => {
    afirmacoes += 1;
    if (!condicao) { falhas += 1; diz(`FAIL  self-test '${nome}'${detalhe ? `: ${detalhe}` : ''}`); }
  };
  const escrever = (raiz, nome, texto) => {
    fs.mkdirSync(path.join(raiz, DIRETORIO), { recursive: true });
    fs.writeFileSync(path.join(raiz, DIRETORIO, nome), texto, 'utf8');
  };
  const doc = (mudancas, corpo) => {
    const campos = {
      id: 'norma-um', ref: 'Norma Um', title: 'Norma de bancada', jurisdiction: 'BR',
      issuer: 'Bancada', lang: 'pt', sourceUrl: 'https://exemplo.gov.br/norma-um',
      version: 'Norma nº 1, de 1 de janeiro de 2020', effectiveFrom: '2020-01-01',
      translation: 'n/a', currencyCheckedAt: '2026-01-01 — bancada',
      ...mudancas,
    };
    const linhas = CAMPOS.filter((c) => campos[c] !== undefined).map((c) => `${c}: ${campos[c]}`);
    return `---\n${linhas.join('\n')}\n---\n\n${corpo}\n`;
  };
  const acusacao = (raiz) => {
    try { montarManifesto(raiz, ''); return ''; } catch (erro) { return erro.message; }
  };

  try {
    const curtaPt = '## Art. 1\n\nPrimeiro dispositivo da norma de bancada.\n\n## Art. 2\n\nSegundo dispositivo da norma de bancada.';
    const curtaEn = '## Art. 1\n\nFirst provision of the bench standard.\n\n## Art. 2\n\nSecond provision of the bench standard.';

    // (a) corpus mínimo válido: monta, é idempotente, e o hash ignora o `generatedAt`
    const repo = path.join(base, 'repo');
    escrever(repo, 'norma-um.pt.md', doc({}, curtaPt));
    escrever(repo, 'norma-um.en.md', doc({ lang: 'en', translation: 'unofficial' }, curtaEn));
    const um = montarManifesto(repo, '');
    afirma('corpus mínimo montado', um.documents.length === 2 && um.documents.every((d) => d.chunks.length === 2),
      `${um.documents.length} doc(s), chunks ${um.documents.map((d) => d.chunks.length).join('/')}`);
    afirma('idiomas na ordem canônica', um.documents.map((d) => d.lang).join(',') === 'pt,en', um.documents.map((d) => d.lang).join(','));
    afirma('montagem idempotente', serializar(um) === serializar(montarManifesto(repo, '')));
    afirma('hash ignora generatedAt', montarManifesto(repo, 'X').hash === montarManifesto(repo, 'Y').hash);
    afirma('rótulo do dispositivo dentro do chunk', um.documents[0].chunks[0].text.startsWith('Art. 1\n\n'),
      JSON.stringify(um.documents[0].chunks[0].text.slice(0, 16)));

    // (b) frontmatter quebrado tem de acusar, nomeando arquivo e campo
    const quebrado = path.join(base, 'quebrado');
    escrever(quebrado, 'norma-um.pt.md', doc({}, curtaPt));
    escrever(quebrado, 'norma-dois.pt.md', doc({ id: 'norma-dois', issuer: undefined }, curtaPt));
    const semIssuer = acusacao(quebrado);
    afirma('frontmatter incompleto acusado', semIssuer.includes('issuer') && semIssuer.includes('norma-dois'),
      semIssuer || 'passou em silêncio');

    // (c) seção acima do teto é dividida em `#1`, `#2`, com `n` correndo pelo documento
    const longo = path.join(base, 'longo');
    const paragrafo = 'Este parágrafo existe para estourar o teto do chunk e forçar a divisão em partes. '.repeat(12).trim();
    const secaoLonga = `## Art. 1\n\n${paragrafo}\n\n${paragrafo}\n\n## Art. 2\n\nCurto.`;
    escrever(longo, 'norma-um.pt.md', doc({}, secaoLonga));
    escrever(longo, 'norma-um.en.md', doc({ lang: 'en', translation: 'unofficial' }, secaoLonga));
    const partido = montarManifesto(longo, '').documents.find((d) => d.lang === 'pt');
    afirma('seção acima do teto dividida em #1 e #2',
      partido.chunks.length >= 3 && partido.chunks[0].text.startsWith('Art. 1 #1') && partido.chunks[1].text.startsWith('Art. 1 #2'),
      partido.chunks.map((c) => `${c.n}:${JSON.stringify(c.text.slice(0, 10))}`).join(' | '));
    afirma('nenhum chunk passa do teto', partido.chunks.every((c) => c.text.length <= TETO_DO_CHUNK),
      `máximo ${Math.max(...partido.chunks.map((c) => c.text.length))} de ${TETO_DO_CHUNK}`);
    afirma('n corre pelo documento inteiro',
      partido.chunks.map((c) => c.n).join(',') === partido.chunks.map((_, i) => i + 1).join(','),
      partido.chunks.map((c) => c.n).join(','));

    // (d) o `--check` aprova o manifesto em dia e reprova o adulterado — no texto e no hash
    fs.writeFileSync(path.join(repo, MANIFESTO), serializar(montarManifesto(repo, '2026-01-01T00:00:00.000Z')), 'utf8');
    afirma('check aprova manifesto em dia', conferir(repo).ok);
    const adulterarTexto = JSON.parse(bytesEmDisco(repo));
    adulterarTexto.documents[0].chunks[0].text += ' (adulterado)';
    fs.writeFileSync(path.join(repo, MANIFESTO), serializar(adulterarTexto), 'utf8');
    afirma('check reprova texto adulterado no manifesto', conferir(repo).ok === false);
    const adulterarHash = JSON.parse(bytesEmDisco(repo));
    adulterarHash.documents[0].chunks[0].text = adulterarHash.documents[0].chunks[0].text.replace(' (adulterado)', '');
    adulterarHash.hash = `0${adulterarHash.hash.slice(1)}`;
    fs.writeFileSync(path.join(repo, MANIFESTO), serializar(adulterarHash), 'utf8');
    afirma('check reprova hash adulterado', conferir(repo).ok === false);

    // (e) paridade de seções entre idiomas, e o canônico que não é opcional
    const desparelho = path.join(base, 'desparelho');
    escrever(desparelho, 'norma-um.pt.md', doc({}, curtaPt));
    escrever(desparelho, 'norma-um.en.md', doc({ lang: 'en', translation: 'unofficial' }, '## Art. 1\n\nOnly the first provision.'));
    const paridade = acusacao(desparelho);
    afirma('divergência de seções entre idiomas acusada', paridade.includes('seções') && paridade.includes('norma-um'),
      paridade || 'passou em silêncio');

    const semCanonico = path.join(base, 'sem-canonico');
    escrever(semCanonico, 'norma-um.en.md', doc({ lang: 'en', translation: 'unofficial' }, curtaEn));
    const canonico = acusacao(semCanonico);
    afirma('documento sem o idioma canônico acusado', canonico.includes(`'${IDIOMA_CANONICO}'`),
      canonico || 'passou em silêncio');
  } catch (erro) {
    falhas += 1;
    diz(`FAIL  self-test explodiu: ${erro.message}`);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }

  if (afirmacoes < PISO_DE_AFIRMACOES) {
    falhas += 1;
    diz(`FAIL  self-test cobriu ${afirmacoes} afirmação(ões) — piso ${PISO_DE_AFIRMACOES}`);
  }
  if (!quieto && !falhas) diz(`OK — self-test do gerador da biblioteca: ${afirmacoes} afirmação(ões).`);
  return falhas === 0;
}

// ── Linha de comando ────────────────────────────────────────────────────────

function executar() {
  const raiz = raizPadrao(process.argv.slice(2), []);
  const check = process.argv.includes('--check');

  if (!selfTest(true)) {
    process.stderr.write('[reglib] self-test FALHOU — o gerador não julga a biblioteca sem se provar\n');
    selfTest(false);
    process.exit(1);
  }

  // ── `--packaged`: roda DEPOIS do `cds build`, sobre o pacote ──────────────
  // Não gera nada: leva o manifesto do repositório para dentro do pacote e
  // confere que o par (leitor, dado) chegou junto. Deployar sem isto sobe um
  // serviço cujo perímetro de grounding não acha o acervo — e a falha apareceria
  // como narrativa sem fundamentação em todo tenant, silenciosamente.
  if (process.argv.includes('--packaged')) {
    const fonte = bytesEmDisco(raiz);
    if (!fonte) {
      process.stderr.write(`[reglib] FALHOU — ${MANIFESTO.replace(/\\/g, '/')} ausente no repositório — rode \`npm run gen:reglib\`\n`);
      process.exit(1);
    }
    let lido;
    try { lido = JSON.parse(fonte); } catch { lido = null; }
    const trechos = lido && Array.isArray(lido.documents)
      ? lido.documents.reduce((total, d) => total + ((d.chunks || []).length), 0) : 0;
    if (!lido || trechos < PISO_DE_CHUNKS) {
      process.stderr.write(`[reglib] FALHOU — manifesto do repositório com ${trechos} trecho(s) (piso ${PISO_DE_CHUNKS}): copiar o vácuo para o pacote é pior que não copiar\n`);
      process.exit(1);
    }
    if (!fs.existsSync(path.join(raiz, LEITOR_NO_PACOTE))) {
      process.stderr.write(`[reglib] FALHOU — ${LEITOR_NO_PACOTE.replace(/\\/g, '/')} ausente: o \`cds build\` não rodou, e copiar o dado sem o leitor esconde isso\n`);
      process.exit(1);
    }
    const alvo = path.join(raiz, MANIFESTO_NO_PACOTE);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.writeFileSync(alvo, fonte, 'utf8');
    const gravado = fs.readFileSync(alvo, 'utf8').replace(/\r\n/g, '\n');
    if (gravado !== fonte) {
      process.stderr.write(`[reglib] FALHOU — ${MANIFESTO_NO_PACOTE.replace(/\\/g, '/')} não confere com a fonte depois da cópia\n`);
      process.exit(1);
    }
    process.stdout.write(`[reglib] pacote OK — ${MANIFESTO_NO_PACOTE.replace(/\\/g, '/')} ≡ fonte (${lido.documents.length} documento(s) · ${trechos} trecho(s)).\n`);
    return;
  }

  let manifesto;
  let divergencia = null;
  let mudou = false;
  try {
    if (check) {
      const r = conferir(raiz);
      manifesto = JSON.parse(r.derivado);
      if (!r.ok) divergencia = r;
    } else {
      const r = gravar(raiz);
      manifesto = r.manifesto;
      mudou = r.mudou;
    }
  } catch (erro) {
    process.stderr.write(`[reglib] FALHOU — ${erro.message}\n`);
    process.exit(1);
  }

  // Piso antes do veredito: `OK` com biblioteca vazia seria lido como prova.
  const chunks = manifesto.documents.reduce((total, d) => total + d.chunks.length, 0);
  const porIdioma = {};
  for (const d of manifesto.documents) porIdioma[d.lang] = (porIdioma[d.lang] || 0) + 1;
  const magros = IDIOMAS.filter((lang) => (porIdioma[lang] || 0) < PISO_DE_DOCUMENTOS);
  if (magros.length || chunks < PISO_DE_CHUNKS) {
    process.stderr.write(`[reglib] FALHOU — piso da biblioteca não atendido: ${IDIOMAS.map((l) => `${l}=${porIdioma[l] || 0}`).join(' · ')} documento(s) (piso ${PISO_DE_DOCUMENTOS} por idioma) · ${chunks} chunk(s) (piso ${PISO_DE_CHUNKS})\n`);
    process.exit(1);
  }

  if (divergencia) {
    const a = divergencia.atual.split('\n');
    const b = divergencia.derivado.split('\n');
    const i = divergencia.linha;
    process.stderr.write(`[reglib] FALHOU — ${MANIFESTO.replace(/\\/g, '/')} defasado do diretório — rode \`npm run gen:reglib\`\n`
      + `  primeira divergência na linha ${i + 1}:\n`
      + `    arquivo:   ${(a[i] === undefined ? '(fim do arquivo)' : a[i]).trim().slice(0, 160)}\n`
      + `    diretório: ${(b[i] === undefined ? '(fim do arquivo)' : b[i]).trim().slice(0, 160)}\n`);
    process.exit(1);
  }

  // O modo padrão distingue regravar de não ter o que mudar: "regravado" quando
  // nada mudou é a mesma mentira branda que faz `OK` valer por prova.
  const resumo = `${manifesto.documents.length} documento(s) · ${chunks} chunk(s) · hash ${manifesto.hash.slice(0, 12)}`;
  const alvo = MANIFESTO.replace(/\\/g, '/');
  if (check) process.stdout.write(`[reglib] OK — ${alvo} em dia com o diretório: ${resumo}.\n`);
  else process.stdout.write(`[reglib] ${alvo} ${mudou ? 'regravado' : 'já em dia'}: ${resumo}.\n`);
}

// Nada é exportado: a superfície deste gerador é a linha de comando, e
// superfície declarada sem leitor é afirmação falsa (invariante 11). Quem
// consome a biblioteca em runtime lê o JSON, não este arquivo.

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(selfTest() ? 0 : 1); }
  executar();
}
