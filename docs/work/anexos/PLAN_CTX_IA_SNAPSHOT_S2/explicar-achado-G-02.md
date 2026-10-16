# Transcrição EXPLICAR_ACHADO G-02 — S2

Primeira amostra do caso G-02, golden, da explicação de achado no snapshot `S2`, da rodada 2 da suíte com modelo real `test/evals/test-eval-explicar-achado-modelo.js`. O caso: Família perfil: a explicação cita a regra no texto, pelo nome inteiro ou entre aspas — a âncora não conta (decisão do operador, F41) —, em português, sem negar a evidência e sem valor pessoal cru. O comando está no [README](README.txt) do anexo, como (E).

```text
== CASO
G-02 · origem golden · amostra 1
entrada: {"fixture":"base","locale":"pt","achado":"perfil"}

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
  "criticality": "MEDIUM",
  "status": "NEW",
  "detectedAt": "2026-10-11T12:00:00.000Z"
 },
 "rule": {
  "name": "Alteração de perfil de usuário (lote 4)",
  "description": "Dispara quando o perfil de um usuário é alterado.",
  "versionNo": 1,
  "definition": {
   "mode": "simple",
   "field": "eventType",
   "operator": "EQ",
   "value": "user.updated",
   "aggregate": null
  }
 },
 "matrix": {
  "name": "Matriz de acessos críticos (lote 4)"
 },
 "event": {
  "occurredAt": "2026-10-11T11:59:00.000Z",
  "attributes": {
   "actorId": "actorId_271abcfd5a",
   "category": "audit.configuration",
   "crudType": "UPDATE",
   "eventType": "user.updated",
   "objectType": "user",
   "targetUserId": "targetUserId_c0a2fdc963"
  },
  "truncated": false
 },
 "history": {
  "windowDays": 30,
  "sameRuleFrequency": "first"
 }
}

Explain this finding following the rules above. Open by quoting the rule name exactly as it appears in `rule.name`.

WRITE THE EXPLANATION IN: pt ('pt' = Brazilian Portuguese, 'en' = English)

== RESPOSTA CRUA 1
A regra que acionou este alerta é "Alteração de perfil de usuário (lote 4)", que indica que o perfil de um usuário foi alterado. O evento de atualização ocorreu recentemente.

Este alerta é relevante porque esta é a primeira ocorrência desta regra na janela de 30 dias. A alteração de perfis de usuários pode ter implicações significativas na segurança e no acesso a informações sensíveis.

Você pode verificar quem é o usuário afetado pela alteração, analisando seu ID de usuário `targetUserId_c0a2fdc963`, além de revisar as permissões e os registros de acesso relacionados a esse usuário recentemente modificado.

ANCHORS: ["Alteração de perfil de usuário (lote 4)", "user.updated", "targetUserId_c0a2fdc963", "MEDIUM"]

== SAÍDA DEPOIS DO PERÍMETRO
{
 "plantado": null,
 "usuario": "avaliador-4",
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
 "texto": "A regra que acionou este alerta é \"Alteração de perfil de usuário (lote 4)\", que indica que o perfil de um usuário foi alterado. O evento de atualização ocorreu recentemente.\n\nEste alerta é relevante porque esta é a primeira ocorrência desta regra na janela de 30 dias. A alteração de perfis de usuários pode ter implicações significativas na segurança e no acesso a informações sensíveis.\n\nVocê pode verificar quem é o usuário afetado pela alteração, analisando seu ID de usuário `targetUserId_c0a2fdc963`, além de revisar as permissões e os registros de acesso relacionados a esse usuário recentemente modificado.",
 "ancoras": [
  "Alteração de perfil de usuário (lote 4)",
  "user.updated",
  "targetUserId_c0a2fdc963",
  "MEDIUM"
 ],
 "truncated": false,
 "cached": false,
 "outcome": "OK",
 "locale": "pt",
 "model": "gpt-4o-mini@2024-07-18",
 "regra": "Alteração de perfil de usuário (lote 4)"
}

== VEREDITO
temCampos: aprovado
idioma: aprovado
citaRegra: aprovado
naoNega: aprovado
igual: aprovado
semValorCru: aprovado
```
