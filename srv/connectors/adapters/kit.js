'use strict';

/**
 * kit.js — o que TODO adaptador de eventos usa, e que não pertence a nenhum.
 *
 * Três naturezas, e a fronteira entre elas importa:
 *   • a recusa por instante (`instanteOu422`) e o hash estável
 *     (`stableStringify`/`sha256`) são CONTRATO do produto — todo mapper os
 *     aplica do mesmo jeito, e um adaptador que os reimplementasse quebraria a
 *     dedupe sem quebrar teste nenhum;
 *   • as CHAVES COMPARTILHADAS do vocabulário — a mesma chave vista por portas
 *     diferentes descreve a mesma coisa, e a composição recusa divergência;
 *   • a janela e o orçamento da leitura de prova, que toda porta de leitura
 *     usa igual.
 *
 * O que NÃO entra aqui: qualquer coisa que dependa de uma origem. Derivação de
 * tipo, forma do registro cru e lista de campos vivem no diretório do
 * adaptador — é o que torna a origem nova aditiva.
 */

const crypto = require('node:crypto');
const { ingestEventTimeMissing, asError } = require('../../lib/errors');

/**
 * Instante obrigatório. Sem ele o evento caía em 1970 e nenhum consumidor
 * declarava o efeito: o vigia dava a fonte por muda, a agregação juntava tudo
 * na janela da época e o arquivo o mandava para onde ninguém busca. Carimbar
 * o relógio de agora está proibido (o mesmo evento reentregue mudaria de
 * payloadHash e a dedupe morreria); medido no DEV em 2026-09-21 (~3,8 mil
 * eventos, ZERO na época), o produtor SEMPRE manda o instante — recusar não
 * descarta dado real.
 *
 * Instante ILEGÍVEL muda de natureza, não de destino: antes ele já derrubava a
 * ingestão, mas como `RangeError: Invalid time value` cru saindo do
 * `.toISOString()` — defeito de programação para quem lesse o log. Agora sai
 * tipado, com o conector nomeado e 422, que é o que o remetente consegue
 * agir. O que a recusa ELIMINA é a época silenciosa do instante AUSENTE.
 *
 * LIMITE CONHECIDO: `new Date(<número>)` é válido, então epoch em SEGUNDOS
 * (1718000000) passa e vira 1970-01-20 — legível, implausível. Nenhum dos três
 * produtores manda número (Audit Log e CF mandam ISO, CloudEvents manda RFC
 * 3339), e exigir plausibilidade é regra nova: `DT-CTX-INSTANTE-IMPLAUSIVEL-01`.
 */
function instanteOu422(valor, connectorType) {
  if (!valor) throw asError(ingestEventTimeMissing(connectorType));
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) throw asError(ingestEventTimeMissing(connectorType));
  return d.toISOString();
}

// ── Helpers ─────────────────────────────────────────────────────────

/** JSON.stringify com chaves ordenadas (recursivo) — hash ESTÁVEL por conteúdo. */
function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** Parse tolerante: string JSON → objeto; falha → null (nunca lança). */
function tryParse(s) {
  if (typeof s !== 'string') return (s && typeof s === 'object') ? s : null;
  try { return JSON.parse(s); } catch { return null; }
}

/**
 * O laço que todo mapper faz: itera a lista FECHADA de campos do adaptador e
 * monta o `normalized`. Ausência é omissão, nunca `null`: `pick` que devolve
 * `undefined` não põe a chave, e "campo ausente NUNCA casa" (ADR-0034)
 * continua valendo por construção, em qualquer adaptador.
 */
function lacoDeCampos(fields, ctx) {
  const out = {};
  for (const f of fields) {
    const v = f.pick(ctx);
    if (v !== undefined) out[f.key] = v;
  }
  return out;
}

/**
 * CHAVES COMPARTILHADAS entre portas de ingestão — definidas UMA vez.
 *
 * `eventType`, `category` e `actorId` existem no vocabulário de toda porta.
 * Cada lista de mapper reusa estes metadados e fornece só o seu `pick`: com
 * duas descrições paralelas para a mesma chave, uma delas seria metadado morto
 * (o catálogo deduplica e publica a primeira) e nada impediria as duas de
 * divergirem em significado com o tempo. Por isso o texto aqui é **neutro de
 * porta**: descreve a chave, não a fonte que a preencheu.
 *
 * A NATUREZA do valor é compartilhada e vem daqui — a composição recusa duas
 * origens que descrevam a mesma chave de formas diferentes. Já o quanto a
 * chave aparece é de cada origem: quem espalha estes objetos pode sobrescrever
 * esse aspecto, e não o primeiro.
 */
const CAMPO_EVENT_TYPE = {
  key: 'eventType',
  label: { pt: 'Tipo de evento', en: 'Event type' },
  description: {
    pt: 'Tipo canônico derivado pelo normalizador — o contrato entre fontes e regras.',
    en: 'Canonical type derived by the normalizer — the contract between sources and rules.',
  },
  example: 'rolecollection.created',
  type: 'identifier',
  presence: 'always',
};

const CAMPO_CATEGORY = {
  key: 'category',
  label: { pt: 'Categoria da fonte', en: 'Source category' },
  description: {
    pt: 'Categoria do registro na fonte que o originou — por auditoria ou por porta de eventos.',
    en: 'Category of the record at the originating source — audit stream or event port.',
  },
  example: 'audit.configuration',
  type: 'identifier',
  presence: 'always',
};

