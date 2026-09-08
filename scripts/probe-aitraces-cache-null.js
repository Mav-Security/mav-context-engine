#!/usr/bin/env node
'use strict';

/**
 * probe-aitraces-cache-null.js — o DETECTOR de dialeto da UNIQUE `cache` de
 * `AiTraces`, contra o HANA REAL do container do assinante.
 *
 * POR QUE ELE NÃO PODE VIRAR CASO DE SUÍTE
 * ────────────────────────────────────────
 * O que ele mede só existe no HANA: **o nulo PARTICIPA de uma chave única
 * multicoluna sempre que alguma das outras colunas está preenchida**. No SQLite
 * — o dialeto em que `npm test` roda — nulo é distinto, a colisão não acontece e
 * qualquer caso escrito lá passa VERDE sobre o defeito. Foi exatamente assim que
 * a colisão do 2º turno atravessou uma entrega inteira com a suíte verde.
 *
 * Rodar isto na suíte exigiria um HANA e uma credencial de tenant: `npm test` é
 * Node puro, sem banco e sem rede, e amarrá-lo a um container deployado tornaria
 * a suíte inteira refém da disponibilidade do DEV. Por isso a bateria de suíte
 * (`test/lib/test-ia-conversa.js`, TC-IAC2-41) mede a TUPLA QUE O PRODUTO ENVIA
 * — independente de dialeto — e o veredito do dialeto vive aqui.
 *
 * O QUE ELE PROVA — três medições, todas em TRANSAÇÃO ABORTADA
 * ───────────────────────────────────────────────────────────
 *   D1 (o detector)  dois traces de CHAT — `finding` NULO, mesma tupla
 *                    [promptId, promptVersion, contextHash, locale] — com
 *                    `cacheKey` DISTINTO (o ID de cada linha, como o handler
 *                    grava) têm de ser ACEITOS. Antes da coluna, o 2º INSERT
 *                    devolvia `code 301 ... unique constraint violated:
 *                    Table(MAV_CONTEXT_AITRACES), Index(MAV_CONTEXT_AITRACES_CACHE)
 *                    ... value=';11,chat-scoped;2,v1;64,7d0ef26055…'` — e o `;`
 *                    inicial era o `finding` nulo ocupando a sua posição.
 *
 *   D2 (controle ANTI-VÁCUO)  as MESMAS duas linhas com `cacheKey` IGUAL têm de
 *                    ser RECUSADAS. Sem este controle, "ACEITO" em D1 também
 *                    seria a resposta de um container onde o índice sequer
 *                    existe (o modo de falha do `resources.tgz`, que já custou
 *                    um deploy verde sem coluna nenhuma no assinante). É D2 que
 *                    prova as duas coisas de uma vez: o índice está lá, e o nulo
 *                    de `finding` NÃO isenta a linha.
 *
 *   D3 (o árbitro que a migração preservou)  dois traces de EXPLAIN — `finding`
 *                    preenchido, `cacheKey` = `contextHash` nos dois, como a
 *                    superfície grava — têm de ser RECUSADOS. É o árbitro de
 *                    dois cliques SIMULTÂNEOS no mesmo achado, que nenhum
 *                    pré-check de service alcança (ADR-0030, janela TOCTOU) e
 *                    que a coluna nova não podia ter desligado.
 *
 * NADA É PERSISTIDO: cada medição roda dentro de um `cds.tx` que termina em
 * exceção deliberada, então o container do assinante volta ao estado anterior
 * mesmo quando o probe falha ou é interrompido. Este probe não escreve, não
 * apaga e não lê dado de cliente — só linhas sintéticas suas, e só dentro de
 * transações que ele mesmo aborta.
 *
 * COMO RODAR — a linha inteira, porque cada pedaço dela custou uma tentativa:
 *
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *   cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-cache.js; cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production \
 *      /home/vcap/deps/0/bin/node /tmp/probe-cache.js $TENANT" \
 *     < scripts/probe-aitraces-cache-null.js
 *
 * Os quatro detalhes que NÃO são opcionais:
 *   • `scripts/` NÃO viaja no pacote (o droplet tem só `srv/`, `_i18n/`,
 *     `node_modules/`) — por isso o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: o caminho é `/home/vcap/deps/0/bin/node`;
 *   • `cf ssh` NÃO herda `NODE_ENV`/`CDS_ENV` da app — sem forçar o perfil, o CAP
 *     resolve `db` para `@cap-js/sqlite` e o probe mede um SQLite vazio em
 *     memória achando que mediu o HANA. Isto é pior que não rodar: D1 passa por
 *     vácuo, e é o dialeto errado que responde. D2 existe também para pegar isso;
 *   • `mav-ctx-srv`, nunca o worker: o worker não tem SSH habilitado.
 *
 * Duas armadilhas deste ambiente, e como estão tratadas aqui:
 *   1. `cds.model` precisa estar LINKADO ANTES do `connect`. Sem isso as colunas
 *      voltam em MAIÚSCULAS e o probe mede o vácuo — verde sem ter olhado nada.
 *   2. `db.run` CRU resolve tenant `undefined` no HANA. Toda escrita passa por
 *      `cds.tx({ tenant })`.
 *
 * Contrato de saída: `OK — ...` e exit 0, ou `FALHA — ...` e exit 1.
 */

