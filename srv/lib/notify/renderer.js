'use strict';

/**
 * renderer.js — corpo do digest (HTML + texto) preenchendo o TEMPLATE do tenant
 * (ADR-0025). O layout veio do renderer da referência (harvest §1.5-②): tabela
 * de 560px com estilos inline, porque cliente de e-mail ignora `<style>` e CSS
 * externo.
 *
 * A divisão que dá nome ao arquivo: o template é a **moldura** (do produto ou do
 * cliente) e este módulo produz o **dado** — e todo dado passa por `escapeHtml`.
 * Nome de regra, ator e categoria vêm do log auditado de terceiro: interpolar
 * cru seria injeção de conteúdo no e-mail de todo destinatário.
 *
 * Lib **pura**: recebe achados já carregados e o HTML do template já lido do
 * banco; devolve `{subject, html, text, …}`. Sem banco, sem rede, sem fs.
 *
 * Regra do ADR-0006 §4 que o corpo respeita: **nada de anexo**. O digest lista
 * os achados; o link autenticado para a evidência chega com a UI (F7).
 */

const { escapeHtml } = require('./sanitize');

/** Cores por criticidade — mesma paleta da referência (aprovada em produção). */
const CRIT_COLOR = {
  CRITICAL: '#D32F2F',
  HIGH: '#F44336',
  MEDIUM: '#FF9800',
  LOW: '#4CAF50',
};

/**
 * Ordem de EXIBIÇÃO (ADR-0025 decisão 2): do menor para o maior — nas linhas da
 * tabela E nas células de resumo. O leitor desce a lista e a gravidade sobe.
 */
const CRIT_DISPLAY_ORDER = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

/**
 * Ordem de SEVERIDADE — existe só para achar o mais grave presente (o que vai
 * no assunto). É constante SEPARADA da de exibição de propósito: usar uma no
 * lugar da outra inverte a tabela ou anuncia o achado mais brando como manchete.
 */
const CRIT_SEVERITY = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/** Marcas dos blocos repetíveis do template (ADR-0025 §1, níveis 2 e 3). */
const ROW_BLOCK = ['<!-- ROW:START -->', '<!-- ROW:END -->'];
const CELL_BLOCK = ['<!-- CRITCELL:START -->', '<!-- CRITCELL:END -->'];

/**
 * Tokens do esqueleto cujo valor JÁ é HTML montado AQUI (não re-escapar).
 *
 * Lista FECHADA e exportada de propósito: é a única linha que separa "moldura
 * preenchida" de injeção de HTML no e-mail. Todo token novo aqui passa a ser
 * interpolado cru — `matrixName`, por exemplo, é texto do cliente e um teste
 * fixa este array justamente para o acréscimo não passar em silêncio.
 */
const RAW_TOKENS = ['summaryCells', 'findingsRows', 'moreRow'];

const FOOTER = 'Enviado automaticamente pelo MAV Context Engine. '
  + 'Este resumo não contém anexos — a evidência completa fica no produto.';

/**
 * Último recurso: cópia mínima do template oficial, embutida no código.
 *
 * Existe para o e-mail NUNCA deixar de sair por falta de moldura — tenant novo
 * antes do primeiro `pack-sync`, linha MANAGED apagada à mão, CUSTOM inválido.
 * Quem manda é sempre o arquivo `srv/templates/digest-email.v*.html`.
 */
const EMBEDDED_TEMPLATE =
  `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;font-family:Arial,sans-serif;padding:16px 0;"><tr><td align="center">`
  + `<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e2e8f0;">`
  + `<tr><td bgcolor="#1e3a5f" style="padding:10px 14px;color:#fff;font-size:15px;font-weight:700;">MAV Context Engine — {{matrixName}}</td></tr>`
  + `<tr><td style="padding:6px 16px;font-size:11px;color:#64748b;border-bottom:1px solid #e2e8f0;">{{count}} achado(s) · {{periodFrom}} → {{periodTo}}</td></tr>`
  + `<tr><td style="padding:10px 16px;border-bottom:1px solid #e2e8f0;"><table width="100%" cellpadding="0" cellspacing="2"><tr>`
  + `<!-- CRITCELL:START -->`
  + `<td width="25%" bgcolor="{{critColor}}" style="color:#fff;padding:6px;font-weight:600;font-size:12px;text-align:center;">{{critLabel}}<br>{{critCount}}</td>`
  + `<!-- CRITCELL:END -->`
  + `{{summaryCells}}</tr></table></td></tr>`
  + `<tr><td style="padding:0 8px;"><table width="100%" cellpadding="0" cellspacing="0">`
  + `<!-- ROW:START -->`
  + `<tr>`
  + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;"><span style="display:inline-block;padding:1px 6px;border-radius:3px;color:#fff;font-size:10px;font-weight:700;background:{{critColor}};">{{criticality}}</span></td>`
  + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:600;">{{ruleName}}</td>`
  + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;font-family:monospace;">{{eventType}}</td>`
  + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;">{{actor}}</td>`
  + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#64748b;white-space:nowrap;">{{occurredAt}}</td>`
  + `</tr>`
  + `<!-- ROW:END -->`
  + `{{findingsRows}}{{moreRow}}</table></td></tr>`
  + `<tr><td style="padding:10px 16px;font-size:11px;color:#94a3b8;border-top:1px solid #e2e8f0;">{{footer}}</td></tr>`
  + `</table></td></tr></table>`;

