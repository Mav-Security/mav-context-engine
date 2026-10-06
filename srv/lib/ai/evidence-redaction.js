'use strict';

/**
 * evidence-redaction.js — a redação do contexto de RECORTE, antes da inferência.
 *
 * Nasceu dentro do handler da conversa (IA-F1c) e saiu para módulo quando ganhou
 * o SEGUNDO consumidor: a narrativa de evidência (IA-F2a) monta o contexto pelo
 * mesmo executor e o manda ao modelo pelo mesmo caminho, então tem de redigi-lo
 * exatamente do mesmo jeito. Duas cópias divergiriam na primeira correção que
 * alcançasse uma só — e a correção que aqui importa é a que decide o que sai do
 * perímetro. Comportamento byte a byte igual ao do handler: a extração é de
 * lugar, não de regra.
 *
 * Existe aqui, e não em `redactor.js`, porque `redact()` é do contexto de UM
 * ACHADO: ele varre `rule`/`matrix` e pseudonimiza `event.attributes` — chaves
 * que o contexto de recorte não tem. Aplicá-lo a este contexto passaria em todo
 * teste e mandaria os atributos dos exemplos CRUS ao provedor de LLM, porque
 * simplesmente não há caminho de código que os alcance lá.
 */

const {
  redigirTexto, chavesPessoais, pseudonimo, MASKING_PROFILE,
} = require('./redactor');

/**
 * Campos do contexto de recorte que carregam TEXTO ESCRITO POR GENTE e, por
 * isso, passam pela varredura de padrão do redactor.
 *
 * A lista é uma ALLOWLIST, e não o inverso, por causa de um efeito colateral
 * que só aparece em runtime: varrer o contexto inteiro pseudonimizaria os UUIDs
 * dos identificadores citáveis (`finding:<uuid>`, `agg:rule:<uuid>`) e das
 * chaves de faixa. O modelo copiaria os ids pseudonimizados, o perímetro os
 * compararia com a lista ORIGINAL e descartaria TODAS as âncoras — os chips
 * sumiriam sem um único erro, e ninguém saberia por quê. Identificador interno
 * segue o mesmo regime da IA-F1 (vai cru; não é dado do cliente, é chave nossa).
 */
const CAMPOS_DE_TEXTO_LIVRE = Object.freeze(new Set([
  'name', 'label', 'labels', 'title', 'description', 'lastError', 'value', 'values',
]));

/** Chave sob a qual vive o payload normalizado dos exemplos. */
const CHAVE_DE_ATRIBUTOS = 'attributes';

/**
 * Redige o contexto do RECORTE antes da inferência.
 *
 * As duas camadas do PLAN §4.4, aplicadas à forma deste contexto:
 *   1. `attributes` dos exemplos → chaves que o CATÁLOGO declara `personalData`
 *      viram pseudônimo exato; as demais ainda passam pela varredura de padrão
 *      (valor livre do sistema de origem pode carregar e-mail/IP);
 *   2. texto livre escrito pelo cliente (nome de regra/matriz/fonte, rótulos de
 *      faixa, `lastError` de job, notas) → varredura por padrão.
 *
 * O dicionário do turno NÃO é alimentado aqui de propósito: ele existe para
 * des-pseudonimizar valores de FILTRO, que vêm da pergunta do usuário e já
 * foram resolvidos por `validateSpec` antes desta redação. Misturar valores
 * vindos do banco daria ao dicionário um conteúdo sem consumidor.
 *
 * @returns {{context: object, maskingProfile: string, redactedKeys: string[]}}
 */
function redigirEvidencia(contexto, { tenant }) {
  if (!tenant) throw new Error('redigirEvidencia: tenant é obrigatório (a chave do HMAC deriva dele)');
  const pessoais = chavesPessoais();
  const redigidas = [];

  const atributos = (valor) => {
    const out = {};
    for (const [k, v] of Object.entries(valor)) {
      if (pessoais.has(k) && v != null) {
        const bruto = (typeof v === 'object') ? JSON.stringify(v) : v;
        out[k] = pseudonimo(k, bruto, tenant);
        redigidas.push(k);
      } else if (typeof v === 'string') {
        out[k] = redigirTexto(v, tenant, redigidas);
      } else {
        out[k] = v;
      }
    }
    return out;
  };

  const anda = (valor, chave) => {
    if (typeof valor === 'string') {
      return CAMPOS_DE_TEXTO_LIVRE.has(chave) ? redigirTexto(valor, tenant, redigidas) : valor;
    }
    if (Array.isArray(valor)) return valor.map((v) => anda(v, chave));
    if (valor && typeof valor === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(valor)) {
        out[k] = (k === CHAVE_DE_ATRIBUTOS && v && typeof v === 'object' && !Array.isArray(v))
          ? atributos(v) : anda(v, k);
      }
      return out;
    }
    return valor;
  };

  return {
    context: anda(contexto, null),
    maskingProfile: MASKING_PROFILE,
    redactedKeys: [...new Set(redigidas)].sort(),
  };
}

module.exports = { redigirEvidencia, CAMPOS_DE_TEXTO_LIVRE, CHAVE_DE_ATRIBUTOS };
