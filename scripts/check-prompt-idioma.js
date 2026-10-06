#!/usr/bin/env node
'use strict';

/**
 * check-prompt-idioma.js — a instrução de língua vive PERTO de onde o modelo
 * começa a escrever, e não só no topo.
 *
 * POR QUE ISTO EXISTE (medido em 2026-09-28, no DEV deployado, com evidência
 * real e amostragem):
 * a instrução de língua escrita APENAS como regra do bloco `# system` perdia
 * para a inércia do inglês em **4 a 5 de 5 amostras** — sessão em `pt`, resposta
 * em inglês, com o trace gravando `locale: pt` sobre o texto errado, isto é,
 * afirmando uma conformidade que não houve. Reafirmá-la no fim do bloco
 * `# user`, imediatamente antes de o modelo escrever, levou a **0 de 5**.
 *
 * Na conversa o problema é PIOR do que na narrativa, por dois motivos medidos:
 * entre a regra do `# system` e o ponto de escrita entram até 16 mensagens de
 * histórico (até ~32.000 caracteres), e o histórico reapresenta as respostas
 * anteriores VERBATIM — a primeira resposta que sai em inglês vira, em todo
 * turno seguinte, um exemplo em inglês colado antes da pergunta nova. A deriva
 * deixa de ser aleatória e passa a ser **estado da conversa**.
 *
 * A correção foi aplicada primeiro a UM prompt e não propagada aos outros
 * quatro. Foi uma revisão adversarial que achou isso — nenhuma guarda deste
 * repositório lia `srv/ai/prompts/`. Esta guarda existe para que a lição não
 * volte a viver só como comentário no frontmatter de um arquivo.
 *
 * ── AS DUAS REGRAS, E POR QUE CADA UMA ──────────────────────────────────────
 *
 *  R1. Prompt cujo `# system` declara `{locale}` tem de declará-lo TAMBÉM no
 *      `# user`. É a regra medida.
 *  R2. E a declaração do `# user` tem de estar nas últimas linhas do bloco. Uma
 *      reafirmação no MEIO de um bloco longo é a mesma distância que a guarda
 *      existe para fechar — e o `# user` de conversa carrega contexto e
 *      transcrição, então "no bloco" não basta.
 *
 * ── O QUE ESTA GUARDA NÃO ALCANÇA, E QUEM ALCANÇA ───────────────────────────
 * Ela lê arquivo, então não sabe se o call site PASSA o valor. Esse é o outro
 * modo de falha, e ele é pior: `render` devolve intacto o `{x}` que não conhece
 * (o literal viaja ao modelo) e escreve a palavra `undefined` quando a chave
 * existe com valor indefinido. Quem fecha isso é a bancada, afirmando sobre o
 * payload REALMENTE enviado — `test/lib/test-ia-narrativa.js` (TC-IAN-5) e
 * `test/integration/test-ai-chat-surface.js`. As duas metades são necessárias.
 *
 * ── VERSÃO SUPERSEDIDA NÃO É JULGADA ────────────────────────────────────────
 * Só a versão MAIS ALTA de cada id é conferida. `chat-scoped.v1` existe como
 * histórico e não é carregado por ninguém; exigir dele a regra de hoje
 * obrigaria a editar um artefato que documenta o que rodou em produção, ou a
 * manter uma lista de exceções à mão — as duas piores que a regra automática.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIRETORIO = path.join('srv', 'ai', 'prompts');

/** O placeholder da língua, como o prompt-registry o resolve. */
const MARCA = '{locale}';

/**
 * Quantas linhas não vazias do fim do `# user` contam como "perto de onde o
 * modelo escreve". Três, e não uma: a reafirmação costuma vir depois da
 * instrução final ("Answer this question…"), com uma linha em branco no meio.
 */
const JANELA_DO_FIM = 3;

