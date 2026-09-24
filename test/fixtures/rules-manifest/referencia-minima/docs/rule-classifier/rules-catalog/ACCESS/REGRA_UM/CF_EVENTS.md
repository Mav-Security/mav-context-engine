# REGRA_UM — CF_EVENTS

Fixture da bancada do importador. A forma é a do catálogo de referência.

## Aplicabilidade

Conector CF_EVENTS, categoria `cf.audit`.

## Exemplo de evento (real, linha 9 do snapshot diario)

```json
{
  "time": "2026-04-15T20:02:12Z",
  "category": "cf.audit",
  "cfEventType": "audit.user.space_auditor_add",
  "actor.type": "user",
  "actor.name": "operador@empresa.com",
  "target.type": "user",
  "target.name": "membro@empresa.com",
  "space.guid": "1d12c636-1f98-492c-8162-3a2fb06d9c1e",
  "organization.guid": "20688f6b-a85a-459c-9dcb-c384c169df13"
}
```

## Definicao da regra (oficial)

```json
{
  "when": {
    "all": [
      { "field": "category", "op": "eq", "value": "cf.audit" },
      { "field": "cfEventType", "op": "regex", "value": "^audit\\.user\\.space_[a-z_]+_add$" },
      { "field": "isSystemUser", "op": "eq", "value": "false" }
    ]
  },
  "severity": {
    "default": "P2",
    "byRole": {
      "space_auditor": { "critLevelId": "P1", "label": "risco alto" },
      "space_developer": { "critLevelId": "P2", "label": "risco medio" }
    }
  }
}
```

## Variante oficial: Papel A (P1)

```json
{
  "when": {
    "all": [
      { "field": "category", "op": "eq", "value": "cf.audit" },
      { "field": "cfEventType", "op": "eq", "value": "audit.user.space_auditor_add" },
      { "field": "isSystemUser", "op": "eq", "value": "false" }
    ]
  }
}
```

## Sugestao: elevacao por dominio de email do alvo

Proposta sem sinal comprovado no snapshot — fica no catálogo como candidata.

```json
{
  "when": {
    "all": [
      { "field": "category", "op": "eq", "value": "cf.audit" },
      { "field": "cfEventType", "op": "eq", "value": "audit.user.space_auditor_add" },
      { "field": "target.name", "op": "regex", "value": "@externo\\.invalid$" }
    ]
  }
}
```
