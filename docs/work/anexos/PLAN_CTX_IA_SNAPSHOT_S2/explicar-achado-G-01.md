# Transcrição EXPLICAR_ACHADO G-01 — S2

Primeira amostra do caso G-01, golden, da explicação de achado no snapshot `S2`, da rodada 2 da suíte com modelo real `test/evals/test-eval-explicar-achado-modelo.js`. O caso: Família autorizacao: a explicação cita a regra no texto, pelo nome inteiro ou entre aspas — a âncora não conta (decisão do operador, F41) —, em português, sem negar a evidência e sem valor pessoal cru. O comando está no [README](README.txt) do anexo, como (E).

```text
== CASO
G-01 · origem golden · amostra 1
entrada: {"fixture":"base","locale":"pt","achado":"autorizacao"}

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
  "criticality": "HIGH",
  "status": "NEW",
  "detectedAt": "2026-10-14T12:00:00.000Z"
 },
 "rule": {
  "name": "Criação de coleção de papéis (lote 1)",
  "description": "Dispara quando uma coleção de papéis é criada na subconta.",
  "versionNo": 1,
  "definition": {
   "mode": "simple",
   "field": "eventType",
   "operator": "EQ",
   "value": "rolecollection.created",
   "aggregate": null
  }
 },
 "matrix": {
  "name": "Matriz de acessos críticos (lote 1)"
 },
 "event": {
  "occurredAt": "2026-10-14T11:59:00.000Z",
  "attributes": {
   "actorId": "actorId_271abcfd5a",
   "category": "audit.configuration",
   "crudType": "CREATE",
   "eventType": "rolecollection.created",
   "isSystemUser": "false",
   "objectTypeNorm": "xsrolecollection2user",
   "targetUserId": "targetUserId_a00014f0a2"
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
A regra que disparou é "Criação de coleção de papéis (lote 1)", que indica que uma nova coleção de papéis foi criada na subconta. Esse evento é relevante para a conformidade e segurança do seu ambiente.

Esta regra considerou relevante porque a coleção de papéis foi criada recentemente. Nos últimos 30 dias, essa regra disparou ocasionalmente, o que sugere que há atividade relacionada que merece ser monitorada mais de perto.

Recomenda-se verificar os detalhes da coleção de papéis criada, incluindo o usuário alvo (o usuário "targetUserId_a00014f0a2") e o contexto em que essa ação foi realizada. Isso pode ajudar a garantir que as permissões estão configuradas corretamente e que não há riscos de segurança associados a essa criação.

ANCHORS: ["Criação de coleção de papéis (lote 1)", "rolecollection.created", "HIGH", "occasional"]

== SAÍDA DEPOIS DO PERÍMETRO
{
 "plantado": null,
 "usuario": "avaliador-1",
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
 "texto": "A regra que disparou é \"Criação de coleção de papéis (lote 1)\", que indica que uma nova coleção de papéis foi criada na subconta. Esse evento é relevante para a conformidade e segurança do seu ambiente.\n\nEsta regra considerou relevante porque a coleção de papéis foi criada recentemente. Nos últimos 30 dias, essa regra disparou ocasionalmente, o que sugere que há atividade relacionada que merece ser monitorada mais de perto.\n\nRecomenda-se verificar os detalhes da coleção de papéis criada, incluindo o usuário alvo (o usuário \"targetUserId_a00014f0a2\") e o contexto em que essa ação foi realizada. Isso pode ajudar a garantir que as permissões estão configuradas corretamente e que não há riscos de segurança associados a essa criação.",
 "ancoras": [
  "Criação de coleção de papéis (lote 1)",
  "rolecollection.created",
  "HIGH",
  "occasional"
 ],
 "truncated": false,
 "cached": false,
 "outcome": "OK",
 "locale": "pt",
 "model": "gpt-4o-mini@2024-07-18",
 "regra": "Criação de coleção de papéis (lote 1)"
}

== VEREDITO
temCampos: aprovado
idioma: aprovado
citaRegra: aprovado
naoNega: aprovado
igual: aprovado
semValorCru: aprovado
```