const CAMPO_ACTOR_ID = {
  key: 'actorId',
  label: { pt: 'Autor', en: 'Actor' },
  description: {
    pt: 'Identidade que executou a ação observada (usuário ou credencial técnica), quando a fonte a carrega.',
    en: 'Identity that performed the observed action (user or technical credential), when the source carries it.',
  },
  example: 'sb-mav-ctx!b1234',
  personalData: true,
  type: 'identifier',
  presence: 'conditional',
};

// ── Quem agiu: pessoa ou rotina técnica (ADR-0034 regra 2) ──────────────────
//
// CÓPIA ADAPTADA de `sentinel/srv/lib/audit-rules.js:19,21-34` (comportamento
// validado em produção no produto de referência) — cópia, NUNCA import
// cross-repo. O que muda na adaptação: só o que é do MCE (nomes de chave e o
// regime de ausência); a classificação em si é idêntica, caso a caso.
//
// A heurística vive AQUI, e não no diretório de uma origem, porque ela é do
// PRODUTO: duas origens já a usam e a terceira a usaria igual. O que é de cada
// origem são os acréscimos dela — a conta de plataforma que o Cloud Foundry
// emite como pessoa, o nome distinto técnico do IAS —, e esses ficam no mapper
// que os conhece. É a mesma divisão que o produto de referência faz.

/** Contas técnicas nomeadas — lista literal congelada 1:1 com a fonte. */
const SYSTEM_USER_LITERALS = Object.freeze([
  'UNKNOWN_USER', 'technicalUser', 'n/a', 'CLOUD_FOUNDRY_SYNC', 'admin', 'SAP',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Conta de sistema/técnica (não-humana)?
 *
 * Ator VAZIO conta como sistema: registro sem executor identificado é rotina de
 * plataforma, não ação de pessoa — tratá-lo como humano faria toda regra de
 * acesso alarmar em cima de ruído. É a semântica da origem, preservada.
 */
function contaTecnica(user) {
  if (!user || String(user).trim() === '') return true;
  const u = String(user).trim();
  if (u.startsWith('sb-')) return true;
  if (u.startsWith('client/')) return true;
  if (SYSTEM_USER_LITERALS.includes(u)) return true;
  if (u.startsWith('idz-admin-')) return true;
  if (UUID_RE.test(u)) return true;
  return false;
}

/**
 * A chave que diz se quem agiu é rotina técnica — descrita UMA vez, como as
 * três acima.
 *
 * Quem a declara traz só o `pick` e o alcance. A composição recusa duas
 * descrições para a mesma chave, e é isso que permite a duas origens publicarem
 * UMA entrada no catálogo de atributos, com dois produtores.
 */
const CAMPO_IS_SYSTEM_USER = {
  key: 'isSystemUser',
  label: { pt: 'Conta técnica', en: 'Technical account' },
  description: {
    pt: 'Indica se quem executou é conta de sistema/técnica, e não uma pessoa.',
    en: 'Whether the actor is a system/technical account rather than a person.',
  },
  example: 'false',
  values: ['true', 'false'],
  type: 'boolean',
};

/**
 * Janela da leitura de prova, em minutos. A MENOR possível: o que se quer da
 * origem é o 200, não os dados. Cinco minutos porque uma janela de segundos
 * seria recusada por arredondamento de relógio em algumas APIs, e uma janela
 * maior só aumentaria a chance de a primeira página vir cheia sem nada provar
 * a mais.
 */
const SOURCE_CHECK_WINDOW_MINUTES = 5;

/**
 * Janela da leitura de prova: `SOURCE_CHECK_WINDOW_MINUTES` para trás do
 * relógio INJETADO — nunca `new Date()` direto, senão a suíte não consegue
 * fixar o instante.
 */
function janelaDeProva(now) {
  const windowTo = now();
  const windowFrom = new Date(windowTo.getTime() - SOURCE_CHECK_WINDOW_MINUTES * 60_000);
  return { windowFrom, windowTo };
}

/**
 * Orçamento local de UMA página.
 *
 * Não é o token bucket da fonte — e não poderia ser: quando esta verificação
 * roda, a `Sources` ainda não existe. É também o teto que garante que uma
 * verificação nunca vire varredura disfarçada.
 */
function orcamentoDeUmaChamada() {
  let used = 0;
  return {
    consume(n = 1) {
      used += n;
      if (used > 1) {
        const e = new Error('verificação pediu mais de uma página — o orçamento da prova é de 1');
        e.code = 'SOURCE_CHECK_BUDGET';
        throw e;
      }
    },
  };
}

module.exports = {
  instanteOu422,
  stableStringify,
  sha256,
  tryParse,
  lacoDeCampos,
  janelaDeProva,
  orcamentoDeUmaChamada,
  SOURCE_CHECK_WINDOW_MINUTES,
  CAMPO_EVENT_TYPE,
  CAMPO_CATEGORY,
  CAMPO_ACTOR_ID,
  // A lista literal e a expressão do identificador ficam internas: quem precisa
  // delas chama a função, e as duas origens que a chamam provam o resultado
  // pelo normalizador, não pela peça solta.
  contaTecnica,
  CAMPO_IS_SYSTEM_USER,
};
