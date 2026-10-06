#!/usr/bin/env node
'use strict';

/**
 * check-prompt-validacoes.js — a validação que o PROMPT declara é conferível.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * A revisão mediu quatro validações estáticas que REPROVAM o que a própria
 * onda entregou (A83): `title String(120)` declarado com 1 acerto quando o
 * arquivo tinha 2, `readBoolEnv` idem, `set({ title` contando o comentário. A
 * validação existe para ser rodada; escrita errada, ela é pior que ausente —
 * quem a roda vê vermelho onde está certo e aprende a ignorá-la.
 *
 * E mediu também o outro lado: um Status que declara 18 mutações e enumera 14.
 *
 * ── AS QUATRO REGRAS, E ONDE CADA UMA RODA ──────────────────────────────────
 *   (b) (c) (d) são de TEXTO: valem para qualquer PROMPT, a qualquer hora, e
 *       por isso entram na cadeia `lint:docs`.
 *         (b) o total de mutações declarado casa com os ids `M-*` enumerados;
 *         (c) mutação declarada nomeia o caso que ela morde;
 *         (d) validação estática não usa alternativa `A\|B` com contagem
 *             agregada — um símbolo por grep, com número exato. Piso agregado
 *             passa verde com metade dos símbolos ausentes.
 *
 *   (a) é de ESTADO: re-executa os `grep -c` declarados e compara com o número
 *       escrito. Só faz sentido contra a árvore que o PROMPT já transformou, e
 *       por isso é OPT-IN:
 *
 *           node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_X.md
 *
 *       É a triagem da última ETAPA de todo PROMPT (TEMPLATE_PROMPT N+1.0).
 *       Rodá-la na cadeia acusaria todo PROMPT ainda não executado — cujas
 *       validações descrevem, de propósito, um estado que ainda não existe.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { criarGuarda, problema } = require('./lib/guarda');

/**
 * Corpus: os PROMPTs ABERTOS.
 *
 * `docs/work/done/` fica fora, e não por conveniência: o par arquivado é o
 * REGISTRO do que foi medido naquela data. Editá-lo para satisfazer uma guarda
 * escrita depois falsifica a medição — e é justamente o tipo de reescrita
 * retroativa que o processo proíbe. A guarda vale para o que ainda vai ser
 * executado e arquivado.
 */
const PASTAS = ['docs/work'];

/**
 * Piso anti-vacuidade: PROMPT nenhum lido é varredura quebrada. O piso é 1,
 * não 2: um único PROMPT ativo em `docs/work` é estado legítimo do repositório
 * (medido em 2026-10-06, quando o arquivamento do par de packs deixou só o
 * da porta push em curso) — o que a guarda tem de acusar é a varredura que
 * não lê NENHUM, nunca o portfólio pequeno.
 */
const PISO_PROMPTS = 1;

function listar(raiz) {
  const out = [];
  for (const pasta of PASTAS) {
    let nomes;
    try { nomes = fs.readdirSync(path.join(raiz, pasta)); } catch (_e) { continue; }
    for (const nome of nomes.sort()) {
      if (/^PROMPT_.*\.md$/.test(nome)) { out.push(`${pasta}/${nome}`); }
    }
  }
  return out;
}

/**
 * Validações estáticas declaradas: `grep -c "…" alvo` → esperado.
 *
 * O formato canônico do repositório é a linha de checklist com o comando em
 * crase e o esperado depois da seta.
 */