/** Piso anti-vacuidade: corpus abaixo disto é guarda sem o que medir. */
const PISO_DE_PROMPTS = 4;
/** Piso anti-vacuidade: nenhum prompt sujeito à regra é guarda inerte. */
const PISO_DE_SUJEITOS = 1;

/** `<id>.<versao>.md` → `{ id, versao }`; qualquer outro nome é ignorado. */
function nomeDoPrompt(arquivo) {
  const m = /^([a-z0-9-]+)\.(v\d+)\.md$/.exec(arquivo);
  return m ? { id: m[1], versao: m[2] } : null;
}

/** Os dois blocos do prompt. Frontmatter e o que vem antes do `# system` saem. */
function blocos(texto) {
  const linhas = String(texto).split(/\r?\n/);
  const iSystem = linhas.findIndex((l) => l.trim() === '# system');
  const iUser = linhas.findIndex((l) => l.trim() === '# user');
  if (iSystem < 0 || iUser < 0 || iUser < iSystem) return null;
  return {
    system: linhas.slice(iSystem + 1, iUser),
    user: linhas.slice(iUser + 1),
  };
}

/** A versão mais alta de cada id, pelo número depois do `v`. */
function ativos(arquivos) {
  const porId = new Map();
  for (const arquivo of arquivos) {
    const n = nomeDoPrompt(arquivo);
    if (!n) continue;
    const num = Number(n.versao.slice(1));
    const atual = porId.get(n.id);
    if (!atual || num > atual.num) porId.set(n.id, { arquivo, num, ...n });
  }
  return [...porId.values()].sort((a, b) => a.arquivo.localeCompare(b.arquivo));
}

/**
 * Julga UM prompt. Devolve `null` quando a regra não se aplica (o `# system`
 * não declara língua — é o caso do planner, cuja saída é JSON e não texto de
 * usuário) ou a razão da reprovação.
 */
function julgar(texto) {
  const b = blocos(texto);
  if (!b) return 'não tem os dois blocos `# system` e `# user`';
  if (!b.system.some((l) => l.includes(MARCA))) return null;   // regra não se aplica
  if (!b.user.some((l) => l.includes(MARCA))) {
    return `declara ${MARCA} no \`# system\` e NÃO no \`# user\``;
  }
  const naoVazias = b.user.map((l) => l.trim()).filter((l) => l !== '');
  const fim = naoVazias.slice(-JANELA_DO_FIM);
  if (!fim.some((l) => l.includes(MARCA))) {
    return `declara ${MARCA} no \`# user\`, mas longe do fim do bloco `
      + `(fora das últimas ${JANELA_DO_FIM} linhas não vazias) — é a mesma distância que a guarda fecha`;
  }
  return null;
}

/**
 * A guarda prova que MORDE antes de julgar (contrato de guarda §4.3).
 *
 * Positivo: prompt com língua só no `# system` é acusado, e prompt com a língua
 * no meio de um `# user` longo também. Negativo: o prompt corrigido passa, e o
 * prompt sem língua nenhuma (o do planner) NÃO é acusado — sem esse controle a
 * guarda reprovaria um arquivo que está certo.
 */
