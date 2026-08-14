'use strict';

/**
 * strict-payload.js — G3 do PLAN_CTX_GUARDRAILS_CUD, **reescopado por medição**.
 *
 * ══ O QUE A EXECUÇÃO MEDIU (cds 10.0.5, 2026-08-14) ══════════════════════
 * O PLAN §1.1 (e o §5.1 de docs/standards/cap-backend.md) afirmavam que o CAP
 * descarta campo desconhecido **em silêncio**, e por isso previam um guard que
 * detectasse o campo extra antes de gravar. A probe mostrou o contrário — o
 * validador nativo (`node_modules/@sap/cds/lib/req/validate.js:71-75`,
 * `cds.error(400, 'Property "${e}" does not exist in ${target}', {target})`)
 * já recusa, e recusa em mais lugares do que se supunha:
 *   • raiz de CREATE  → 400 `Property "descrption" does not exist in MainService.Systems`
 *   • raiz de UPDATE  → 400 idem
 *   • dentro de Composition (`bindings:[{campoFalso:1}]`) → 400 `... does not exist in bindings`
 *   • chave com cara de anotação (`x@foo.bar`) → 400 (não é descartada)
 *   • payload 100% válido → passa
 *
 * Construir o guard planejado seria duplicar o framework: ele nunca chegaria a
 * disparar, os casos de teste passariam por causa do validador nativo e a
 * mutação "remover o guard" continuaria verde — a definição exata de guarda
 * inerte que o invariante 11 do AGENTS.md proíbe.
 *
 * ══ O GAP QUE SOBRA — E É REAL ═══════════════════════════════════════════
 * A recusa nativa chega **sem `code`** (medido: só `message`, `target` e
 * `status`). O contrato de erro do produto (§1.1) manda o cliente rotear por
 * `code`, e a chave `payload_property_unknown` está reservada no §6 justamente
 * para este caso. Sem `code`, os 7 apps caem no ramo genérico de erro e a
 * mensagem rica em português nunca aparece.
 *
 * Este módulo faz então o mínimo honesto: **reconhece** a recusa nativa e
 * devolve os dados para o hook de erro do serviço re-envelopá-la com o `code`
 * do produto. É a mesma forma do G1 (converter, não reimplementar).
 *
 * ── Sobre ancorar em texto (pitfalls §2.4 proíbe, e com razão) ────────────
 * Aqui não há alternativa estrutural: o erro nativo não tem `code` nem classe
 * própria — `target` e `status` sozinhos casariam com qualquer 400 do CAP. A
 * mitigação é dupla: (1) o template é literal no source do framework, não
 * localizado (não muda com o idioma do request); (2) a asserção de `code` em
 * TC-GRD-4/5/6 falha ALTO se um upgrade do CAP mudar o texto — a degradação é
 * "volta a não ter code", nunca dado errado, e ela não passa silenciosa.
 */

/** `Property "x" does not exist in <target>` — template literal de validate.js:75. */
const PROPERTY_UNKNOWN_RE = /^Property "([^"]+)" does not exist in (.+)$/;

/**
 * Reconhece a recusa nativa de propriedade desconhecida.
 *
 * @param {any} err
 * @returns {{property: string, entity: string}|null} `null` quando não é este erro
 */
function parseUnknownProperty(err) {
  if (!err) return null;
  // Já tipado pelo produto? Então não é a recusa crua do validador — sair antes
  // de olhar texto é o que impede este parse de sequestrar erro alheio.
  if (err.code) return null;
  if (Number(err.status ?? err.statusCode) !== 400) return null;

  const m = PROPERTY_UNKNOWN_RE.exec(String(err.message ?? ''));
  if (!m) return null;

  const [, property, target] = m;
  // `target` vem qualificado na raiz ('MainService.Systems') e CURTO no nível
  // aninhado ('bindings' — o nome do elemento, não da entidade). Os dois são
  // úteis ao usuário; o `split` só remove o prefixo do serviço.
  return { property, entity: String(target).split('.').pop() };
}

module.exports = { PROPERTY_UNKNOWN_RE, parseUnknownProperty };
