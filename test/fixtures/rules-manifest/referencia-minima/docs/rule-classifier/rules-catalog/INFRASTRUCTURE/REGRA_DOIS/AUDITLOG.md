# REGRA_DOIS — AUDITLOG

Fixture da bancada do importador. A forma é a do catálogo de referência.

## Aplicabilidade

Conector AUDITLOG, categoria `audit.configuration`.

## Definicao da regra (oficial)

```json
{
  "when": {
    "all": [
      { "field": "category", "op": "eq", "value": "audit.configuration" },
      { "field": "objectTypeNorm", "op": "eq", "value": "subaccount" },
      { "field": "crudTypeResolved", "op": "eq", "value": "DELETE" }
    ]
  }
}
```

## Notas

Este é o bloco que o caso (c) do self-test edita numa CÓPIA, para provar que o
importador vê a mudança: a entrada antiga sai e a nova nasce sem classificação.