function selfTest() {
  let falhas = 0;
  const acusa = (msg) => { falhas += 1; process.stderr.write(`FAIL  self-test: ${msg}\n`); };

  const soNoSystem = ['---', 'id: x', '---', '', '# system', '', `Answer in ${MARCA}.`, '', '# user', '', 'CONTEXT:', '{context}', '', 'Answer it.'].join('\n');
  if (!julgar(soNoSystem)) acusa('prompt com a língua SÓ no `# system` passou');

  const corrigido = [...soNoSystem.split('\n'), '', `WRITE THE ANSWER IN: ${MARCA}`].join('\n');
  if (julgar(corrigido)) acusa(`o prompt CORRIGIDO foi acusado: ${julgar(corrigido)}`);

  const longeDoFim = ['---', 'id: x', '---', '', '# system', '', `Answer in ${MARCA}.`, '', '# user', '', `LANGUAGE: ${MARCA}`, '', 'CONTEXT:', '{context}', '', 'a', '', 'b', '', 'Answer it.'].join('\n');
  if (!julgar(longeDoFim)) acusa('prompt com a língua no MEIO de um `# user` longo passou');

  const semLingua = ['---', 'id: p', '---', '', '# system', '', 'Return JSON only.', '', '# user', '', '{question}'].join('\n');
  if (julgar(semLingua)) acusa(`prompt SEM língua (saída JSON) foi acusado: ${julgar(semLingua)}`);

  const semBlocos = '# system\n\nsó um bloco';
  if (!julgar(semBlocos)) acusa('prompt sem o bloco `# user` passou');

  // A escolha da versão ativa: `v10` é mais alta que `v9` (número, não string).
  const escolhidos = ativos(['x.v1.md', 'x.v9.md', 'x.v10.md', 'README.md']).map((a) => a.arquivo);
  if (escolhidos.length !== 1 || escolhidos[0] !== 'x.v10.md') {
    acusa(`a versão ativa foi escolhida por string, não por número: ${JSON.stringify(escolhidos)}`);
  }

  if (falhas) {
    process.stderr.write(`[check-prompt-idioma] self-test FALHOU — ${falhas} caso(s).\n`);
    process.exit(1);
  }
  console.log('[check-prompt-idioma] self-test OK — 3 mutação(ões) detectada(s), 3 controle(s) negativo(s) limpo(s)');
}

selfTest();

const dir = path.join(ROOT, DIRETORIO);
if (!fs.existsSync(dir)) {
  console.error(`[check-prompt-idioma] FALHA — diretório de prompts ausente: ${DIRETORIO.replace(/\\/g, '/')}`);
  process.exit(1);
}

const todos = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
const emVigor = ativos(todos);
if (emVigor.length < PISO_DE_PROMPTS) {
  console.error(`[check-prompt-idioma] FALHA — só ${emVigor.length} prompt(s) em vigor, piso ${PISO_DE_PROMPTS}: a guarda mediria o vácuo`);
  process.exit(1);
}

const reprovados = [];
let sujeitos = 0;
for (const p of emVigor) {
  const texto = fs.readFileSync(path.join(dir, p.arquivo), 'utf8');
  const b = blocos(texto);
  if (b && b.system.some((l) => l.includes(MARCA))) sujeitos += 1;
  const razao = julgar(texto);
  if (razao) reprovados.push({ arquivo: p.arquivo, razao });
}

if (sujeitos < PISO_DE_SUJEITOS) {
  console.error(`[check-prompt-idioma] FALHA — nenhum prompt em vigor declara ${MARCA}: a guarda está inerte`);
  process.exit(1);
}

if (!reprovados.length) {
  const superseditos = todos.length - emVigor.length;
  console.log(`[check-prompt-idioma] OK — ${sujeitos} de ${emVigor.length} prompt(s) em vigor reafirmam a língua no fim do \`# user\``
    + (superseditos ? ` (${superseditos} versão(ões) superseditas não julgadas)` : ''));
  process.exit(0);
}

console.error('[check-prompt-idioma] FALHA — a instrução de língua não chega perto de onde o modelo escreve:');
for (const r of reprovados) {
  console.error(`  • ${DIRETORIO.replace(/\\/g, '/')}/${r.arquivo}`);
  console.error(`      ${r.razao}`);
}
console.error(`\nMedido em 2026-09-28: língua só no \`# system\` saiu fora do idioma em 4–5 de 5 amostras;`);
console.error(`reafirmada no fim do \`# user\`, 0 de 5. Acrescente a linha no fim do bloco \`# user\` —`);
console.error(`e passe \`locale\` no \`render(tpl.user, …)\` do call site, senão o literal ${MARCA} viaja ao modelo.`);
process.exit(1);