function validacoesDe(markdown) {
  const out = [];
  const linhas = markdown.split('\n');
  for (let i = 0; i < linhas.length; i += 1) {
    const linha = linhas[i];
    if (linha.indexOf('grep') === -1) { continue; }
    const m = linha.match(/`(grep -c[^`]*)`\s*(?:→|->)\s*([^;.]*)/);
    if (!m) { continue; }
    out.push({ linha: i + 1, comando: m[1].trim(), esperado: m[2].trim() });
  }
  return out;
}

/**
 * Enumerações de mutação: a LINHA que diz quantas são e lista os ids.
 *
 * A comparação é dentro da mesma linha de propósito. O documento inteiro fala
 * de mutação em muitos lugares ("as 12 mutações da onda", "40 mutações"), e
 * cruzar qualquer número com o total de ids do arquivo produz ruído. O defeito
 * que a revisão mediu é local: uma linha que promete 18 e lista 14.
 */
function mutacoesDe(markdown) {
  const out = [];
  const linhas = markdown.split('\n');
  for (let i = 0; i < linhas.length; i += 1) {
    const total = linhas[i].match(/(\d+)\s+muta[çc][õo]es/i);
    if (!total) { continue; }
    const ids = new Set(linhas[i].match(/\bM-[A-Za-z0-9-]*\d\b/g) || []);
    // A FAIXA é notação corrente e é enumeração: `M-AREA-1..12` são doze ids,
    // não três. Contá-los como três faria a guarda acusar quem enumerou certo.
    for (const faixa of linhas[i].matchAll(/\bM-([A-Za-z0-9-]*?)(\d+)\s*\.\.\s*(\d+)\b/g)) {
      const [, prefixo, de, ate] = faixa;
      for (let n = Number(de); n <= Number(ate); n += 1) { ids.add(`M-${prefixo}${n}`); }
    }
    if (!ids.size) { continue; }
    out.push({ linha: i + 1, total: Number(total[1]), ids: [...ids] });
  }
  return out;
}

/**
 * Linhas de TABELA DE MUTAÇÃO — a que começa pelo id — e o caso que cada uma
 * diz morder.
 *
 * A forma é o que distingue a declaração da menção: `| M-x | … | TC-y |` é a
 * tabela que promete a prova; uma linha de prosa que cita `M-x` no meio é outra
 * coisa, e cobrar caso dela seria ruído.
 */
function mutacoesDeclaradas(markdown) {
  const out = [];
  const linhas = markdown.split('\n');
  for (let i = 0; i < linhas.length; i += 1) {
    const m = linhas[i].match(/^\|\s*`?(M-[A-Za-z0-9-]*\d)`?\s*\|/);
    if (!m) { continue; }
    out.push({ linha: i + 1, id: m[1], casos: [...new Set(linhas[i].match(/\bTC-[A-Z0-9-]+\b/g) || [])] });
  }
  return out;
}

/**
 * (e) — cada bloco `**Runtime**` que traz `*Juízo do operador` também traz
 * `*Prova de máquina`? Sem o segundo, a ETAPA devolve ao operador o que a
 * máquina prova, e a entrega inteira volta a fechar pela palavra dele.
 * `n/a (only static)` não é bloco de runtime e não conta.
 */
function juizosDe(markdown) {
  const linhas = String(markdown).split('\n');
  const blocos = [];
  let atual = null;
  linhas.forEach((l, i) => {
    // `**Runtime**`, `**Runtime:** n/a` e `**Runtime (obrigatória):**` abrem
    // bloco; o `only static` fecha sem abrir.
    if (/^\*\*Runtime\b/.test(l)) {
      if (atual) { blocos.push(atual); }
      atual = /only static/.test(l) ? null : { linha: i + 1, temMaquina: false, temJuizo: false };
      return;
    }
    if (!atual) { return; }
    if (/^\*Prova de máquina/.test(l)) { atual.temMaquina = true; }
    if (/^\*Juízo do operador/.test(l)) { atual.temJuizo = true; }
    if (/^---\s*$/.test(l) || /^## /.test(l)) { blocos.push(atual); atual = null; }
  });
  if (atual) { blocos.push(atual); }
  return blocos.filter((b) => b.temJuizo);
}

function coletar(raiz) {
  const prompts = [];
  for (const rel of listar(raiz)) {
    const md = fs.readFileSync(path.join(raiz, rel), 'utf8');
    prompts.push({
      rel,
      validacoes: validacoesDe(md),
      enumeracoes: mutacoesDe(md),
      declaradas: mutacoesDeclaradas(md),
      juizos: juizosDe(md),
      linhas: md.split('\n').length,
    });
  }
  return { prompts, raiz };
}

/** O `grep -c` usa alternativa e espera UM número agregado? */
function pisoAgregado(v) {
  const temAlternativa = /\\\|/.test(v.comando) || /\|/.test(v.comando.replace(/\\\|/g, ''));
  if (!temAlternativa) { return false; }
  // `→ 2 e 1` (um número por arquivo) é contagem exata; `→ 6+` ou `→ 6` sobre
  // uma alternativa é piso agregado: metade dos símbolos pode faltar.
  const esperado = v.esperado.replace(/`/g, '').trim();
  return /^\d+\+?$/.test(esperado) || /^[≥>]=?\s*\d+$/.test(esperado);
}