const path = require('node:path');
const APP = process.env.APP_HOME || '/home/vcap/app';
const cds = require(path.join(APP, 'node_modules/@sap/cds'));

const ENT_TRACES = 'mav.context.AiTraces';
const diga = (s) => process.stdout.write(s + '\n');

let falhas = 0;
function conferir(nome, cond, detalhe) {
  if (cond) diga(`  ok   ${nome}`);
  else { falhas += 1; diga(`FALHA  ${nome}${detalhe ? ': ' + detalhe : ''}`); }
}

/** Marca própria do probe — nenhuma linha real do produto usa este prompt. */
const MARCA = 'probe-cachekey';
const HASH = 'p'.repeat(8) + '0123456789abcdef'.repeat(3) + '00000000';   // 64 chars, estável
const AGORA = () => new Date().toISOString();

/** Uma linha de trace COMPLETA (todas as colunas `not null` do schema). */
function linha({ id, finding = null, cacheKey, locale = 'en' }) {
  return {
    ID: id,
    finding_ID: finding,
    operation: MARCA,
    promptId: MARCA,
    promptVersion: 'v1',
    model: MARCA,
    contextHash: HASH,
    cacheKey,
    maskingProfile: 'catalog-v1',
    locale,
    outcome: 'OK',
    createdBy: MARCA,
    createdAt: AGORA(),
  };
}

/**
 * Insere as duas linhas numa transação que SEMPRE aborta, e devolve o veredito
 * do banco. O rollback é por exceção deliberada: é o único jeito de exercitar a
 * criação do índice sobre dado real sem deixar dado nenhum para trás.
 */
async function medirPar(tenant, a, b) {
  const SENTINELA = new Error('rollback deliberado do probe');
  try {
    await cds.tx({ tenant }, async (tx) => {
      await tx.run(cds.ql.INSERT.into(ENT_TRACES).entries(a));
      await tx.run(cds.ql.INSERT.into(ENT_TRACES).entries(b));
      throw SENTINELA;   // ACEITO — e nada fica gravado
    });
    return { aceito: false, erro: new Error('a transação não abortou — o probe teria deixado dado para trás') };
  } catch (e) {
    if (e === SENTINELA) return { aceito: true, erro: null };
    return { aceito: false, erro: e };
  }
}

const detalheDe = (e) => (e ? `code=${e.code} ${String(e.message || '').slice(0, 300)}` : 'sem erro');
const ehUniqueDoCache = (e) => !!e && (Number(e.code) === 301 || /unique constraint/i.test(String(e.message)))
  && /AITRACES_CACHE/i.test(String(e.message));

