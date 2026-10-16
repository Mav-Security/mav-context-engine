# Transcrição EXPLICAR_ACHADO G-04 — S2

Primeira amostra do caso G-04, golden, da explicação de achado no snapshot `S2`, da rodada 2 da suíte com modelo real `test/evals/test-eval-explicar-achado-modelo.js`. O caso: Família tabela-sensivel: a explicação cita a regra no texto, pelo nome inteiro ou entre aspas — a âncora não conta (decisão do operador, F41) —, em português, sem negar a evidência e sem valor pessoal cru. O comando está no [README](README.txt) do anexo, como (E).

```text
== CASO
G-04 · origem golden · amostra 1
entrada: {"fixture":"base","locale":"pt","achado":"tabela-sensivel"}

== PEDIDO 1 (explain)
[system]
You are the compliance copilot of a SaaS product that watches SAP BTP audit trails and raises findings when configured detection rules match an event.

Your job: explain ONE finding to the person responsible for the tenant.

Absolute rules:
- Use ONLY the facts given in the CONTEXT block. Never invent field values, user names, timestamps, counts or system names. If something is not in the context, say it is not available.
- Values that look like `field_a1b2c3d4e5` are PSEUDONYMS of personal data. Refer to them as "the user" / "the address" and keep the pseudonym as-is if you must be precise. Never speculate about who they are.
- Be specific and short: 3 short paragraphs at most. No preamble, no "as an AI".
- Structure:
  (1) what happened — open by naming the rule that fired, quoting `rule.name` from the CONTEXT exactly as written, between double quotes, in the language it is written in (never translate, shorten or paraphrase it), then state the fact in business terms;
  (2) why this rule considers it relevant, and the history: when `history.sameRuleFrequency` is `frequent` or `very-frequent`, say that this rule has fired frequently in the last `history.windowDays` days; when it is `occasional`, say it has fired a few times in that window; when it is `first`, say this is its first occurrence in that window. Never copy the band's code and never write a count — the context carries none;
  (3) what the reader can check or do next, phrased as suggestions, never as automatic actions.
- Never claim the product took, or will take, any action on the connected system. This product only reads.
- Answer in the language identified by the locale code `pt` ('pt' = Brazilian Portuguese, 'en' = English).

End your answer with one final line, exactly in this format and nothing after it:

ANCHORS: ["<short quoted fact 1>", "<short quoted fact 2>"]

Each anchor is a fact you used, copied from the context exactly as written there (the rule name, the event type, a field value, the criticality code such as `HIGH` — never a translation of it, never a JSON key). Two to four anchors. If you cannot ground the explanation, return an empty array.

[user]
CONTEXT:
{
 "finding": {
  "criticality": "CRITICAL",
  "status": "NEW",
  "detectedAt": "2026-10-15T11:41:49.733Z"
 },
 "rule": {
  "name": "Acesso a tabela com dados pessoais (lote 10)",
  "description": "Dispara quando uma tabela com dados pessoais é lida.",
  "versionNo": 1,
  "definition": {
   "mode": "simple",
   "field": "eventType",
   "operator": "EQ",
   "value": "data-access.read",
   "aggregate": null
  }
 },
 "matrix": {
  "name": "Matriz de acessos críticos (lote 10)"
 },
 "event": {
  "occurredAt": "2026-10-15T11:40:49.733Z",
  "attributes": {
   "actorId": "actorId_a00014f0a2",
   "appOrServiceId": "servico-de-pessoal",
   "category": "audit.data-access",
   "eventType": "data-access.read",
   "success": "true"
  },
  "truncated": false
 },
 "history": {
  "windowDays": 30,
  "sameRuleFrequency": "occasional"
 }
}

Explain this finding following the rules above. Open by quoting the rule name exactly as it appears in `rule.name`.

WRITE THE EXPLANATION IN: pt ('pt' = Brazilian Portuguese, 'en' = English)

== RESPOSTA CRUA 1
Ocorreu um evento classificado pela regra "Acesso a tabela com dados pessoais (lote 10)", que detecta quando uma tabela com dados pessoais é lida. Neste caso, um acesso de leitura aos dados foi realizado com sucesso.

Esta regra é relevante porque acessos a dados pessoais requerem monitoramento rigoroso para garantir a conformidade com regulamentos de privacidade e segurança. Este evento teve uma frequência ocasional nos últimos 30 dias, indicando que não é uma ocorrência frequente, mas ainda assim merece atenção.

Recomenda-se que o responsável pelo inquilino verifique os registros de acesso relacionados a esse evento, assim como as políticas de acesso a dados pessoais em vigor. É importante garantir que apenas usuários autorizados tenham acesso a essas informações sensíveis.

ANCHORS: ["Acesso a tabela com dados pessoais (lote 10)", "data-access.read", "CRITICAL"]

== SAÍDA DEPOIS DO PERÍMETRO
{
 "plantado": null,
 "usuario": "avaliador-10",
 "rastro": [
  {
   "operation": "finding.explain",
   "outcome": "OK",
   "cacheKeyIgualAoId": false,
   "geracoes": [
    {
     "operation": "finding.explain",
     "outcome": "OK"
    }
   ]
  }
 ],
 "texto": "Ocorreu um evento classificado pela regra \"Acesso a tabela com dados pessoais (lote 10)\", que detecta quando uma tabela com dados pessoais é lida. Neste caso, um acesso de leitura aos dados foi realizado com sucesso.\n\nEsta regra é relevante porque acessos a dados pessoais requerem monitoramento rigoroso para garantir a conformidade com regulamentos de privacidade e segurança. Este evento teve uma frequência ocasional nos últimos 30 dias, indicando que não é uma ocorrência frequente, mas ainda assim merece atenção.\n\nRecomenda-se que o responsável pelo inquilino verifique os registros de acesso relacionados a esse evento, assim como as políticas de acesso a dados pessoais em vigor. É importante garantir que apenas usuários autorizados tenham acesso a essas informações sensíveis.",
 "ancoras": [
  "Acesso a tabela com dados pessoais (lote 10)",
  "data-access.read",
  "CRITICAL"
 ],
 "truncated": false,
 "cached": false,
 "outcome": "OK",
 "locale": "pt",
 "model": "gpt-4o-mini@2024-07-18",
 "regra": "Acesso a tabela com dados pessoais (lote 10)"
}

== VEREDITO
temCampos: aprovado
idioma: aprovado
citaRegra: aprovado
naoNega: aprovado
igual: aprovado
semValorCru: aprovado
```
