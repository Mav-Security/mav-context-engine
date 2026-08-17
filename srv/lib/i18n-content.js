'use strict';

/**
 * i18n-content.js — resolução de idioma para TEXTO DE CONTEÚDO do produto.
 *
 * ESCOPO: o texto humano que a MAV escreve e o produto DEVOLVE ao cliente —
 * hoje o catálogo de tipos de sistema (`srv/catalog/system-types.v1.json`,
 * ADR-0027). Não é o i18n do MODELO (`@title`/`@description` do CDS, que o
 * CAP resolve sozinho) nem o dos APPS (bundles `i18n.properties` do shell).
 *
 * POR QUE ESTE MÓDULO EXISTE
 * --------------------------
 * A UI traduz o que está nos bundles dela; o que vem do servidor chega numa
 * língua só. Com a tela em inglês, o catálogo estampava frases em português
 * no meio do assistente de onboarding — defeito medido em 2026-08-10.
 *
 * A regra de resolução é a MESMA que [docs/api/00_Contrato_de_Erro.md §4]
 * já prescreve para as mensagens de erro: **allowlist explícita de locales
 * suportados + fallback deliberado para o idioma padrão do projeto**, nunca
 * delegada ao `default_language` do framework. Sem o guard, um cliente de
 * locale não suportado mudaria de idioma em silêncio num upgrade de
 * configuração.
 *
 * CONTRATO MEDIDO DO `req.locale` (cds 10, probe de 2026-08-10 — NÃO alterar
 * sem re-medir):
 *   `Accept-Language: pt-BR`  → req.locale === 'pt'   (CAP normaliza a região)
 *   `Accept-Language: ja-JP`  → req.locale === 'ja'   (locale não suportado)
 *   `Accept-Language: de`     → req.locale === 'de'
 *   header AUSENTE            → req.locale === 'en'   (default do framework)
 *   `srv.tx({ locale })`      → req.locale === locale (ou undefined)
 *
 * A última linha do bloco acima é uma DIVERGÊNCIA CONHECIDA em relação à
 * tabela do §4 do contrato de erro, que promete português quando o header
 * falta: como o CAP já resolve a ausência para 'en' — e 'en' É suportado —
 * este helper não tem como distinguir "sem header" de "Accept-Language: en".
 * Sniffar o header cru aqui criaria uma SEGUNDA fonte de verdade para a mesma
 * pergunta; a decisão é confiar no `req.locale` e registrar a divergência.
 * Na prática nenhum navegador omite o header.
 *
 * Sem dependências (nem `@sap/cds`), de propósito: carregável com `require`
 * direto em teste unitário — mesma regra do `errors.js`, que é o próximo
 * consumidor natural (DT-CTX-I18N-BACKEND-01).
 */

/**
 * Idioma padrão do produto — **inglês** ([ADR-0032]).
 *
 * Vale para tudo que precisa escolher um idioma sem que ninguém tenha pedido:
 * request sem `Accept-Language`, locale vazio, locale fora da allowlist, e o
 * campo bilíngue que não tem o idioma pedido. Inglês é o idioma universal do
 * produto; português é o que só a MAV usa — deixar o padrão em pt fazia todo
 * caminho não traduzido falar uma língua que o cliente pode não ler.
 *
 * Trocar esta constante muda o idioma de resposta do produto inteiro: é
 * decisão de ADR, não de conveniência de call site.
 */
const DEFAULT_LOCALE = 'en';

/**
 * Allowlist de locales suportados. Idioma novo = acrescentar aqui **e**
 * completar todos os textos do catálogo (a suíte cobra a paridade).
 *
 * O português continua de primeira classe, com bundle e catálogo completos:
 * é por ele que a resolução de idioma é exercitada — produto com um idioma só
 * não tem como provar que traduz ([ADR-0032], decisão 5).
 */
const SUPPORTED_LOCALES = Object.freeze(['en', 'pt']);

/**
 * Normaliza um locale cru para o subtag de idioma em minúsculas.
 * `pt-BR` → `pt`; `EN_us` → `en`; vazio/nulo → `''`.
 *
 * @param {*} raw
 * @returns {string}
 */
function normalizeLocale(raw) {
  return String(raw ?? '').trim().toLowerCase().split(/[-_]/)[0];
}

/**
 * Locale efetivo a usar na resposta: o pedido, se suportado; senão o padrão
 * do projeto. É a allowlist do contrato — nunca `default_language`.
 *
 * @param {*} raw  normalmente `req.locale`
 * @returns {string} um de SUPPORTED_LOCALES
 */
function resolveLocale(raw) {
  const tag = normalizeLocale(raw);
  return SUPPORTED_LOCALES.includes(tag) ? tag : DEFAULT_LOCALE;
}

/** Um texto só conta se for string não-vazia — `""` é ausência, não valor. */
function usable(text) {
  return typeof text === 'string' && text.trim().length > 0;
}

