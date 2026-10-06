'use strict';

/**
 * redactor.js — pseudonimização ANTES da inferência (master §11.1; ADR-0011),
 * **em adição** ao data masking do próprio Orchestration: duas camadas, porque
 * a primeira é nossa e não depende de configuração de terceiro.
 *
 * O motor é o CATÁLOGO, não uma lista local: `rule-attributes.catalogFields()`
 * já declara `personalData: true` por chave (vocabulário da M2, ADR-0034), e é
 * ele que decide o que pseudonimizar. Consequência que justifica o desenho:
 * quando uma porta de ingestão nova traz um campo pessoal, a proteção nasce
 * junto com a declaração no catálogo — ninguém precisa lembrar de vir aqui.
 *
 * Pseudônimo = `<chave>_<hmac10>`, HMAC-SHA256 com chave derivada do tenant:
 *   • DETERMINÍSTICO dentro do tenant — o mesmo usuário vira o mesmo pseudônimo
 *     em explicações diferentes, então o modelo consegue dizer "o mesmo ator
 *     das outras ocorrências" sem nunca ver o identificador real;
 *   • INÚTIL fora do tenant — outro tenant deriva outra chave, e o valor não é
 *     reversível por quem só vê o pseudônimo.
 *
 * Puro: sem I/O, sem estado, sem relógio. O `contextHash` é calculado ANTES
 * daqui (o cache é da evidência, não do salt).
 */

const crypto = require('node:crypto');
const { catalogFields } = require('../rule-attributes');

/** Identificador do perfil — vai para o trace (`maskingProfile`). */
const MASKING_PROFILE = 'catalog-v1';

/** Chaves que o CATÁLOGO declara como dado pessoal. */
let _pessoais = null;
function chavesPessoais() {
  if (!_pessoais) {
    _pessoais = new Set(catalogFields().filter((f) => f.personalData).map((f) => f.key));
  }
  return _pessoais;
}

/** `<chave>_<10 hex>` — curto o bastante para não poluir o prompt. */
function pseudonimo(chave, valor, tenant) {
  const h = crypto.createHmac('sha256', `ai-redactor::${tenant}`)
    .update(String(valor), 'utf8').digest('hex').slice(0, 10);
  return `${chave}_${h}`;
}

/**
 * Padrões de dado pessoal em TEXTO LIVRE. Existem porque o contexto tem dois
 * tipos de campo, e só um deles é declarado:
 *
 *   • estruturado (`event.attributes`) — o catálogo diz quais chaves são
 *     pessoais, e a redação é exata;
 *   • LIVRE (`rule.name`, `rule.description`, `matrix.name` e os literais da
 *     definição da regra) — texto que o CLIENTE escreve. Uma regra chamada
 *     "Acesso do fulano@cliente.com fora do horário" mandava o e-mail cru ao
 *     provedor de LLM no MESMO prompt em que o `actorId` ia pseudonimizado —
 *     o que anula a pseudonimização, porque os dois textos se correlacionam
 *     (achado CRÍTICO da revisão adversarial da IA-F1).
 *
 * Aqui a varredura é por PADRÃO, não por declaração: em texto livre não há
 * chave para consultar. É defesa em profundidade — imperfeita por natureza e
 * por isso somada ao masking do Orchestration, nunca no lugar dele.
 */