function verificar(m) {
  const problemas = [];
  for (const p of m.prompts || []) {
    // (d) alternativa com contagem agregada.
    for (const v of p.validacoes || []) {
      if (pisoAgregado(v)) {
        problemas.push(problema(p.rel, v.linha,
          'validação estática com alternativa `A\\|B` e contagem agregada',
          'um grep por símbolo, com número exato — o agregado passa verde com metade dos símbolos ausentes'));
      }
    }
    // (c) mutação declarada nomeia o caso que ela morde.
    for (const d of p.declaradas || []) {
      if (d.casos.length) { continue; }
      problemas.push(problema(p.rel, d.linha,
        `a mutação \`${d.id}\` não nomeia o caso que ela tem de derrubar`,
        'escreva o id do caso (TC-…) na linha: mutação sem caso nomeado é promessa, e mutante equivalente passa por prova'));
    }
    // (b) o total declarado casa com os ids enumerados NA MESMA LINHA.
    for (const e of p.enumeracoes || []) {
      if (e.total === e.ids.length) { continue; }
      problemas.push(problema(p.rel, e.linha,
        `a linha promete ${e.total} mutações e enumera ${e.ids.length} id(s) \`M-*\``,
        'enumere cada mutação com id, ou corrija o total — número sem enumeração não é prova'));
    }
    // (e) bloco de juízo do operador sem bloco de prova de máquina.
    for (const j of p.juizos || []) {
      if (j.temMaquina) { continue; }
      problemas.push(problema(p.rel, j.linha,
        'bloco `Runtime` com juízo do operador e sem prova de máquina',
        'entrega de UX ainda tem controle que existe e clique que dispara — escreva o bloco *Prova de máquina* (PROMPT_GUIDE §5.4)'));
    }
  }
  return problemas;
}

/**
 * (a) — re-executa os `grep -c` do PROMPT contra a árvore de HOJE.
 *
 * `execFileSync` lança em exit ≠ 0, e o `grep` sai 1 quando não encontra nada:
 * "zero acertos" é resultado legítimo, não falha de execução.
 */
function reexecutar(raiz, rel) {
  const md = fs.readFileSync(path.join(raiz, rel), 'utf8');
  const problemas = [];
  for (const v of validacoesDe(md)) {
    const esperado = v.esperado.replace(/`/g, '').trim();
    if (!/^\d+$/.test(esperado)) { continue; }   // só o que é número exato
    let saida;
    const gitBash = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Git', 'bin', 'bash.exe');
    const bash = process.platform === 'win32' && fs.existsSync(gitBash) ? gitBash : 'bash';
    try {
      saida = execFileSync(bash, ['-c', v.comando], { cwd: raiz, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    } catch (e) {
      if (e.status !== 1 || !String(e.stdout || '').trim()) {
        problemas.push(problema(rel, v.linha, `não foi possível executar \`${v.comando}\``,
          'confira o shell e os arquivos do comando — falha de execução não é contagem zero'));
        continue;
      }
      saida = String(e.stdout);
    }
    const parcelas = saida.trim().split('\n').map(l => l.split(':').pop().trim());
    if (!parcelas.length || parcelas.some(p => !/^\d+$/.test(p))) {
      problemas.push(problema(rel, v.linha, `\`${v.comando}\` não devolveu contagem numérica`,
        'confira o comando — ausência de output não é contagem zero'));
      continue;
    }
    const obtido = parcelas.map(Number);
    const soma = obtido.reduce((a, b) => a + b, 0);
    if (String(soma) !== esperado) {
      problemas.push(problema(rel, v.linha,
        `\`${v.comando}\` declara ${esperado} e devolve ${soma}`,
        'corrija o número declarado ou a entrega — validação que reprova o que a própria onda entregou ensina a equipe a ignorá-la'));
    }
  }
  return problemas;
}

const PROMPT = (extra) => ({ rel: 'docs/work/PROMPT_X.md', validacoes: [], enumeracoes: [], declaradas: [], linhas: 10, ...extra });

