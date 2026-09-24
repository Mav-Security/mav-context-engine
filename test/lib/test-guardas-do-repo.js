#!/usr/bin/env node
'use strict';

// Guard-do-guard das três peças que decidem por outro código deste repositório:
// o esqueleto (`scripts/lib/guarda.js`), a guarda de autoprova
// (`scripts/check-autoprova.js`) e a guarda de superfície sem leitor
// (`scripts/check-exports-sem-consumidor.js`).
//
// Uma guarda tem dois modos de falha, e os dois são silenciosos: deixar passar
// o defeito (vácuo) e acusar o correto (ruído — e ruído é como uma guarda
// morre: alguém a desliga). O `selfTest()` de cada uma cobre o primeiro lado
// com corpus em memória; esta suíte é o segundo par de olhos, e mede o que o
// self-test NÃO pode medir sem se auto-aprovar: os EXTRATORES de texto.
//
// Cada caso abaixo nasceu de um falso resultado medido na calibração da onda 5:
//   - o último nome de `module.exports = { a, b, c };` nunca era lido;
//   - `require(path.join(ROOT, 'srv/lib/x.js'))` não contava como consumidor,
//     e a poda daí derrubou seis suítes de uma vez;
//   - `['CRITICAL','HIGH']` e `['HIGH','CRITICAL']` viravam o mesmo conjunto;
//   - o marcador da invariante 11, quando aparecia dentro de string de código,
//     era contado como marcador de verdade, e a guarda acusava a si mesma.
//
// Contrato do runner (scripts/run-all-tests.js): exit 0 = PASS, 1 = FAIL. Só
// Node, sem pré-condição de ambiente — nunca SKIP.

const assert = require('node:assert');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const esqueleto = require(path.join(ROOT, 'scripts/lib/guarda.js'));
const autoprova = require(path.join(ROOT, 'scripts/check-autoprova.js'));
const superficie = require(path.join(ROOT, 'scripts/check-exports-sem-consumidor.js'));
const envParams = require(path.join(ROOT, 'scripts/check-env-params.js'));
const logger = require(path.join(ROOT, 'scripts/check-console-logger.js'));
const txFronteira = require(path.join(ROOT, 'scripts/check-tx-fronteira.js'));
const testables = require(path.join(ROOT, 'scripts/check-testables.js'));
const alias = require(path.join(ROOT, 'scripts/check-alias-quotado.js'));
const escrita = require(path.join(ROOT, 'scripts/check-escrita-em-conector.js'));
const tipoForaDoAdaptador = require(path.join(ROOT, 'scripts/check-tipo-fora-do-adaptador.js'));
const prompts = require(path.join(ROOT, 'scripts/check-prompt-validacoes.js'));

let falhas = 0;
function caso(nome, fn) {
  try { fn(); console.log(`    ok  ${nome}`); }
  catch (e) { falhas += 1; console.log(`  FAIL  ${nome}: ${e.message}`); }
}

// ── O esqueleto ──────────────────────────────────────────────────────────────

caso('TC-GRD-E1: o esqueleto se prova — as cinco recusas e os dois controles', () => {
  assert.strictEqual(esqueleto.selfTestDoEsqueleto(), 0,
    'o self-test do esqueleto tem de sair 0; ele é a pré-condição das 24 guardas');
});

caso('TC-GRD-E2: construir guarda sem piso é recusado (piso não tem default)', () => {
  assert.throws(() => esqueleto.criarGuarda({
    nome: 'x', coletar: () => ({}), verificar: () => [], sumario: () => 'x',
    casos: [{ nome: 'a', modelo: {}, espera: 'acusa' }, { nome: 'b', modelo: {}, espera: 'limpo' }],
  }), /'piso' é obrigatório/);
});

caso('TC-GRD-E3: `--diff HEAD` não vira raiz medida, e a raiz explícita vence', () => {
  assert.strictEqual(esqueleto.raizPadrao(['--diff', 'HEAD'], ['--diff']), ROOT);
  assert.strictEqual(esqueleto.raizPadrao(['/tmp/copia', '--diff', 'HEAD'], ['--diff']), '/tmp/copia');
});