const PADROES_LIVRES = Object.freeze([
  { nome: 'email', re: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
  { nome: 'ipv4', re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
  { nome: 'uuid', re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi },
]);

/**
 * Redige e-mails, IPs e UUIDs de um texto livre.
 *
 * `dicionario` é um out-param OPCIONAL no MESMO molde do `contador` que já
 * existia: quando vem um Map, cada substituição registra `bruto → pseudônimo`.
 * Escolhido assim por ser o menor diff possível — a assinatura de retorno
 * continua sendo o texto, os dois call sites internos (`redigirProfundo` e o
 * corpo do `redact`) seguem válidos sem uma linha de mudança, e quem precisa do
 * dicionário chama `redigirTextoComDicionario`. Fazer `redigirTexto` devolver
 * `{texto, dicionario}` obrigaria a reescrever a recursão inteira do
 * `redigirProfundo` por um ganho que a variante já entrega.
 */
function redigirTexto(texto, tenant, contador, dicionario = null) {
  if (typeof texto !== 'string' || !texto) return texto;
  let out = texto;
  for (const { nome, re } of PADROES_LIVRES) {
    out = out.replace(re, (m) => {
      contador.push(nome);
      const p = pseudonimo(nome, m, tenant);
      if (dicionario) dicionario.set(m, p);
      return p;
    });
  }
  return out;
}

/**
 * Variante que devolve o DICIONÁRIO DO TURNO junto com o texto redigido.
 *
 * Existe por um motivo único e específico (ADR-0038 r.6; PLAN §3.5-d): a
 * pergunta vai ao planner JÁ pseudonimizada, então um filtro por e-mail/IP/UUID
 * volta do modelo com o PSEUDÔNIMO no lugar do valor. Invertendo este
 * dicionário — e SÓ ele, DENTRO do mesmo turno — o perímetro recupera o valor
 * cru para montar a consulta, sem que o dado real tenha saído daqui. O HMAC
 * continua one-way: fora deste dicionário não há volta.
 *
 * Passar o MESMO Map em chamadas sucessivas acumula o dicionário do turno
 * inteiro (pergunta + cada mensagem do histórico reapresentada).
 *
 * @returns {{texto: string, dicionario: Map<string,string>, redactedKeys: string[]}}
 */
function redigirTextoComDicionario(texto, tenant, dicionario = new Map()) {
  if (!tenant) throw new Error('redigirTextoComDicionario: tenant é obrigatório (a chave do HMAC deriva dele)');
  const contador = [];
  const redigido = redigirTexto(texto, tenant, contador, dicionario);
  return { texto: redigido, dicionario, redactedKeys: [...new Set(contador)].sort() };
}

/** Aplica `redigirTexto` recursivamente a todo string de uma estrutura. */
function redigirProfundo(valor, tenant, contador) {
  if (typeof valor === 'string') return redigirTexto(valor, tenant, contador);
  if (Array.isArray(valor)) return valor.map((v) => redigirProfundo(v, tenant, contador));
  if (valor && typeof valor === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(valor)) out[k] = redigirProfundo(v, tenant, contador);
    return out;
  }
  return valor;
}

/**
 * Redige o contexto INTEIRO antes da inferência — as duas camadas:
 *   1. `event.attributes`: chaves declaradas `personalData` no catálogo →
 *      pseudônimo exato (valor composto é pseudonimizado inteiro, porque o
 *      conteúdo interno vem livre do sistema de origem);
 *   2. texto livre escrito pelo cliente (nomes/descrições/definição de regra e
 *      nome de matriz) → varredura por padrão (e-mail, IP, UUID).
 *
 * @param {object} contexto  saída do context-builder (não é mutado)
 * @param {{tenant: string}} opts
 * @returns {{context: object, maskingProfile: string, redactedKeys: string[]}}
 */
function redact(contexto, { tenant }) {
  if (!tenant) throw new Error('redact: tenant é obrigatório (a chave do HMAC deriva dele)');
  const pessoais = chavesPessoais();
  const atributos = (contexto && contexto.event && contexto.event.attributes) || {};

  const saida = {};
  const redigidas = [];
  for (const [k, v] of Object.entries(atributos)) {
    if (pessoais.has(k) && v != null) {
      const bruto = (typeof v === 'object') ? JSON.stringify(v) : v;
      saida[k] = pseudonimo(k, bruto, tenant);
      redigidas.push(k);
    } else {
      saida[k] = redigirProfundo(v, tenant, redigidas);   // valor livre também varre
    }
  }

  const livres = [];
  const rule = contexto && contexto.rule ? redigirProfundo(contexto.rule, tenant, livres) : contexto.rule;
  const matrix = contexto && contexto.matrix ? redigirProfundo(contexto.matrix, tenant, livres) : contexto.matrix;

  return {
    context: {
      ...contexto,
      rule, matrix,
      event: { ...contexto.event, attributes: saida },
    },
    maskingProfile: MASKING_PROFILE,
    redactedKeys: [...new Set([...redigidas, ...livres])].sort(),
  };
}

/** Hook de teste: recarrega o catálogo (dublagem do vocabulário). */
function _clearCatalog() { _pessoais = null; }

module.exports = {
  redact, chavesPessoais, pseudonimo, MASKING_PROFILE,
  // Exportadas para a conversa (PLAN §4.4): a pergunta e cada mensagem do
  // histórico são texto livre do usuário e passam pela MESMA varredura do
  // grounding — é o que faz a pergunta que cita um e-mail e a evidência que
  // contém o e-mail convergirem no mesmo pseudônimo (P7).
  redigirTexto, redigirTextoComDicionario,
  // Os PADRÕES de texto livre, para a ficha técnica de IA poder dizer QUAIS
  // classes de dado a varredura alcança — "pseudonimizamos dado pessoal" sem a
  // lista é promessa sem conteúdo verificável.
  PADROES_LIVRES,
};
