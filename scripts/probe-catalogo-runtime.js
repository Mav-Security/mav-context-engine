#!/usr/bin/env node
'use strict';

/**
 * probe-catalogo-runtime.js — os elos de SQL BRUTO da entrega do catálogo
 * compartilhado, medidos DENTRO do contêiner do `mav-ctx-srv`.
 *
 * ── O QUE ELE RESPONDE ──────────────────────────────────────────────────────
 * Duas perguntas que só o banco do tenant responde, e que nenhuma resposta de
 * API prova:
 *
 *   (4) as regras do Cloud Foundry PERSISTIRAM com o que o pack declara —
 *       conector, criticidade, aviso, silêncio e a chave de supressão gravada
 *       como texto JSON. A API devolveria o que o catálogo em disco diz mesmo
 *       que o sync não tivesse escrito linha nenhuma;
 *   (5) o evento do Cloud Foundry ingerido pelo droplet NOVO carrega
 *       `isSystemUser` no `normalized`, e como ÚLTIMA chave. Sem fonte de CF
 *       habilitada no tenant, o elo devolve a ausência por extenso em vez de
 *       inventar um veredito.
 *
 * ── COMO RODAR ──────────────────────────────────────────────────────────────
 *   TENANT=$(cf logs mav-ctx-worker --recent | grep -oE '"tenant_id":"[0-9a-f-]{36}"' \
 *            | head -1 | grep -oE '[0-9a-f-]{36}')
 *
 *   cat scripts/probe-catalogo-runtime.js | cf ssh mav-ctx-srv -c \
 *     "cat > /tmp/probe-catalogo.js && cd /home/vcap/app && \
 *      CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT \
 *      /home/vcap/deps/0/bin/node /tmp/probe-catalogo.js"
 *
 * Os detalhes que NÃO são opcionais (os mesmos do probe irmão
 * `probe-areas-runtime.js`, e cada um deles já produziu um verde falso):
 *   • `scripts/` NÃO viaja no pacote — o arquivo é injetado por stdin;
 *   • `node` não está no PATH do `cf ssh`: `/home/vcap/deps/0/bin/node`;
 *   • sem `CDS_ENV=production` o CAP resolve `db` para SQLite e o probe mede um
 *     banco vazio em memória achando que mediu o HANA;
 *   • `cds.model` LINKADO antes do `connect`;
 *   • SQL cru devolve as colunas na caixa do BANCO, não na do `SELECT`: toda
 *     leitura passa por `ler`, que normaliza as chaves para minúsculas. Sem
 *     isso a sonda imprime uma tabela inteira de `undefined` e sai `OK`;
 *   • toda leitura dentro de `cds.tx({ tenant })`: `db.run` cru resolve tenant
 *     `undefined` no HANA.
 *
 * Contrato de saída: `OK — …` e exit 0, ou `FALHA — …` e exit 1. Ausência de
 * fonte de Cloud Foundry NÃO é falha: é uma medição com resultado "não há o que
 * medir aqui", dita em voz alta.
 */

const path = require('node:path');

// `HOME` no contêiner é `/home/vcap`, e o app vive em `/home/vcap/app`: usar
// `HOME` faz o `require` procurar o CDS um diretório acima e não achar.
const APP = process.env.APP_HOME || '/home/vcap/app';
const TENANT = process.env.PROBE_TENANT;
const AREAS = ['btp-auditlog-identity', 'btp-auditlog-security', 'btp-auditlog-compliance', 'btp-auditlog-platform'];

const linhas = [];
const diz = (s) => { linhas.push(s); console.log(s); };

