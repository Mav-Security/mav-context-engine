# Candidatos a regra

Fixture da bancada do importador. Bloco de candidato: sem seed, sem pasta de
regra própria — entra no manifesto como proposta, nunca como regra do produto.

## CANDIDATO_UM — exclusao de grupo de autorizacao

```json
{
  "when": {
    "all": [
      { "field": "category", "op": "eq", "value": "audit.configuration" },
      { "field": "objectTypeNorm", "op": "eq", "value": "xsrolecollection" },
      { "field": "crudTypeResolved", "op": "eq", "value": "DELETE" }
    ]
  }
}
```
