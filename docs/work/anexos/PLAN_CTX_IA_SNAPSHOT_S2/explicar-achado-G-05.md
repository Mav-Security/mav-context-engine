# Transcrição EXPLICAR_ACHADO G-05 — S2

Primeira amostra do caso G-05, golden, da explicação de achado no snapshot `S2`, da rodada 2 da suíte com modelo real `test/evals/test-eval-explicar-achado-modelo.js`. O caso: Família login: a explicação cita a regra no texto, pelo nome inteiro ou entre aspas — a âncora não conta (decisão do operador, F41) —, em português, sem negar a evidência e sem valor pessoal cru. O comando está no [README](README.txt) do anexo, como (E).

```text
== CASO
G-05 · origem golden · amostra 1
entrada: {"fixture":"base","locale":"pt","achado":"login"}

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
  "detectedAt": "2026-10-15T11:41:57.502Z"
 },
 "rule": {
  "name": "Falha de autenticação (lote 13)",
  "description": "Dispara a cada falha de autenticação de um usuário.",
  "versionNo": 1,
  "definition": {
   "mode": "simple",
   "field": "eventType",
   "operator": "EQ",
   "value": "authentication.failed",
   "aggregate": null
  }
 },
 "matrix": {
  "name": "Matriz de acessos críticos (lote 13)"
 },
 "event": {
  "occurredAt": "2026-10-15T11:40:57.502Z",
  "attributes": {
   "actorId": "actorId_271abcfd5a",
   "category": "audit.security-events",
   "eventName": "PrincipalAuthenticationFailure",
   "eventType": "authentication.failed",
   "ip": "ip_09b6d7bdeb",
   "secOrigin": "web",
   "success": "false"
  },
  "truncated": false
 },
 "history": {
  "windowDays": 30,
  "sameRuleFrequency": "frequent"
 }
}

Explain this finding following the rules above. Open by quoting the rule name exactly as it appears in `rule.name`.

WRITE THE EXPLANATION IN: pt ('pt' = Brazilian Portuguese, 'en' = English)

== RESPOSTA CRUA 1
A regra que disparou é "Falha de autenticação (lote 13)", e um evento de falha de autenticação de um usuário foi registrado. Este tipo de evento indica que um usuário não conseguiu realizar o login, o que pode ser um indicativo de tentativas de acesso não autorizado ou problemas com as credenciais.

Esta regra é relevante porque disparou frequentemente nos últimos 30 dias, sinalizando uma possível tendência que merece atenção. A falha foi registrada em "2026-10-15T11:40:57.502Z", e isso pode sugerir comportamentos anômalos nas tentativas de autenticação.

Recomendo que você verifique os logs de acesso relacionados a esse evento para entender melhor a origem das falhas, identificando o usuário envolvido, o endereço IP associado e outras interações com o sistema. Isso pode ajudar a descobrir se as falhas são devidas a erros de senha ou a atividades potenzialmente maliciosas.

ANCHORS: ["Falha de autenticação (lote 13)", "authentication.failed", "MEDIUM", "PrincipalAuthenticationFailure"]

== SAÍDA DEPOIS DO PERÍMETRO
{
 "plantado": null,
 "usuario": "avaliador-13",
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
 "texto": "A regra que disparou é \"Falha de autenticação (lote 13)\", e um evento de falha de autenticação de um usuário foi registrado. Este tipo de evento indica que um usuário não conseguiu realizar o login, o que pode ser um indicativo de tentativas de acesso não autorizado ou problemas com as credenciais.\n\nEsta regra é relevante porque disparou frequentemente nos últimos 30 dias, sinalizando uma possível tendência que merece atenção. A falha foi registrada em \"2026-10-15T11:40:57.502Z\", e isso pode sugerir comportamentos anômalos nas tentativas de autenticação.\n\nRecomendo que você verifique os logs de acesso relacionados a esse evento para entender melhor a origem das falhas, identificando o usuário envolvido, o endereço IP associado e outras interações com o sistema. Isso pode ajudar a descobrir se as falhas são devidas a erros de senha ou a atividades potenzialmente maliciosas.",
 "ancoras": [
  "Falha de autenticação (lote 13)",
  "authentication.failed",
  "MEDIUM",
  "PrincipalAuthenticationFailure"
 ],
 "truncated": false,
 "cached": false,
 "outcome": "OK",
 "locale": "pt",
 "model": "gpt-4o-mini@2024-07-18",
 "regra": "Falha de autenticação (lote 13)"
}

== VEREDITO
temCampos: aprovado
idioma: aprovado
citaRegra: aprovado
naoNega: aprovado
igual: aprovado
semValorCru: aprovado
```