const guarda = criarGuarda({
  nome: 'check-prompt-validacoes',
  coletar,
  verificar,
  piso: (m) => ((m.prompts || []).length < PISO_PROMPTS
    ? `só ${(m.prompts || []).length} PROMPT(s) no corpus, piso ${PISO_PROMPTS}: a varredura de docs/work perdeu o alvo`
    : null),
  sumario: (m) => `${m.prompts.length} PROMPT(s), ` +
    `${m.prompts.reduce((n, p) => n + p.validacoes.length, 0)} validação(ões) estática(s) declarada(s)`,
  ok: 'toda validação declarada é conferível, e todo total de mutações casa com a enumeração',
  casos: [
    {
      nome: '(d) alternativa com contagem agregada é acusada',
      modelo: { prompts: [PROMPT({ validacoes: [{ linha: 3, comando: 'grep -c "a\\|b\\|c" x.js', esperado: '6' }] })] },
      espera: 'acusa',
    },
    {
      nome: '(d) alternativa com piso explícito (`6+`) é acusada',
      modelo: { prompts: [PROMPT({ validacoes: [{ linha: 3, comando: 'grep -c "a\\|b" x.js', esperado: '6+' }] })] },
      espera: 'acusa',
    },
    {
      nome: '(b) total declarado que não casa com a enumeração é acusado',
      modelo: { prompts: [PROMPT({ enumeracoes: [{ linha: 9, total: 18, ids: ['M-1', 'M-2'] }] })] },
      espera: 'acusa',
    },
    {
      nome: '(c) mutação declarada sem caso nomeado é acusada',
      espera: 'acusa',
      modelo: { prompts: [PROMPT({ declaradas: [{ linha: 20, id: 'M-1', casos: [] }] })] },
    },
    {
      nome: 'controle: mutação que nomeia o caso passa',
      espera: 'limpo',
      modelo: { prompts: [PROMPT({ declaradas: [{ linha: 20, id: 'M-1', casos: ['TC-X-1'] }] })] },
    },
    {
      nome: 'controle: um símbolo por grep, com número exato',
      modelo: { prompts: [PROMPT({ validacoes: [{ linha: 3, comando: 'grep -c "simbolo" x.js', esperado: '2' }] })] },
      espera: 'limpo',
    },
    {
      nome: 'controle: alternativa com um número POR ARQUIVO (contagem exata)',
      modelo: { prompts: [PROMPT({ validacoes: [{ linha: 3, comando: 'grep -c "a\\|b" x.js y.js', esperado: '2 e 1' }] })] },
      espera: 'limpo',
    },
    {
      nome: 'controle: total de mutações que casa com a enumeração',
      modelo: { prompts: [PROMPT({ enumeracoes: [{ linha: 9, total: 2, ids: ['M-1', 'M-2'] }] })] },
      espera: 'limpo',
    },
    {
      nome: '(e) juízo do operador sem prova de máquina é acusado',
      modelo: { prompts: [PROMPT({ juizos: [{ linha: 30, temMaquina: false, temJuizo: true }] })] },
      espera: 'acusa',
    },
    {
      nome: 'controle: juízo com prova de máquina passa',
      modelo: { prompts: [PROMPT({ juizos: [{ linha: 30, temMaquina: true, temJuizo: true }] })] },
      espera: 'limpo',
    },
    {
      nome: 'controle: bloco só de máquina, sem juízo, passa',
      modelo: { prompts: [PROMPT({ juizos: [] })] },
      espera: 'limpo',
    },
  ],
});

module.exports = { verificar, validacoesDe, mutacoesDe, mutacoesDeclaradas, juizosDe, pisoAgregado, reexecutar, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  const iPrompt = process.argv.indexOf('--prompt');
  if (iPrompt !== -1) {
    const alvo = process.argv[iPrompt + 1];
    if (!alvo) {
      console.error('[check-prompt-validacoes] --prompt exige o caminho do PROMPT');
      process.exit(1);
    }
    if (!guarda.selfTest()) { process.exit(1); }
    const raiz = path.resolve(__dirname, '..');
    const problemas = reexecutar(raiz, alvo);
    if (problemas.length) {
      console.log(`[check-prompt-validacoes] FALHA — ${problemas.length} validação(ões) que não conferem:`);
      for (const p of problemas) { console.log('    ' + p); }
      process.exit(1);
    }
    console.log(`[check-prompt-validacoes] OK — as validações de ${alvo} conferem com a árvore de hoje.`);
    process.exit(0);
  }
  guarda.executar();
}
