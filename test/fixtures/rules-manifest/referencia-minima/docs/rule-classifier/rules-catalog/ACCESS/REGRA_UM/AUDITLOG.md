# REGRA_UM — AUDITLOG

Fixture da bancada do importador. A forma é a do catálogo de referência.

## Aplicabilidade

Conector AUDITLOG, categoria `audit.configuration`.

## Exemplo de evento (real, linha 1 do snapshot diario)

```json
{
  "time": "2026-04-15T20:10:00.000Z",
  "category": "audit.configuration",
  "user": "user/sap.default/admin@empresa.com",
  "message": {
    "object": { "type": "xs_rolecollection", "id": { "crudType": "CREATE", "rolecollection_name": "RC de teste" } },
    "success": true
  }
}
```

## Definicao da regra (oficial)

```json
{
  "when": {
    "all": [
      { "field": "category", "op": "eq", "value": "audit.configuration" },
      { "field": "objectTypeNorm", "op": "eq", "value": "xsrolecollection" },
      { "field": "crudTypeResolved", "op": "eq", "value": "CREATE" },
      { "field": "isSystemUser", "op": "eq", "value": "false" }
    ]
  }
}
```

## Notas

O bloco abaixo NÃO é JSON estrito — é elisão de prosa, e o importador precisa
contá-lo como bloco inválido em vez de engoli-lo em silêncio.

```json
{ ... }
```