/**
 * Resolve um campo de texto do conteúdo.
 *
 * DUAS FORMAS ACEITAS, e a diferença entre elas é declaração de intenção:
 *   - **objeto `{ pt, en }`** → texto que o cliente LÊ. Locale ausente (ou
 *     vazio) cai no DEFAULT_LOCALE.
 *   - **string crua** → valor LITERAL, que não é frase de ninguém: o `HTTP`
 *     de `Type`, o `AUDITLOG` de `MAV.connectorType`, uma URL. Traduzir isso
 *     quebraria o cadastro que o cliente copia.
 *
 * O fallback NUNCA devolve a chave nem o nome do campo: texto que falta sai
 * no idioma padrão — legível e errado no idioma, jamais críptico na tela. Quem
 * cobra a tradução faltante é a suíte (`translationViolations`), não o usuário.
 *
 * A escada é `locale pedido → DEFAULT_LOCALE → qualquer idioma presente`. O
 * último degrau existe porque o padrão mudou para `en` ([ADR-0032]): um campo
 * que só tenha `pt` devolveria `null` pedido em `en`, e o cliente veria o
 * campo sumir da tela — pior que vê-lo no idioma errado. A rede continua
 * declaradamente parcial: o catálogo é validado a ter os dois idiomas.
 *
 * @param {*} value   string, objeto por locale, null/undefined
 * @param {string} locale  locale JÁ resolvido (saída de resolveLocale)
 * @returns {string|null}
 */
function pickText(value, locale) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return usable(value) ? value : null;
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  if (usable(value[locale])) return value[locale];
  if (usable(value[DEFAULT_LOCALE])) return value[DEFAULT_LOCALE];
  // Último degrau: qualquer idioma presente, na ordem da allowlist. Some da
  // tela é pior que aparecer no idioma errado.
  for (const l of SUPPORTED_LOCALES) if (usable(value[l])) return value[l];
  return null;
}

/**
 * Sinais ortográficos que só o português usa entre os idiomas do produto.
 *
 * REDE DE SEGURANÇA DECLARADAMENTE PARCIAL, e só para os campos onde a forma
 * de objeto NÃO é exigida (valores de receita). Ela pega "Autenticação" e não
 * pega "Outro sistema" — português sem acento nenhum. Foi exatamente por esse
 * furo que os campos que o cliente LÊ (`name`, `description`, `captures`)
 * passaram a exigir a forma `{ pt, en }` por estrutura, em vez de depender
 * desta heurística: regra que não tem furo vale mais que rede que quase pega.
 */
const PT_ONLY_CHARS = /[ãõçáéíóúâêôàÃÕÇÁÉÍÓÚÂÊÔÀ]/;

/**
 * Violações de tradução de UM campo — devolvidas em lista, nunca lançadas:
 * a suíte mostra TODAS de uma vez, e não só a primeira (mesmo contrato do
 * `assertCatalogConsistent`).
 *
 * @param {*} value            o campo como está no JSON
 * @param {string} fieldPath   caminho legível para a mensagem (ex.: 'IAS.description')
 * @param {object} [options]
 * @param {boolean} [options.translatable=false] campo que o cliente LÊ: exige a
 *                                          forma `{ pt, en }`. String crua é
 *                                          violação, mesmo em inglês — o autor
 *                                          seguinte copiaria a forma errada.
 * @param {boolean} [options.required=false] campo obrigatório: ausente é violação
 * @returns {string[]}
 */
function translationViolations(value, fieldPath, options = {}) {
  const { translatable = false, required = false } = options;
  const out = [];

  if (value === null || value === undefined) {
    if (required) out.push(`${fieldPath}: campo obrigatório ausente`);
    return out;
  }

  if (typeof value === 'string') {
    if (translatable) {
      out.push(`${fieldPath}: texto de leitura precisa da forma { ${SUPPORTED_LOCALES.join(', ')} }, veio string crua ('${value.slice(0, 40)}')`);
    } else if (PT_ONLY_CHARS.test(value)) {
      out.push(`${fieldPath}: string crua declara valor literal, mas está em português — use { ${SUPPORTED_LOCALES.join(', ')} }`);
    }
    return out;
  }

  if (typeof value !== 'object' || Array.isArray(value)) {
    out.push(`${fieldPath}: tipo inesperado (${Array.isArray(value) ? 'array' : typeof value})`);
    return out;
  }

  for (const locale of SUPPORTED_LOCALES) {
    if (!usable(value[locale])) out.push(`${fieldPath}: falta o texto em '${locale}'`);
  }
  for (const key of Object.keys(value)) {
    if (!SUPPORTED_LOCALES.includes(key)) {
      out.push(`${fieldPath}: locale '${key}' fora da allowlist {${SUPPORTED_LOCALES.join(', ')}}`);
    }
  }
  return out;
}

module.exports = {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  normalizeLocale,
  resolveLocale,
  pickText,
  translationViolations,
  PT_ONLY_CHARS,
};