async function main() {
  if (!TENANT) throw new Error('PROBE_TENANT ausente — sem tenant a leitura resolve `undefined` e mede o vácuo');

  const cds = require(path.join(APP, 'node_modules', '@sap/cds'));
  // O modelo tem de estar LINKADO antes do connect: sem isso as colunas voltam
  // em maiúsculas e toda leitura vem `undefined` — verde sem ter olhado nada.
  cds.model = cds.linked(await cds.load(path.join(APP, 'srv')));
  const db = await cds.connect.to('db');
  diz(`tenant ${TENANT} · db ${db.kind}`);
  if (db.kind === 'sqlite') throw new Error('o banco resolveu para sqlite — sem CDS_ENV=production o probe mede memória, não o HANA');

  /**
   * Lê e devolve as linhas com as colunas em caixa NORMALIZADA.
   *
   * SQL cru no HANA devolve os nomes de coluna na caixa do banco, que não é a
   * do `SELECT`: ler `r.ruleKey` direto devolve `undefined` em TODA linha, e a
   * sonda imprime uma tabela de `undefined` achando que mediu. O acesso passa a
   * ser por uma chave em minúsculas, montada aqui.
   */
  const ler = async (sql, args) => {
    const linhasSql = await cds.tx({ tenant: TENANT }, (tx) => tx.run(sql, args));
    return (linhasSql || []).map((r) => {
      const out = {};
      for (const [k, v] of Object.entries(r)) out[String(k).toLowerCase()] = v;
      return out;
    });
  };

  // ── Elo 4 — as regras do Cloud Foundry persistidas ────────────────────────
  diz('');
  diz('── ELO 4 — regras CF em mav_context_Rules ──────────────────────────────');
  let totalCf = 0;
  const semChave = [];
  for (const packId of AREAS) {
    const rows = await ler(
      'SELECT ruleKey, connectorType, criticality, cooldownMinutes, notify, suppressionKeyFields, origin, baselineProtected'
      + ' FROM mav_context_Rules WHERE pack_packId = ? AND connectorType = ? ORDER BY ruleKey',
      [packId, 'CF_EVENTS']
    );
    totalCf += rows.length;
    diz(`  ${packId}: ${rows.length} regra(s) CF`);
    for (const r of rows) {
      const chave = r.suppressionkeyfields ?? null;
      const k = r.rulekey;
      diz(`    ${String(k).padEnd(46)} ${String(r.criticality).padEnd(8)} cooldown=${String(r.cooldownminutes).padEnd(3)} notify=${String(r.notify)} chave=${chave === null ? '—' : JSON.stringify(chave)}`);
      if (k === 'dev-deploy-sensitive-cf') {
        if (typeof chave !== 'string') semChave.push(`${k}: chave de supressão veio como ${typeof chave}, esperado texto JSON`);
        else {
          let arr;
          try { arr = JSON.parse(chave); } catch (_e) { arr = null; }
          if (!Array.isArray(arr) || arr.join(',') !== 'actorGuid,targetGuid') {
            semChave.push(`${k}: chave de supressão ${chave}, esperado ["actorGuid","targetGuid"]`);
          }
        }
      }
    }
  }
  diz(`  total: ${totalCf} regra(s) CF persistida(s)`);
  if (!totalCf) throw new Error('nenhuma regra CF no banco — o sync não criou (pack não instalado, ou a versão não subiu no pacote)');
  for (const x of semChave) throw new Error(x);

  // Toda regra de pack de área tem conector declarado: é a afinidade por
  // entrada que filtra na avaliação, e uma linha sem tipo vale em TODA fonte.
  const semTipo = await ler(
    "SELECT ruleKey, pack_packId FROM mav_context_Rules WHERE origin = 'PACK' AND connectorType IS NULL AND pack_packId LIKE 'btp-auditlog-%'", []
  );
  diz(`  regras de pack de área sem conector: ${semTipo.length}`);
  if (semTipo.length) throw new Error(`regra de pack sem conector: ${semTipo.map((r) => `${r.pack_packid}/${r.rulekey}`).join(', ')}`);

  // ── Elo 5 — o evento do Cloud Foundry enriquecido ─────────────────────────
  diz('');
  diz('── ELO 5 — isSystemUser no evento ingerido ─────────────────────────────');
  const fontes = await ler("SELECT ID, destinationName, enabled FROM mav_context_Sources WHERE connectorType = 'CF_EVENTS'", []);
  diz(`  fontes CF no tenant: ${fontes.length}`);
  if (!fontes.length) {
    diz('  AUSENTE — o tenant não tem fonte de Cloud Foundry habilitada.');
    diz('  O elo não mede: o normalizador deployado é exercitado pela ingestão push e pelo golden,');
    diz('  e o que esta entrega muda é DADO, provado no elo 7 (simulação no serviço deployado).');
  } else {
    // A chave só existe em evento ingerido pelo droplet NOVO. Evento anterior
    // ao deploy foi normalizado pelo mapper de antes e legitimamente não a tem
    // — cobrá-la dele seria exigir que o passado mudasse. `PROBE_DESDE` é o
    // instante do deploy; sem ele, a sonda mede e NÃO julga, e diz isso.
    const DESDE = process.env.PROBE_DESDE ? Date.parse(process.env.PROBE_DESDE) : null;
    diz(`  corte do deploy (PROBE_DESDE): ${process.env.PROBE_DESDE || '(não informado — a sonda mede e não julga)'}`);
    let medidos = 0;
    let comChave = 0;
    let ultimaChave = 0;
    let novos = 0;
    let novosComChave = 0;
    for (const f of fontes) {
      const id = f.id;
      const rows = await ler(
        'SELECT normalized, occurredAt, classifiedAt FROM mav_context_Events WHERE source_ID = ? ORDER BY occurredAt DESC LIMIT 10', [id]
      );
      diz(`  fonte ${String(id).slice(0, 8)} (${f.destinationname}, enabled=${f.enabled}): ${rows.length} evento(s) recentes`);
      for (const r of rows) {
        const texto = String(r.normalized ?? '');
        if (!texto) continue;
        medidos += 1;
        let obj;
        try { obj = JSON.parse(texto); } catch (_e) { continue; }
        const tem = Object.prototype.hasOwnProperty.call(obj, 'isSystemUser');
        if (tem) comChave += 1;
        if (Object.keys(obj).pop() === 'isSystemUser') ultimaChave += 1;
        const quando = Date.parse(r.classifiedat ?? r.occurredat ?? '');
        if (DESDE && Number.isFinite(quando) && quando >= DESDE) { novos += 1; if (tem) novosComChave += 1; }
      }
    }
    diz(`  eventos medidos: ${medidos} · com isSystemUser: ${comChave} · com ela por ÚLTIMO: ${ultimaChave}`);
    if (DESDE) {
      diz(`  ingeridos DEPOIS do deploy: ${novos} · destes, com isSystemUser: ${novosComChave}`);
      if (novos && novosComChave !== novos) throw new Error(`${novos - novosComChave} evento(s) pós-deploy sem isSystemUser — o pacote não tem o mapper novo`);
      if (!novos) diz('  (nenhum evento ingerido depois do deploy — a fonte está parada; o elo 7 cobre o comportamento no ar)');
    }
    if (comChave && ultimaChave !== comChave) throw new Error('isSystemUser não é a última chave onde existe — a ordem de CF_FIELDS mudou e o golden do CF não vale mais');
    if (!medidos) diz('  (nenhum evento na janela — a fonte existe e ainda não ingeriu; o elo 7 cobre o comportamento)');
  }

  // ── Contexto: as matrizes gerenciadas e a versão instalada dos packs ──────
  diz('');
  diz('── CONTEXTO ────────────────────────────────────────────────────────────');
  const packs = await ler('SELECT packId, version, lastSyncOutcome FROM mav_context_ContentPacks ORDER BY packId', []);
  for (const p of packs) diz(`  ${String(p.packid).padEnd(26)} v${p.version} · ${p.lastsyncoutcome ?? '—'}`);
  const matrizes = await ler("SELECT name, active, publishedVersion FROM mav_context_RuleMatrices WHERE origin = 'MAV' ORDER BY name", []);
  for (const m of matrizes) diz(`  matriz ${String(m.name).padEnd(34)} active=${m.active} v${m.publishedversion}`);

  diz('');
  diz(`OK — elo 4 com ${totalCf} regra(s) CF persistida(s); elo 5 ${fontes.length ? 'medido' : 'sem fonte de CF no tenant, ausência registrada'}.`);
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(`FALHA — ${e.message}`);
  process.exit(1);
});
