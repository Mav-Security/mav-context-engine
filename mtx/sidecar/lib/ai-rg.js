'use strict';

/**
 * ai-rg.js — best-effort do resource group POR TENANT no AI Core (IA-F0,
 * ADR-0011 r.3), lado SIDECAR.
 *
 * POR QUE um mini-cliente próprio e não `srv/lib/ai/resource-groups.js`: o
 * sidecar deploya de `gen/mtx/sidecar` — raiz de build própria que NÃO enxerga
 * `srv/` (fronteira de empacotamento medida em 2026-09-02). É o MESMO padrão
 * do `platform.js` deste diretório: o sidecar carrega a própria mini-lib para
 * o seu lado do contrato. A GARANTIA de existência do RG não é daqui: é o
 * `ensureResourceGroup` da primeira chamada de IA, no srv — este hook só
 * antecipa o trabalho no momento da assinatura.
 *
 * Caminho: binding `mav-ctx-destination` (VCAP) → token do Destination
 * Service → "find one destination" `mav-ctx-aicore` (o serviço resolve o
 * OAuth da destination e devolve `authTokens`) → POST/DELETE do RG no AI API.
 * Tudo best-effort: QUALQUER falha loga warn e retorna false — falha de
 * anotação nunca derruba assinatura nem purge (regra da F1, lifecycle.js).
 */

const TIMEOUT_MS = 15000;
const AI_DESTINATION = 'mav-ctx-aicore';

function rgIdOf(tenant) { return `ctx-${tenant}`; }

/** Credenciais do serviço `destination` no VCAP_SERVICES (label oficial). */
function destinationServiceCredentials(env = process.env) {
  try {
    const vcap = JSON.parse(env.VCAP_SERVICES || '{}');
    const inst = (vcap.destination || [])[0];
    return (inst && inst.credentials) || null;
  } catch { return null; }
}

async function fetchJson(url, opts = {}) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const texto = await r.text();
  let dados;
  try { dados = JSON.parse(texto); } catch { dados = texto.slice(0, 200); }
  return { status: r.status, dados };
}

/** Destination resolvida (config + token OAuth) via Destination Service. */
async function resolveAiDestination(logger) {
  const creds = destinationServiceCredentials();
  if (!creds || !creds.uri || !creds.clientid) {
    logger.warn?.('[ai-rg] binding do Destination Service ausente no VCAP — delegando ao ensure da 1ª chamada');
    return null;
  }
  const basic = Buffer.from(`${creds.clientid}:${creds.clientsecret}`).toString('base64');
  const tk = await fetchJson(`${creds.url}/oauth/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!tk.dados || !tk.dados.access_token) {
    logger.warn?.(`[ai-rg] token do Destination Service falhou (HTTP ${tk.status})`);
    return null;
  }
  const dest = await fetchJson(
    `${creds.uri}/destination-configuration/v1/destinations/${AI_DESTINATION}`,
    { headers: { Authorization: `Bearer ${tk.dados.access_token}` } },
  );
  const cfg = dest.dados && dest.dados.destinationConfiguration;
  const tok = dest.dados && dest.dados.authTokens && dest.dados.authTokens[0];
  if (!cfg || !cfg.URL || !tok || !tok.value || tok.error) {
    logger.warn?.(`[ai-rg] destination '${AI_DESTINATION}' não resolveu (HTTP ${dest.status}${tok && tok.error ? `, ${tok.error}` : ''})`);
    return null;
  }
  return { url: cfg.URL, bearer: tok.value };
}

/** Cria (best-effort) o RG do tenant. 409 = já existe = sucesso. */
async function ensure(tenant, logger = console) {
  if (!tenant) return false;
  try {
    const d = await resolveAiDestination(logger);
    if (!d) return false;
    const r = await fetchJson(`${d.url}/v2/admin/resourceGroups`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${d.bearer}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ resourceGroupId: rgIdOf(tenant) }),
    });
    if (r.status < 300 || r.status === 409) {
      logger.info?.(`[ai-rg] resource group ${rgIdOf(tenant)} garantido (HTTP ${r.status})`);
      return true;
    }
    logger.warn?.(`[ai-rg] criação do RG ${rgIdOf(tenant)} falhou (HTTP ${r.status}: ${JSON.stringify(r.dados).slice(0, 150)})`);
    return false;
  } catch (e) {
    logger.warn?.(`[ai-rg] ensure(${tenant}) falhou: ${e.message}`);
    return false;
  }
}

/** Remove (best-effort) o RG no pacote de encerramento. 404 = já não existe. */
async function remove(tenant, logger = console) {
  if (!tenant) return false;
  try {
    const d = await resolveAiDestination(logger);
    if (!d) return false;
    const r = await fetchJson(`${d.url}/v2/admin/resourceGroups/${encodeURIComponent(rgIdOf(tenant))}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${d.bearer}` },
    });
    if (r.status < 300 || r.status === 404) {
      logger.info?.(`[ai-rg] resource group ${rgIdOf(tenant)} removido (HTTP ${r.status})`);
      return true;
    }
    logger.warn?.(`[ai-rg] remoção do RG ${rgIdOf(tenant)} falhou (HTTP ${r.status}) — órfão fica para limpeza manual (runbook §6)`);
    return false;
  } catch (e) {
    logger.warn?.(`[ai-rg] remove(${tenant}) falhou: ${e.message}`);
    return false;
  }
}

module.exports = { ensure, remove, rgIdOf, _destinationServiceCredentials: destinationServiceCredentials };