caso('TC-GRD-E4: a mensagem leva ao ponto — `arquivo:linha: o quê — o que fazer`', () => {
  assert.strictEqual(esqueleto.problema('srv/a.js', 12, 'X está errado', 'faça Y'),
    'srv/a.js:12: X está errado — faça Y');
  assert.strictEqual(esqueleto.problema('srv/a.js', null, 'X', 'Y'), 'srv/a.js: X — Y');
});

caso('TC-GRD-E5: mascarar tira string/comentário/regex e PRESERVA o comprimento', () => {
  const src = 'const a = "} catch (e) {"; // } catch (e) {\n} catch (e) {';
  const m = esqueleto.mascarar(src);
  assert.strictEqual(m.length, src.length, 'comprimento mudou: os números de linha ficariam errados');
  assert.strictEqual((m.match(/\}\s*catch\s*\(/g) || []).length, 1);
  // Literal de regex com aspas dentro não pode abrir string e engolir o resto.
  assert.match(esqueleto.mascarar("const re = /['\"]/;\nfunction selfTest() {}"), /function\s+selfTest\s*\(/);
  assert.strictEqual(esqueleto.linhaDe('a\nb\nc', 4), 3);
});

caso('TC-GRD-E6: template literal é TEXTO com buracos de CÓDIGO — aninhado não inverte a paridade', () => {
  const m = esqueleto.mascarar;
  // O `${}` é código: o que está dentro continua visível.
  assert.match(m('const a = `x ${alvo} y`;'), /\balvo\b/, 'a interpolação foi apagada como se fosse texto');
  assert.doesNotMatch(m('const a = `procurado ${alvo} y`;'), /procurado/, 'o texto do template passou por código');
  // Template DENTRO de interpolação: quem lê crase como aspa comum fecha no
  // lugar errado e inverte a paridade dali para a frente. A forma abaixo é a
  // que aconteceu de verdade (`gen-rules-manifest.js`, a linha da tabela do
  // relatório): a crase de dentro é comida pelo literal de regex que o `/`
  // seguinte abre, e o arquivo fica cego do meio para o fim — saindo `OK`.
  const aninhado = "const l = `| ${a} | ${c ? `${c.p}/${c.k}` : '—'} | ${x}/${y} |`;\nfunction selfTest() {}\n";
  assert.match(m(aninhado), /function\s+selfTest\s*\(/, 'o arquivo ficou cego depois de um template aninhado');
  assert.match(m(aninhado), /\bc\.k\b/, 'a interpolação de dentro foi apagada');
  // Divisão depois de `)` não abre literal de regex — abrir come o resto da linha.
  assert.match(m('const t = (a.get(k) / 1000).toFixed(1);\nfunction selfTest() {}\n'), /toFixed/,
    'a divisão depois de `)` foi lida como início de regex');
  // E a regex logo depois de `return` continua sendo regex.
  assert.doesNotMatch(m('function f() { return /procurado/.test(s); }'), /procurado/,
    'o literal de regex depois de `return` passou por divisão');
  // As flags fazem parte do literal e não podem sobrar soltas.
  assert.doesNotMatch(m('const re = /abc/gim;'), /gim/, 'as flags do literal de regex ficaram visíveis');
});

// ── check-autoprova ──────────────────────────────────────────────────────────

caso('TC-GRD-A1: script com selfTest() e piso comparado passa; sem eles, é acusado', () => {
  const mascarar = esqueleto.mascarar;
  const comMarcas = "function selfTest() {}\nconst PISO = 3;\nif (n < PISO) { throw new Error('vazio'); }\n";
  const semSelfTest = "const PISO = 3;\nif (n < PISO) { throw new Error('vazio'); }\n";
  assert.ok(autoprova.declaraSelfTest(mascarar(comMarcas)), 'selfTest() declarado não foi reconhecido');
  assert.ok(!autoprova.declaraSelfTest(mascarar(semSelfTest)), 'script sem selfTest() foi dado como provado');
  assert.ok(autoprova.declaraPiso(mascarar(comMarcas)), 'piso nomeado E comparado não foi reconhecido');
});

caso('TC-GRD-A2: piso NOMEADO mas nunca comparado não conta como piso', () => {
  assert.ok(!autoprova.declaraPiso('const PISO_DOCS = 50;\nconsole.log(PISO_DOCS);\n'),
    'constante com nome de piso, sem comparação, foi aceita como anti-vacuidade');
});

caso('TC-GRD-A3: selfTest citado só em COMENTÁRIO ou em string não vale', () => {
  // A guarda decide sobre o código MASCARADO: é o mascarador que tira do jogo
  // a promessa escrita em comentário. A suíte percorre o mesmo caminho.
  assert.ok(!autoprova.declaraSelfTest(esqueleto.mascarar('// function selfTest() {}\n')));
  assert.ok(!autoprova.declaraSelfTest(esqueleto.mascarar('const doc = "function selfTest() {}";\n')));
});

caso('TC-GRD-A5: self-test DECLARADO e nunca chamado não conta como autoprova', () => {
  // A declaração casa com qualquer regex ingênua de chamada — e foi assim que
  // `gen-openapi.js` passou verde com a própria autoprova inerte.
  assert.ok(!autoprova.chamaSelfTest(esqueleto.mascarar('function selfTest() { return true; }\n')),
    'a DECLARAÇÃO foi lida como chamada');
  assert.ok(autoprova.chamaSelfTest(esqueleto.mascarar('function selfTest() {}\nif (!selfTest()) { process.exit(1); }\n')));
});

caso('TC-GRD-P5: as validações declaradas são extraídas com comando e esperado', () => {
  const md = '- [ ] `grep -c "simbolo" x.js` → 3\n- [ ] prosa sem comando\n';
  const vs = prompts.validacoesDe(md);
  assert.strictEqual(vs.length, 1);
  assert.strictEqual(vs[0].comando, 'grep -c "simbolo" x.js');
  assert.strictEqual(vs[0].esperado, '3');
});

caso('TC-GRD-A4: a guarda se aplica ao corpus real e sai limpa', () => {
  const modelo = autoprova.coletar(ROOT);
  assert.ok(modelo.itens.length >= 5, `corpus pequeno demais: ${modelo.itens.length}`);
  assert.deepStrictEqual(autoprova.verificar(modelo), [],
    'a árvore limpa tem de passar: guarda que nasce vermelha é desligada');
});

// ── check-exports-sem-consumidor ─────────────────────────────────────────────

caso('TC-GRD-S1: o ÚLTIMO nome do bloco de exports é lido (bloco de uma linha)', () => {
  const nomes = superficie.exportsDe('module.exports = { a, b, ultimo };').map((e) => e.nome);
  assert.deepStrictEqual(nomes, ['a', 'b', 'ultimo']);
});

caso('TC-GRD-S2: export citado só em comentário/string não é export', () => {
  const nomes = superficie.exportsDe(require(path.join(ROOT, 'scripts/lib/guarda.js')).mascarar(
    '// module.exports = { fantasma };\nconst d = "module.exports = { outro };";\nmodule.exports = { real };'
  )).map((e) => e.nome);
  assert.deepStrictEqual(nomes, ['real']);
});

caso('TC-GRD-S3: conjunto guarda a ORDEM — inverter os membros é outra constante', () => {
  const a = superficie.conjuntosDe("const CRIT_SEVERITY = ['CRITICAL', 'HIGH'];")[0];
  const b = superficie.conjuntosDe("const CRIT_DISPLAY_ORDER = ['HIGH', 'CRITICAL'];")[0];
  assert.notDeepStrictEqual(a.membros, b.membros,
    'ordenar os membros faria a guarda mandar fundir duas constantes deliberadamente separadas');
});

caso('TC-GRD-S4: array com não-string não é conjunto de valores', () => {
  assert.strictEqual(superficie.conjuntosDe("const X = [a, 'b', 'c'];").length, 0);
});

caso('TC-GRD-S5: marcador só conta em COMENTÁRIO', () => {
  assert.strictEqual(superficie.marcadoresDe('  // PENDENTE-CONSUMIDOR(F5b): x').length, 1);
  assert.strictEqual(superficie.marcadoresDe(' * PENDENTE-CONSUMIDOR(F5b): x').length, 1);
  assert.strictEqual(superficie.marcadoresDe('msg(`PENDENTE-CONSUMIDOR(${f}) não existe`);').length, 0,
    'a linha que MONTA a mensagem da guarda não é um marcador — foi assim que ela se acusou');
});

caso('TC-GRD-S6: colunas saem do schema com entidade e nome', () => {
  const cols = superficie.colunasDe('entity E {\n  key ID : UUID;\n  nome : String(10);\n}\n');
  assert.deepStrictEqual(cols.map((c) => `${c.entidade}.${c.coluna}`), ['E.ID', 'E.nome']);
});

caso('TC-GRD-S7: `col:` é escrita e `.col` é leitura', () => {
  const so = superficie.ocorrenciasDeColuna('promptId', ["await INSERT.into(T).entries({ promptId: 'x' });"]);
  assert.ok(so.escrita > 0 && so.leitura === 0, `esperava só escrita, veio ${JSON.stringify(so)}`);
  const lida = superficie.ocorrenciasDeColuna('promptId', ['if (row.promptId) { usa(row.promptId); }']);
  assert.ok(lida.leitura > 0, `esperava leitura, veio ${JSON.stringify(lida)}`);
});

caso('TC-GRD-S8: as seis regras — cada uma acusa o seu, e nenhuma acusa o limpo', () => {
  const limpo = {
    rel: 'db/schema.cds',
    exportados: [{ rel: 'srv/a.js', nome: 'vivo', linha: 1 }],
    requires: { 'srv/a.js': [], 'srv/b.js': ['srv/a.js'] },
    usos: { 'srv/a.js': ['vivo'], 'srv/b.js': ['vivo'] },
    conjuntos: [{ rel: 'srv/a.js', nome: 'T', membros: ['x', 'y'], linha: 2 }],
    literais: [],
    testes: [{ rel: 'test/lib/test-a.js', descoberto: true, importado: false, temAssercao: true }],
    colunas: [{ entidade: 'E', coluna: 'c', linha: 3, escrita: 1, leitura: 1 }],
    marcadores: [{ rel: 'db/schema.cds', frente: 'F5b', linha: 4 }],
    isentos: [],
    frentes: { vivas: ['F5b'], arquivadas: ['F6'] },
    somenteArquivos: null,
  };
  assert.deepStrictEqual(superficie.verificar(limpo), []);

  const acusa = (patch, trecho) => {
    const saida = superficie.verificar({ ...limpo, ...patch });
    assert.ok(saida.length > 0, `a regra não acusou: ${trecho}`);
    assert.ok(saida.some((p) => p.includes(trecho)), `mensagem inesperada: ${saida.join(' | ')}`);
  };
  acusa({ usos: { 'srv/a.js': ['vivo'], 'srv/b.js': [] } }, 'nenhum módulo que importa');
  acusa({ literais: [{ rel: 'srv/c.js', nome: 'C', membros: ['x', 'y'], linha: 9 }] }, 'repete como literal');
  acusa({ testes: [{ rel: 'test/zz.js', descoberto: false, importado: false, temAssercao: true }] }, 'nenhum arquivo o importa');
  acusa({ testes: [{ rel: 'test/lib/test-a.js', descoberto: true, importado: false, temAssercao: false }] }, 'nenhuma asserção');
  acusa({ colunas: [{ entidade: 'E', coluna: 'c', linha: 3, escrita: 2, leitura: 0 }] }, 'lida em nenhum');
  acusa({ marcadores: [{ rel: 'db/schema.cds', frente: 'F6', linha: 4 }] }, 'frente já ARQUIVADA');
  acusa({ marcadores: [{ rel: 'db/schema.cds', frente: 'F-INEXISTENTE', linha: 4 }] }, 'não nomeia nenhuma frente');
});

caso('TC-GRD-S9: --diff restringe o relatório ao que o diff tocou', () => {
  const modelo = {
    rel: 'db/schema.cds',
    exportados: [{ rel: 'srv/a.js', nome: 'morto', linha: 1 }],
    requires: { 'srv/a.js': [], 'srv/b.js': ['srv/a.js'] },
    usos: { 'srv/a.js': [], 'srv/b.js': [] },
    conjuntos: [], literais: [], testes: [], colunas: [], marcadores: [],
    isentos: [], frentes: { vivas: [], arquivadas: [] },
    somenteArquivos: ['srv/c.js'],
  };
  assert.deepStrictEqual(superficie.verificar(modelo), [],
    'o símbolo está fora do diff e não pode entrar na triagem da entrega');
  assert.ok(superficie.verificar({ ...modelo, somenteArquivos: ['srv/a.js'] }).length === 1,
    'o símbolo DENTRO do diff tem de aparecer');
});

// ── As seis guardas de código (ETAPA 4) ─────────────────────────────────────

caso('TC-GRD-L1: `console` como VALOR é visto nas três formas; acesso membro não', () => {
  const fonte = [
    'const a = { logger: console };',
    'function f(logger = console) {}',
    'g(creds, console);',
    'console.log("isto é assunto do ESLint, não desta guarda");',
  ].join('\n');
  const usos = logger.usosComoValor(esqueleto.mascarar(fonte));
  assert.strictEqual(usos.length, 3, `esperava 3 usos como valor, veio ${JSON.stringify(usos)}`);
  assert.deepStrictEqual(usos.map((u) => u.linha), [1, 2, 3]);
});

caso('TC-GRD-L2: a isenção do logger exige MOTIVO escrito', () => {
  assert.ok(logger.isentaComMotivo('f(console); // logger-console-ok -- sonda de CLI'));
  assert.ok(!logger.isentaComMotivo('f(console); // logger-console-ok'),
    'isenção sem motivo é allowlist preventiva, e a §2.4 proíbe');
});

caso('TC-GRD-T1: `cds.tx` envolvente é fronteira; o escopo irmão não é', () => {
  const dentro = 'this.on("x", async () => { await cds.tx({ tenant }, async (tx) => { await SELECT.from(T); }); });';
  const fora = 'this.on("x", async () => { await cds.tx({ tenant }, async (tx) => { await tx.run(q); }); await SELECT.from(T); });';
  const iDentro = dentro.indexOf('await SELECT');
  const iFora = fora.lastIndexOf('await SELECT');
  assert.ok(txFronteira.sobTransacao(dentro, iDentro), 'consulta DENTRO do cds.tx foi dada como solta');
  assert.ok(!txFronteira.sobTransacao(fora, iFora), 'consulta em escopo IRMÃO passou como se estivesse na transação');
});

caso('TC-GRD-T2: a isenção vale na linha e no comentário colado acima', () => {
  const linhas = ['// tx-fronteira-ok -- leitura curta no before', 'await SELECT.from(T);'];
  assert.ok(txFronteira.temIsencao(linhas, 2));
  assert.ok(!txFronteira.temIsencao(['const x = 1;', 'await SELECT.from(T);'], 2));
});

caso('TC-GRD-B1: `_testables` reexportado NÃO é segunda declaração', () => {
  const fonte = 'const _testables = Object.freeze({ a, b });\nmodule.exports._testables = _testables;';
  const decls = testables.declaracoesDe(esqueleto.mascarar(fonte), fonte);
  assert.strictEqual(decls.length, 1, 'a reexportação do MESMO objeto virou segunda sede');
  assert.deepStrictEqual(decls[0].chaves.sort(), ['a', 'b']);
});

caso('TC-GRD-Q1: alias sem aspas é achado mesmo em coluna de agregação', () => {
  const lit = { texto: 'SELECT COUNT(*) AS n FROM t', indice: 0 };
  assert.deepStrictEqual(alias.aliasesNusDe(lit).map((a) => a.alias), ['n']);
  assert.deepStrictEqual(alias.aliasesNusDe({ texto: 'SELECT COUNT(*) AS "n" FROM t', indice: 0 }), []);
});

caso('TC-GRD-Q3: o extrator de literais não se perde em apóstrofo de comentário', () => {
  // Era o defeito real: lendo o CRU, o `'` de "as conversas dos colegas" abria
  // uma string fantasma e tudo depois dela virava literal — a guarda acusou 12
  // trechos de prosa em português como alias de SQL.
  const fonte = "// as conversas dos colegas\nconst q = 'SELECT COUNT(*) AS n FROM t';";
  const literais = alias.literaisDe(esqueleto.semComentarios(fonte));
  assert.strictEqual(literais.length, 1, `esperava 1 literal, veio ${JSON.stringify(literais)}`);
  assert.strictEqual(literais[0].texto, 'SELECT COUNT(*) AS n FROM t');
});

caso('TC-GRD-T3: os handlers do serviço são contados (é o piso da guarda de tx)', () => {
  const fonte = 'this.on("a", f); this.before("READ", g); this.after("b", h); srv.on("c", i);';
  assert.deepStrictEqual(txFronteira.handlersDe(fonte).map((h) => h.tipo), ['on', 'before', 'after']);
});

caso('TC-GRD-Q2: prosa fora de literal de SQL não vira alias', () => {
  const lit = { texto: 'texto qualquer AS palavra', indice: 0 };
  assert.deepStrictEqual(alias.aliasesNusDe(lit), [],
    'sem verbo SQL no literal, `AS` é só uma palavra');
});

caso('TC-GRD-W1: escrita por SDK é vista, e leitura não é', () => {
  const achados = escrita.escritasDe("await s.putStream({}); await s.getObject(k); await f({ method: 'POST' });");
  assert.deepStrictEqual(achados.map((e) => e.o_que), ['putStream', 'POST']);
});

caso('TC-GRD-V1: o nome da env é visto nas três formas de leitura', () => {
  const codigo = new Map([
    ['srv/a.js', 'const t = process.env.A_MS;'],
    ['srv/b.js', "const u = readPositiveIntEnv('B_MS', 10);"],
    ['srv/c.js', "const v = positiveIntEnv(env, 'C_MS', 10);"],
    ['srv/d.js', 'const w = env.D_MS;'],
  ]);
  const nomes = envParams.leiturasDe(codigo, ['A_MS', 'B_MS', 'C_MS', 'D_MS']).map((l) => l.env).sort();
  assert.deepStrictEqual(nomes, ['A_MS', 'B_MS', 'C_MS', 'D_MS'],
    'uma das formas de leitura ficou invisível — foi assim que 29 knobs viraram "sem leitura"');
});

caso('TC-GRD-V2: a linha do registro é lida com âncora e declaração de permissiva', () => {
  const md = [
    '| Env | Default | Unidade | Consumidor | Doc |',
    '|---|---|---|---|---|',
    '| `A_MS` | `1` | ms | `srv/a.js:12` — teto | [x](x.md) |',
    '| `B_MS` | `2` | ms | `srv/b.js:3` — leitura permissiva: o valor vem do broker | [x](x.md) |',
  ].join('\n');
  const knobs = envParams.knobsDe(md);
  assert.deepStrictEqual(knobs.map((k) => k.env), ['A_MS', 'B_MS']);
  assert.deepStrictEqual(knobs[0].ancoras, [{ rel: 'srv/a.js', linha: 12 }]);
  assert.strictEqual(knobs[0].permissivaDeclarada, false);
  assert.strictEqual(knobs[1].permissivaDeclarada, true);
});

caso('TC-GRD-P1: piso agregado sobre alternativa é acusado; número por arquivo não', () => {
  const agregado = { comando: 'grep -c "a\\|b\\|c" x.js', esperado: '6' };
  const porArquivo = { comando: 'grep -c "a\\|b" x.js y.js', esperado: '2 e 1' };
  const umSimbolo = { comando: 'grep -c "simbolo" x.js', esperado: '2' };
  assert.ok(prompts.pisoAgregado(agregado), 'alternativa com um número só passou');
  assert.ok(!prompts.pisoAgregado(porArquivo), 'contagem por arquivo foi tomada por agregado');
  assert.ok(!prompts.pisoAgregado(umSimbolo));
});

caso('TC-GRD-P2: a FAIXA `M-X-1..12` conta como doze ids enumerados', () => {
  const [e] = prompts.mutacoesDe('| 12 mutações M-AREA-1..12 com exit 1 |');
  assert.strictEqual(e.total, 12);
  assert.strictEqual(e.ids.length, 12, 'faixa contada como três ids acusaria quem enumerou certo');
});

caso('TC-GRD-P3: só a linha de TABELA de mutação cobra caso nomeado', () => {
  const daTabela = prompts.mutacoesDeclaradas('| M-1 | tira a guarda | TC-X-1 |');
  const daProsa = prompts.mutacoesDeclaradas('| F22 | Alta | a M-1 foi acusada primeiro pelo outro caminho |');
  assert.strictEqual(daTabela.length, 1);
  assert.deepStrictEqual(daTabela[0].casos, ['TC-X-1']);
  assert.strictEqual(daProsa.length, 0, 'linha de prosa que cita a mutação virou declaração');
});

caso('TC-GRD-P6: `juizosDe` só devolve bloco de juízo, e diz se a prova de máquina o acompanha', () => {
  // As três formas de abrir bloco de runtime, e o `only static` que não abre.
  const soEstatico = prompts.juizosDe('**Runtime:** n/a (only static) — docs.\n\n*Juízo do operador — x:*\n- [ ] tela\n');
  assert.strictEqual(soEstatico.length, 0, '`only static` abriu bloco e um juízo solto foi contado');

  const completo = prompts.juizosDe('**Runtime** (os dois blocos):\n\n*Prova de máquina — o agente executa:*\n- [ ] build → 0\n\n*Juízo do operador — só o que é gosto:*\n- [ ] tela: x (antes: y)\n\n---\n');
  assert.strictEqual(completo.length, 1);
  assert.strictEqual(completo[0].temMaquina, true, 'bloco com as duas listas foi lido como sem máquina');

  const soJuizo = prompts.juizosDe('**Runtime (obrigatória):**\n\n*Juízo do operador — só o que é gosto:*\n- [ ] tela: x\n\n## ETAPA 9\n');
  assert.strictEqual(soJuizo.length, 1);
  assert.strictEqual(soJuizo[0].temMaquina, false, 'juízo sem máquina passou como completo — é o caso que a regra (e) existe para acusar');

  const soMaquina = prompts.juizosDe('**Runtime:**\n\n*Prova de máquina:*\n- [ ] suíte → 0 fail\n\n---\n');
  assert.strictEqual(soMaquina.length, 0, 'bloco só de máquina não é juízo e não pode ser devolvido');
});

caso('TC-GRD-P4: `reexecutar` confere o grep declarado contra a árvore de hoje', () => {
  // Fixture de execução: documentos arquivados preservam a medição histórica
  // e não são contrato de contagem da árvore atual (testing.md §6).
  const fs = require('node:fs');
  const pasta = path.join(ROOT, 'temp');
  fs.mkdirSync(pasta, { recursive: true });
  const nome = `reexecutar-${process.pid}`;
  const alvo = path.join(pasta, `${nome}.txt`);
  const fixture = path.join(pasta, `${nome}.md`);
  const rel = path.relative(ROOT, fixture).split(path.sep).join('/');
  try {
    fs.writeFileSync(alvo, 'alvo\noutra linha\n');
    const comando = `grep -c '^alvo$' temp/${nome}.txt`;
    fs.writeFileSync(fixture, `# Fixture\n\nContagem discriminada.\n\n- [ ] \`${comando}\` → 1\n`);
    assert.deepStrictEqual(prompts.reexecutar(ROOT, rel), []);
    fs.writeFileSync(fixture, `# Fixture\n\nContagem discriminada.\n\n- [ ] \`${comando}\` → 2\n`);
    assert.strictEqual(prompts.reexecutar(ROOT, rel).length, 1, 'contagem incorreta foi aprovada');
  } finally {
    for (const arquivo of [fixture, alvo]) if (fs.existsSync(arquivo)) fs.unlinkSync(arquivo);
  }
});

caso('TC-GRD-X1: as sete guardas saem LIMPAS na árvore de hoje', () => {
  const casos = [
    ['check-env-params', envParams],
    ['check-console-logger', logger],
    ['check-tx-fronteira', txFronteira],
    ['check-testables', testables],
    ['check-alias-quotado', alias],
    ['check-escrita-em-conector', escrita],
    ['check-tipo-fora-do-adaptador', tipoForaDoAdaptador],
  ];
  for (const [nome, mod] of casos) {
    const problemas = mod.verificar(mod.coletar(ROOT));
    assert.deepStrictEqual(problemas, [], `${nome} acusa a árvore limpa:\n  ${problemas.join('\n  ')}`);
  }
});

if (falhas) {
  console.log(`\n  FALHA — ${falhas} caso(s) falharam.`);
  process.exit(1);
}
console.log('\n  OK — nenhum caso falhou.');
