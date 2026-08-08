'use strict';

/**
 * renderer.js — corpo do digest (HTML + texto), adaptado do renderer da
 * referência (harvest §1.5-②): tabela de 560px com estilos inline, porque
 * cliente de e-mail ignora `<style>` e CSS externo.
 *
 * Lib **pura**: recebe achados já carregados e devolve `{subject, html, text}`.
 * Sem banco, sem rede, sem i18n multi-idioma (pt-BR na v1 — bundle por idioma
 * entra quando houver preferência de idioma por tenant; até lá seria
 * infraestrutura sem consumidor).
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

/** Ordem de exibição: o que importa primeiro (o leitor lê 3 linhas, não 50). */
const CRIT_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/** Extrai campos de exibição do JSON normalizado, sem confiar em nenhum deles. */
function displayOf(finding) {
  let n = {};
  try { n = JSON.parse(finding.normalized || '{}'); } catch { n = {}; }
  return {
    ruleName: finding.ruleName || '(regra removida)',
    criticality: CRIT_ORDER.includes(finding.criticality) ? finding.criticality : 'MEDIUM',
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
 * Renderiza o digest.
 *
 * @param {object} input
 *   - findings: [{ ID, criticality, ruleName, actorId, occurredAt, normalized }]
 *   - totalPending: total de achados NEW no momento do claim (para o "e mais N")
 *   - tenantLabel: identificação do assinante no assunto (subdomain, se houver)
 * @returns {{subject: string, html: string, text: string, counts: object}}
 */
function renderDigest({ findings = [], totalPending = findings.length, tenantLabel } = {}) {
  const rows = findings.map(displayOf)
    .sort((a, b) => CRIT_ORDER.indexOf(a.criticality) - CRIT_ORDER.indexOf(b.criticality));

  const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
  for (const r of rows) counts[r.criticality]++;

  const hidden = Math.max(0, Number(totalPending) - rows.length);
  const top = CRIT_ORDER.find((c) => counts[c] > 0) || 'LOW';
  const label = tenantLabel ? ` — ${tenantLabel}` : '';
  const subject = `[MAV Context Engine] ${rows.length} achado(s)${rows.length ? ` · ${top}` : ''}${label}`;

  // ── HTML ────────────────────────────────────────────────────────────────
  const critCells = CRIT_ORDER.map((c) =>
    `<td width="25%" bgcolor="${CRIT_COLOR[c]}" style="color:#fff;padding:6px;font-weight:600;font-size:12px;text-align:center;">`
    + `${escapeHtml(c)}<br>${counts[c]}</td>`
  ).join('');

  const bodyRows = rows.map((r) =>
    `<tr>`
    + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;">`
    + `<span style="display:inline-block;padding:1px 6px;border-radius:3px;color:#fff;font-size:10px;font-weight:700;background:${CRIT_COLOR[r.criticality]};">${escapeHtml(r.criticality)}</span></td>`
    + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;font-weight:600;">${escapeHtml(r.ruleName)}</td>`
    + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;font-family:monospace;">${escapeHtml(r.eventType)}</td>`
    + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(r.actor)}</td>`
    + `<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;color:#64748b;white-space:nowrap;">${escapeHtml(shortTime(r.occurredAt))}</td>`
    + `</tr>`
  ).join('');

  const more = hidden
    ? `<tr><td colspan="5" style="padding:8px;font-size:12px;color:#64748b;">…e mais ${hidden} achado(s) neste período — chegam no próximo resumo.</td></tr>`
    : '';

  const html =
    `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;font-family:Arial,sans-serif;padding:16px 0;"><tr><td align="center">`
    + `<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e2e8f0;">`
    + `<tr><td bgcolor="#1e3a5f" style="padding:10px 14px;color:#fff;font-size:15px;font-weight:700;">MAV Context Engine — resumo de achados</td></tr>`
    + `<tr><td style="padding:10px 16px;border-bottom:1px solid #e2e8f0;">`
    + `<table width="100%" cellpadding="0" cellspacing="2"><tr>${critCells}</tr></table></td></tr>`
    + `<tr><td style="padding:0 8px;"><table width="100%" cellpadding="0" cellspacing="0">${bodyRows}${more}</table></td></tr>`
    + `<tr><td style="padding:10px 16px;font-size:11px;color:#94a3b8;border-top:1px solid #e2e8f0;">`
    + `Enviado automaticamente pelo MAV Context Engine. Este resumo não contém anexos — a evidência completa fica no produto.</td></tr>`
    + `</table></td></tr></table>`;

  // ── Texto (multipart/alternative — cliente sem HTML lê o mesmo conteúdo) ──
  const textRows = rows.map((r) =>
    `- [${r.criticality}] ${r.ruleName} | ${r.eventType} | ${r.actor} | ${shortTime(r.occurredAt)}`
  ).join('\n');
  const text =
    `MAV Context Engine — resumo de achados\n`
    + `${CRIT_ORDER.map((c) => `${c}: ${counts[c]}`).join('  ')}\n\n`
    + (textRows || '(sem achados)')
    + (hidden ? `\n…e mais ${hidden} achado(s) neste período.` : '')
    + `\n\nEnviado automaticamente. Sem anexos — a evidência completa fica no produto.`;

  return { subject, html, text, counts, shown: rows.length, hidden };
}

module.exports = { renderDigest, CRIT_COLOR, CRIT_ORDER, shortTime };