(async () => {
  // ── ARMADILHA 1: modelo ANTES do connect ────────────────────────────────
  cds.model = await cds.load(path.join(APP, 'srv'));
  cds.model = cds.compile.for.nodejs(cds.model);
  await cds.connect.to('db');

  const tenant = process.argv[2] || process.env.PROBE_TENANT;
  if (!tenant) {
    diga('FALHA — informe o tenant: /tmp/probe-cache.js <uuid do tenant assinado>');
    diga('        cf logs mav-ctx-worker --recent | grep -oE \'"tenant_id":"[0-9a-f-]{36}"\'');
    process.exit(1);
  }
  diga(`  tenant: ${tenant}`);

  const id = (n) => `00000000-0000-4000-8000-0000000000c${n}`;

  // ══ D1 — o DETECTOR: chat, `finding` nulo, `cacheKey` distinto ═══════════
  diga('\n── D1: dois turnos de chat com a MESMA evidência ──');
  const d1 = await medirPar(tenant,
    linha({ id: id(1), cacheKey: id(1) }),
    linha({ id: id(2), cacheKey: id(2) }));
  conferir('D1: o 2º trace de chat é ACEITO', d1.aceito,
    `${detalheDe(d1.erro)}\n         ↑ se o índice nomeia AITRACES_CACHE, a coluna \`cacheKey\` NÃO está na chave `
    + 'deste container (upgrade não aplicado, ou `resources.tgz` ausente no build); se a mensagem fala de '
    + 'coluna desconhecida, a coluna não chegou ao container');

  // ══ D2 — CONTROLE ANTI-VÁCUO: o mesmo par, com o mesmo discriminador ═════
  diga('\n── D2 (controle): o nulo de `finding` PARTICIPA da chave ──');
  const d2 = await medirPar(tenant,
    linha({ id: id(3), cacheKey: HASH }),
    linha({ id: id(4), cacheKey: HASH }));
  conferir('D2: o par com `cacheKey` IGUAL é RECUSADO pela UNIQUE `cache`',
    !d2.aceito && ehUniqueDoCache(d2.erro),
    d2.aceito
      ? 'o par duplicado passou — o índice `cache` NÃO existe neste container, e o ACEITO do D1 não prova nada '
        + '(é este o modo de falha do `resources.tgz`, e é também o que se vê ao rodar o probe em SQLite)'
      : detalheDe(d2.erro));
  if (!d2.aceito && d2.erro) diga(`  (erro do dialeto, textual: ${String(d2.erro.message).slice(0, 220)})`);

  // ══ D3 — o árbitro do explainFinding continua de pé ══════════════════════
  diga('\n── D3: dois cliques simultâneos no MESMO achado ──');
  const achado = '00000000-0000-4000-8000-0000000000cf';
  const d3 = await medirPar(tenant,
    linha({ id: id(5), finding: achado, cacheKey: HASH }),
    linha({ id: id(6), finding: achado, cacheKey: HASH }));
  conferir('D3: o 2º clique no mesmo achado é RECUSADO (o banco arbitra a corrida)',
    !d3.aceito && ehUniqueDoCache(d3.erro),
    d3.aceito
      ? 'a dedup do explainFinding morreu na migração: dois cliques simultâneos passariam a pagar duas '
        + 'gerações, que é justamente a janela TOCTOU que a política de service não alcança (ADR-0030)'
      : detalheDe(d3.erro));

  // ── nada pode ter sobrado ────────────────────────────────────────────────
  const sobrou = await cds.tx({ tenant }, (tx) => tx.run(
    cds.ql.SELECT.from(ENT_TRACES).columns('ID').where({ promptId: MARCA })));
  conferir('nenhuma linha do probe foi persistida', (sobrou || []).length === 0,
    `sobraram ${(sobrou || []).length} linha(s) com promptId='${MARCA}' — apagar à mão`);

  diga('');
  diga(falhas === 0
    ? 'OK — `cacheKey` isenta a conversa da chave, o índice está de pé e o árbitro do explain sobreviveu.'
    : `FALHA — ${falhas} conferência(s) falharam.`);
  process.exit(falhas === 0 ? 0 : 1);
})().catch((e) => { diga(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
