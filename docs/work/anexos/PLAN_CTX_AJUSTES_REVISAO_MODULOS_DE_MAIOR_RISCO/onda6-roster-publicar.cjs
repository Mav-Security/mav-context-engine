'use strict';
const fs = require('node:fs');
const path = require('node:path');
const dir = __dirname;
const ler = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const normas = ler('onda6-normas-roster.json');
const declaracoes = ler('onda6-declaracoes-roster.json');
const backend = ler('onda6-backend-provas.json');
const shell = ler('onda6-shell-provas.json');
if (normas.length !== 20 || declaracoes.length !== 72) throw Error('roster diverge de 20/72');
if (normas.some(x => x.estado !== 'concluído' || !x.prova || !x.sede) || declaracoes.some(x => x.estado !== 'concluído' || !x.prova || !x.sede)) throw Error('roster não está integralmente concluído');
const ids = new Set([...normas, ...declaracoes].map(x => x.id));
if (ids.size !== 92) throw Error('ID duplicado no roster');
const arquivo = name => {
  if (!fs.existsSync(path.join(dir, name))) throw Error('prova ausente: ' + name);
  return '[' + name + '](' + name + ')';
};
const linhas = [
  '# ONDA 6 — roster de execução',
  '',
  'Os 20 endurecimentos de norma e as 72 declarações estão concluídos por ID, com sede e prova local; as dez mutações prescritas executadas falharam e os controles restaurados passaram.',
  '',
  'As fontes estruturadas são o [roster de normas](onda6-normas-roster.json) e o [roster de declarações](onda6-declaracoes-roster.json). As linhas abaixo dão a sede de leitura; os JSON guardam origem, trecho, etapa, alvos e comando.',
  '',
  '## Normas (20/20)',
  '',
  '| ID | Origem | Sede | Etapa | Prova |',
  '|---|---|---|---:|---|'
];
for (const x of normas) linhas.push('| ' + x.id + ' | ' + x.origem + ' | `' + x.sede + '` | ' + x.etapa + ' | ' + arquivo(x.prova) + ' |');
linhas.push('', '## Declarações (72/72)', '', '| ID | Sede ou registro | Prova |', '|---|---|---|');
for (const x of declaracoes) linhas.push('| ' + x.id + ' | `' + x.sede + '` | ' + arquivo(x.prova) + ' |');
linhas.push('', '## Mutações executadas', '', 'Os controles de partida e as mutações têm comando e exit em [provas backend](onda6-backend-provas.json) e [provas shell](onda6-shell-provas.json). Cada stdout abaixo é integral; `exit=1` é a recusa esperada da árvore mutada e `exit=0` é o controle restaurado.', '', '| Mutação | Diagnóstico/caso que falhou | Mutado | Restaurado |', '|---|---|---|---|');
const casos = {
  'M-N6-1': 'TC-N6-UNICA; TC-N6-FRACAO-CONSUMIDOR',
  'M-N7-1': 'TC-N7-CERCA-TEXTO',
  'M-N11-1': 'TC-N11-REDE (ApiError e Core)',
  'M-N11-2': 'TC-N11-DETAILS (ApiError e Core)',
  'M-N11-3': 'TC-N11-CONFLICT (ApiError e Core)',
  'M-N17-1': 'TC-N17-TOAST-DELEGADO',
  'M-B-8b': 'TC-CEN-6',
  'M-B-8c': 'CP11',
  'M-N15-1': 'check-shared: redeclaração/duplicata',
  'M-N19-1': 'check-shared: fragmento local'
};
const todas = [...backend, ...shell];
for (const [nome, diagnostico] of Object.entries(casos)) {
  const mutado = todas.find(x => x.nome === nome);
  const restaurado = todas.find(x => x.nome === nome + '-restaurado');
  if (!mutado || !restaurado || mutado.exit !== 1 || restaurado.exit !== 0) throw Error(nome + ': desfecho diverge');
  const log = fs.readFileSync(path.join(dir, 'onda6-' + nome + '.txt'), 'utf8');
  if (!/FAIL|FALHA/.test(log)) throw Error(nome + ': stdout não mostra falha');
  linhas.push('| ' + nome + ' | ' + diagnostico + ' | ' + arquivo('onda6-' + nome + '.txt') + ' (`exit=1`) | ' + arquivo('onda6-' + nome + '-restaurado.txt') + ' (`exit=0`) |');
}
linhas.push('', 'A consolidação N16 foi aprovada como [ajuste documental](onda6-n16-ajuste-proposto.md), com [prova do contrato de busy](onda6-n16-busy-prova.json); nenhuma mutação ou mudança de controle foi inventada para esse item.', '');
fs.writeFileSync(path.join(dir, 'onda6-roster-execucao.md'), linhas.join('\n'), 'utf8');
console.log('roster publicado: 20 normas, 72 declarações, 10 mutações recusadas/restauradas');