/**
 * Recorta o molde entre as marcas e devolve o esqueleto SEM ele — o bloco é
 * gabarito, não conteúdo: deixá-lo no esqueleto renderia uma linha fantasma com
 * os tokens à mostra.
 */
function cutBlock(html, [startMark, endMark]) {
  const start = html.indexOf(startMark);
  const end = start === -1 ? -1 : html.indexOf(endMark, start + startMark.length);
  if (start === -1 || end === -1) return { mould: null, skeleton: html };
  return {
    mould: html.slice(start + startMark.length, end).trim(),
    skeleton: html.slice(0, start) + html.slice(end + endMark.length),
  };
}

/**
 * Descarta o comentário de CABEÇALHO do template (a documentação de tokens que
 * o arquivo oficial carrega no topo).
 *
 * Não é higiene estética: essa documentação CITA os tokens (`{{findingsRows}}`,
 * `{{summaryCells}}`…) e o preenchimento os acharia lá dentro — cada e-mail
 * sairia com uma segunda cópia de todas as linhas escondida num comentário.
 * Comentário condicional (`<!--[if mso]`) é poupado: é marcação de e-mail, não
 * documentação.
 */
function stripLeadingComment(html) {
  const trimmed = String(html).replace(/^\s+/, '');
  if (!trimmed.startsWith('<!--') || trimmed.startsWith('<!--[')) return html;
  const end = trimmed.indexOf('-->');
  return end === -1 ? html : trimmed.slice(end + 3);
}

/** Esqueleto e moldes do template embutido — recortados uma vez só. */
const EMBEDDED = (() => {
  const row = cutBlock(EMBEDDED_TEMPLATE, ROW_BLOCK);
  const cell = cutBlock(row.skeleton, CELL_BLOCK);
  return { skeleton: cell.skeleton, rowMould: row.mould, cellMould: cell.mould };
})();

/**
 * Substitui `{{tokens}}`. Tudo passa por `escapeHtml`, exceto os tokens de
 * `raw` (HTML que ESTE módulo montou).
 *
 * Token sem valor fica LITERAL no resultado, de propósito: denuncia o contrato
 * quebrado no template em vez de virar "undefined" no meio do e-mail — mesma
 * política do interpolate de `errors.js`.
 */
function fill(template, values, raw = []) {
  return String(template).replace(/\{\{(\w+)\}\}/g, (whole, key) => {
    const value = values[key];
    if (value === undefined || value === null) return whole;
    return raw.includes(key) ? String(value) : escapeHtml(value);
  });
}

/** Extrai campos de exibição do JSON normalizado, sem confiar em nenhum deles. */
function displayOf(finding) {
  let n = {};
  try { n = JSON.parse(finding.normalized || '{}'); } catch { n = {}; }
  return {
    ruleName: finding.ruleName || '(regra removida)',
    criticality: CRIT_DISPLAY_ORDER.includes(finding.criticality) ? finding.criticality : 'MEDIUM',
    eventType: n.eventType || n.category || '—',
    actor: finding.actorId || n.actorId || '—',
    occurredAt: finding.occurredAt || '',
  };
}

/** `2026-08-08T15:51:24.802Z` → `08/08 15:51 UTC` (curto, sem lib de data). */
function shortTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

/**
 * Renderiza o digest de UMA matriz.
 *
 * @param {object} input
 *   - findings: [{ ID, criticality, ruleName, actorId, occurredAt, normalized }]
 *   - totalPending: total de achados da matriz no claim (para o "e mais N")
 *   - matrixName: nome da matriz (assunto e cabeçalho)
 *   - periodFrom/periodTo: janela coberta (ISO)
 *   - template: HTML do template escolhido; ausente/sem `{{findingsRows}}` → embutido
 * @returns {{subject, html, text, counts, shown, hidden}}
 */
function renderDigest({
  findings = [],
  totalPending = findings.length,
  matrixName,
  periodFrom,
  periodTo,
  template,
  logger = console,
} = {}) {
  const rows = findings.map(displayOf)
    .sort((a, b) => CRIT_DISPLAY_ORDER.indexOf(a.criticality) - CRIT_DISPLAY_ORDER.indexOf(b.criticality));

  const counts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const r of rows) counts[r.criticality]++;

  const hidden = Math.max(0, Number(totalPending) - rows.length);
  const top = CRIT_SEVERITY.find((c) => counts[c] > 0) || 'LOW';
  const label = matrixName ? `${matrixName} — ` : '';
  const subject = `[MAV Context Engine] ${label}${rows.length} achado(s)${rows.length ? ` · ${top}` : ''}`;
  const heading = matrixName || 'resumo de achados';

  // ── Moldura ─────────────────────────────────────────────────────────────
  let source = typeof template === 'string' ? template : '';
  if (!source.includes('{{findingsRows}}')) {
    logger.warn?.(source
      ? '[renderer] template sem {{findingsRows}} — usando o embutido'
      : '[renderer] sem template no banco — usando o embutido');
    source = '';
  }
  let skeleton = EMBEDDED.skeleton;
  let rowMould = EMBEDDED.rowMould;
  let cellMould = EMBEDDED.cellMould;
  if (source) {
    const cutRow = cutBlock(stripLeadingComment(source), ROW_BLOCK);
    const cutCell = cutBlock(cutRow.skeleton, CELL_BLOCK);
    skeleton = cutCell.skeleton;
    // Template do cliente pode ter o token e não o molde: cai no molde embutido
    // em vez de mandar e-mail sem linha nenhuma.
    rowMould = cutRow.mould || EMBEDDED.rowMould;
    cellMould = cutCell.mould || EMBEDDED.cellMould;
  }

  // ── HTML ────────────────────────────────────────────────────────────────
  const findingsRows = rows.map((r) => fill(rowMould, {
    criticality: r.criticality,
    critColor: CRIT_COLOR[r.criticality],
    ruleName: r.ruleName,
    eventType: r.eventType,
    actor: r.actor,
    occurredAt: shortTime(r.occurredAt),
  })).join('');

  const summaryCells = CRIT_DISPLAY_ORDER.map((c) => fill(cellMould, {
    critLabel: c,
    critColor: CRIT_COLOR[c],
    critCount: counts[c],
  })).join('');

  const moreRow = hidden
    ? `<tr><td colspan="5" style="padding:8px;font-size:12px;color:#64748b;">…e mais ${hidden} achado(s) neste período — chegam no próximo resumo.</td></tr>`
    : '';

  const html = fill(skeleton, {
    subject,
    matrixName: heading,
    periodFrom: shortTime(periodFrom),
    periodTo: shortTime(periodTo),
    count: rows.length,
    summaryCells,
    findingsRows,
    moreRow,
    footer: FOOTER,
  }, RAW_TOKENS);

  // ── Texto (multipart/alternative — cliente sem HTML lê o mesmo conteúdo) ──
  const textRows = rows.map((r) =>
    `- [${r.criticality}] ${r.ruleName} | ${r.eventType} | ${r.actor} | ${shortTime(r.occurredAt)}`
  ).join('\n');
  const text =
    `MAV Context Engine — ${heading}\n`
    + `${shortTime(periodFrom)} → ${shortTime(periodTo)}\n`
    + `${CRIT_DISPLAY_ORDER.map((c) => `${c}: ${counts[c]}`).join('  ')}\n\n`
    + (textRows || '(sem achados)')
    + (hidden ? `\n…e mais ${hidden} achado(s) neste período.` : '')
    + `\n\n${FOOTER}`;

  return { subject, html, text, counts, shown: rows.length, hidden };
}

module.exports = {
  renderDigest, shortTime, cutBlock, fill, stripLeadingComment,
  CRIT_COLOR, CRIT_DISPLAY_ORDER, CRIT_SEVERITY, RAW_TOKENS,
  EMBEDDED_TEMPLATE, FOOTER,
};
