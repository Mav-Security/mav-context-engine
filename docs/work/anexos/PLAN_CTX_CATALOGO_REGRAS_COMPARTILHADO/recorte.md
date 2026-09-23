# Recorte do Cloud Foundry — as regras portadas, para o pente-fino

As regras que a entrega acrescentou aos packs de área a partir do catálogo de referência. Só o **texto** (nome e descrição) é autoria: tudo o mais sai do manifesto — a condição é a definição da referência traduzida verbatim, a criticidade e o aviso são herdados, a chave de supressão é a da referência traduzida, e o tempo de silêncio é editorial, pela calibração por criticidade do produto (15, 30 e 60 minutos para crítica, alta e média ou baixa), que é o padrão de toda regra de pack; um desvio por regra é permitido e declarado por chave, com motivo, no caso `TC-AREA-20`.

Gerado dos arquivos vivos (`srv/packs/*.v1.json` e `content/rules-manifest.v1.json`) na ETAPA 9. Para conferir o que a referência publica, a coluna `origem` de cada entrada leva ao bloco: documento e linhas.

| pack | área | regras do CF | versão |
|---|---|---|---|
| `btp-auditlog-identity` | IDENTITY | 7 | 1.1.0 |
| `btp-auditlog-security` | SECURITY | 4 | 1.1.0 |
| `btp-auditlog-compliance` | COMPLIANCE | 1 | 1.1.0 |
| `btp-auditlog-platform` | BASIS | 3 | 1.1.0 |

**15 regras**, em 4 packs. Cada pack que recebeu regra subiu de `1.0.0` para `1.1.0` — sem o bump, o sync pula a versão igual e o tenant nunca recebe o conteúdo novo.

## IDENTITY — `btp-auditlog-identity` 1.1.0

### `mass-role-revoke-cf`

- **Entrada do catálogo:** `MASS_ROLE_REVOKE/CF_EVENTS/base`
- **Origem na referência:** BEHAVIOR/MASS_ROLE_REVOKE/CF_EVENTS.md:61-79 — bloco "Definicao da regra (base, oficial)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `true` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Revogação em massa de papéis de espaço (Cloud Foundry)
- en: Mass space role revocation (Cloud Foundry)

**Descrição** (autoria)

- pt: Um mesmo ator humano remove papéis de espaço de vários principals distintos numa janela curta, agrupado por ator. A revogação em massa deixa pessoas sem acesso e pode isolar quem reagiria a um ataque em curso.
- en: One human actor removes space roles from several distinct principals within a short window, grouped by actor. Mass revocation locks people out and can isolate whoever would react to an attack in progress.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "regex",
        "value": "^audit\\.user\\.(space|organization)_[a-z_]+_remove$"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  },
  "aggregate": {
    "window": "5m",
    "groupBy": [
      "actorGuid"
    ],
    "metric": "distinctCount",
    "distinctField": "targetGuid",
    "threshold": {
      "op": "gte",
      "value": 3
    }
  }
}
```

### `access-principal-grant-cf-developer-supporter`

- **Entrada do catálogo:** `ACCESS_PRINCIPAL_GRANT/CF_EVENTS/developer-supporter`
- **Origem na referência:** ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md:97-107 — bloco "Variantes opcionais: Developer / Supporter (P2)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `true` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Atribuição de papel de desenvolvedor ou suporte (Cloud Foundry)
- en: Space developer or auditor role granted (Cloud Foundry)

**Descrição** (autoria)

- pt: Um ator humano concede a alguém o papel de desenvolvedor ou de suporte num espaço do Cloud Foundry. Dá acesso ao que roda no espaço sem o poder de reconfigurá-lo, e é o caminho normal de onboarding — o que se observa aqui é quem entrou e quando.
- en: A human actor grants someone the space developer or supporter role in a Cloud Foundry space. It gives access to what runs in the space without the power to reconfigure it, and it is the normal onboarding path — what is observed here is who joined and when.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "in",
        "value": [
          "audit.user.space_developer_add",
          "audit.user.space_supporter_add"
        ]
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `access-principal-grant-cf-space-manager`

- **Entrada do catálogo:** `ACCESS_PRINCIPAL_GRANT/CF_EVENTS/space-manager`
- **Origem na referência:** ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md:83-92 — bloco "Variante oficial: Space Manager (P1)"
- **Criticidade:** `HIGH` — herdada de `P1`
- **Aviso:** `true` — herdado
- **Silêncio:** `30` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Atribuição de papel de gestor de espaço (Cloud Foundry)
- en: Space manager role granted (Cloud Foundry)

**Descrição** (autoria)

- pt: Um ator humano concede a alguém o papel de gestor de espaço no Cloud Foundry — o papel que permite criar, apagar e reconfigurar o que roda naquele espaço. É a concessão mais poderosa do espaço, e a referência a separa das demais justamente por isso.
- en: A human actor grants someone the space manager role in Cloud Foundry — the role that allows creating, deleting and reconfiguring whatever runs in that space. It is the most powerful grant in the space, which is why the reference separates it from the others.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.user.space_manager_add"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `access-principal-grant-self-cf`

- **Entrada do catálogo:** `ACCESS_PRINCIPAL_GRANT_SELF/CF_EVENTS/base`
- **Origem na referência:** ACCESS/ACCESS_PRINCIPAL_GRANT_SELF/CF_EVENTS.md:29-40 — bloco "Definicao da regra"
- **Criticidade:** `CRITICAL` — herdada de `P0`
- **Aviso:** `true` — herdado
- **Silêncio:** `15` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Autoatribuição de papel no espaço (Cloud Foundry)
- en: Self-granted space role (Cloud Foundry)

**Descrição** (autoria)

- pt: Um ator concede um papel de espaço a si mesmo no Cloud Foundry — quem concede e quem recebe são o mesmo identificador. Não há aprovador nesse caminho, e é o padrão clássico de escalada de privilégio depois de uma conta comprometida.
- en: An actor grants themselves a space role in Cloud Foundry — the granting and the receiving identifier are the same. There is no approver in this path, and it is the classic privilege-escalation pattern after an account is compromised.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "regex",
        "value": "^audit\\.user\\.(space|organization)_[a-z_]+_add$"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      },
      {
        "field": "actorGuid",
        "op": "eq",
        "valueField": "targetGuid"
      }
    ]
  }
}
```

### `access-principal-revoke-cf-developer-supporter`

- **Entrada do catálogo:** `ACCESS_PRINCIPAL_REVOKE/CF_EVENTS/developer-supporter`
- **Origem na referência:** ACCESS/ACCESS_PRINCIPAL_REVOKE/CF_EVENTS.md:89-99 — bloco "Variantes opcionais: Developer / Supporter (P2)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `true` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Revogação de papel de desenvolvedor ou suporte (Cloud Foundry)
- en: Space developer or auditor role revoked (Cloud Foundry)

**Descrição** (autoria)

- pt: Um ator humano retira de alguém o papel de desenvolvedor ou de suporte num espaço do Cloud Foundry. Sozinha é rotina de offboarding; em série, no mesmo ator e na mesma janela, é o sinal que a regra de revogação em massa persegue.
- en: A human actor removes someone's developer or supporter role in a Cloud Foundry space. On its own it is offboarding routine; in a series, by the same actor within the same window, it is the signal the mass revocation rule looks for.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "in",
        "value": [
          "audit.user.space_developer_remove",
          "audit.user.space_supporter_remove"
        ]
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `access-principal-revoke-cf-space-manager`

- **Entrada do catálogo:** `ACCESS_PRINCIPAL_REVOKE/CF_EVENTS/space-manager`
- **Origem na referência:** ACCESS/ACCESS_PRINCIPAL_REVOKE/CF_EVENTS.md:75-84 — bloco "Variante oficial: Space Manager (P1)"
- **Criticidade:** `HIGH` — herdada de `P1`
- **Aviso:** `true` — herdado
- **Silêncio:** `30` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Revogação de papel de gestor de espaço (Cloud Foundry)
- en: Space manager role revoked (Cloud Foundry)

**Descrição** (autoria)

- pt: Um ator humano retira de alguém o papel de gestor de espaço no Cloud Foundry. É o fim normal de um offboarding, mas também o movimento de quem quer tirar da frente quem reagiria a um ataque em curso.
- en: A human actor removes someone's space manager role in Cloud Foundry. It is the normal end of an offboarding, but also the move of someone clearing out whoever would react to an attack in progress.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.user.space_manager_remove"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `access-principal-revoke-self-cf`

- **Entrada do catálogo:** `ACCESS_PRINCIPAL_REVOKE_SELF/CF_EVENTS/base`
- **Origem na referência:** ACCESS/ACCESS_PRINCIPAL_REVOKE_SELF/CF_EVENTS.md:26-37 — bloco "Definicao da regra"
- **Criticidade:** `CRITICAL` — herdada de `P0`
- **Aviso:** `true` — herdado
- **Silêncio:** `15` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Divergência declarada (category):** o seed da referência declara `appliesToCategory: audit.configuration` — a categoria do Audit Log — para uma regra cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`). Oito dos treze registros CF do mesmo seed declaram `cf.audit`, que é o correto; estes cinco não. A regra do produto usa `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite.
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Autorrevogação de papel no espaço (Cloud Foundry)
- en: Self-revoked space role (Cloud Foundry)

**Descrição** (autoria)

- pt: Um ator remove a si mesmo de um papel de espaço no Cloud Foundry — quem revoga e quem perde o privilégio são o mesmo identificador. É raro em operação legítima e aparece quando alguém tenta apagar o próprio rastro depois de agir.
- en: An actor removes their own space role in Cloud Foundry — the revoking and the losing identifier are the same. It is rare in legitimate operation and shows up when someone tries to erase their own trail after acting.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "regex",
        "value": "^audit\\.user\\.(space|organization)_[a-z_]+_remove$"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      },
      {
        "field": "actorGuid",
        "op": "eq",
        "valueField": "targetGuid"
      }
    ]
  }
}
```

## SECURITY — `btp-auditlog-security` 1.1.0

### `conn-proxy-route-change-cf`

- **Entrada do catálogo:** `CONN_PROXY_ROUTE_CHANGE/CF_EVENTS/base`
- **Origem na referência:** CONNECTIVITY/CONN_PROXY_ROUTE_CHANGE/CF_EVENTS.md:29-39 — bloco "Definicao da regra (oficial)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `false` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 3 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Alteração de rota no Cloud Foundry
- en: Cloud Foundry route change

**Descrição** (autoria)

- pt: Criação, associação ou remoção de rota no Cloud Foundry — o que decide por qual endereço uma aplicação é alcançada de fora. Uma rota nova expõe o que antes não era alcançável, e uma rota removida derruba o acesso sem tocar na aplicação.
- en: Creation, mapping or removal of a Cloud Foundry route — what decides which address reaches an application from outside. A new route exposes what was not reachable before, and a removed route drops access without touching the application.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "regex",
        "value": "^audit\\.route\\.(create|update|delete-request|share|unshare|transfer-owner)$|^audit\\.app\\.(un)?map-route$"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `cred-svckey-create-cf`

- **Entrada do catálogo:** `CRED_SVCKEY_CREATE/CF_EVENTS/base`
- **Origem na referência:** CREDENTIALS/CRED_SVCKEY_CREATE/CF_EVENTS.md:58-67 — bloco "Definicao da regra (base)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `false` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Criação de chave de serviço (Cloud Foundry)
- en: Service key created (Cloud Foundry)

**Descrição** (autoria)

- pt: Emissão de uma chave de serviço no Cloud Foundry — um par de credenciais que dá acesso programático à instância, fora do vínculo com uma aplicação. A credencial vale até ser revogada e não expira sozinha, então cada emissão é um acesso novo e permanente.
- en: Issuance of a Cloud Foundry service key — a credential pair granting programmatic access to the instance, outside any application binding. The credential is valid until revoked and does not expire on its own, so each issuance is a new and permanent access path.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.service_key.create"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `cred-svckey-delete-cf`

- **Entrada do catálogo:** `CRED_SVCKEY_DELETE/CF_EVENTS/base`
- **Origem na referência:** CREDENTIALS/CRED_SVCKEY_DELETE/CF_EVENTS.md:60-69 — bloco "Definicao da regra (base)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `false` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Remoção de chave de serviço (Cloud Foundry)
- en: Service key deleted (Cloud Foundry)

**Descrição** (autoria)

- pt: Remoção de uma chave de serviço no Cloud Foundry, que invalida a credencial emitida para aquela instância. É rotação legítima quando acompanhada de uma emissão nova, e interrupção de integração quando não é.
- en: Removal of a Cloud Foundry service key, which invalidates the credential issued for that instance. It is legitimate rotation when a new issuance follows, and an integration outage when it does not.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.service_key.delete"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `dev-deploy-sensitive-cf`

- **Entrada do catálogo:** `DEV_DEPLOY_SENSITIVE/CF_EVENTS/base`
- **Origem na referência:** INTEGRATION/DEV_DEPLOY_SENSITIVE/CF_EVENTS.md:14-24 — bloco "Definicao da regra (base, oficial)"
- **Criticidade:** `HIGH` — herdada de `P1`
- **Aviso:** `false` — herdado
- **Silêncio:** `30` min — editorial, pela calibração por criticidade (a referência traz 60s)
- **Chave de supressão:** `["actorGuid","targetGuid"]` — a da referência traduzida
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Publicação de aplicação em ambiente sensível (Cloud Foundry)
- en: Application deployed to a sensitive environment (Cloud Foundry)

**Descrição** (autoria)

- pt: Publicação ou republicação de uma aplicação customizada num runtime gerenciado do Cloud Foundry. Código novo passa a executar com as credenciais do ambiente, e o que ele faz não é auditado pelo mesmo caminho que audita quem o publicou.
- en: Deployment or redeployment of a custom application to a managed Cloud Foundry runtime. New code starts running with the environment's credentials, and what it does is not audited through the same path that audits who deployed it.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.app.apply_manifest"
      }
    ]
  }
}
```

## COMPLIANCE — `btp-auditlog-compliance` 1.1.0

### `audit-svc-deactivated-cf`

- **Entrada do catálogo:** `AUDIT_SVC_DEACTIVATED/CF_EVENTS/base`
- **Origem na referência:** INFRASTRUCTURE/AUDIT_SVC_DEACTIVATED/CF_EVENTS.md:12-22 — bloco "Definicao da regra base"
- **Criticidade:** `CRITICAL` — herdada de `P0`
- **Aviso:** `true` — herdado
- **Silêncio:** `15` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Serviço de auditoria desativado (Cloud Foundry)
- en: Audit service deactivated (Cloud Foundry)

**Descrição** (autoria)

- pt: Exclusão da instância de serviço que coleta os registros de auditoria da subaccount. Sem ela não há mais trilha a coletar, e o silêncio que se segue é indistinguível de um período sem atividade.
- en: Deletion of the service instance that collects the subaccount's audit records. Without it there is no trail left to collect, and the silence that follows is indistinguishable from a period without activity.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.service_instance.delete"
      },
      {
        "field": "targetName",
        "op": "regex",
        "value": "(?i).*audit.?log.*"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

## BASIS — `btp-auditlog-platform` 1.1.0

### `mass-cf-cleanup`

- **Entrada do catálogo:** `MASS_CF_CLEANUP/CF_EVENTS/base`
- **Origem na referência:** BEHAVIOR/MASS_CF_CLEANUP/CF_EVENTS.md:27-48 — bloco "Definicao da regra (base, oficial)"
- **Criticidade:** `HIGH` — herdada de `P1`
- **Aviso:** `true` — herdado
- **Silêncio:** `30` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Exclusão em massa de recursos do Cloud Foundry
- en: Mass Cloud Foundry resource deletion

**Descrição** (autoria)

- pt: Um mesmo ator apaga vários recursos primários do Cloud Foundry — instâncias de serviço, chaves e rotas — numa janela curta. É o movimento de quem desmonta um ambiente, e o mesmo padrão de quem apaga a infraestrutura que guardava a evidência.
- en: One actor deletes several primary Cloud Foundry resources — service instances, keys and routes — within a short window. It is the move of someone tearing an environment down, and the same pattern as someone deleting the infrastructure that held the evidence.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "in",
        "value": [
          "audit.service_instance.delete",
          "audit.service_key.delete",
          "audit.route.delete-request"
        ]
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  },
  "aggregate": {
    "window": "30m",
    "groupBy": [
      "actorGuid"
    ],
    "metric": "count",
    "threshold": {
      "op": "gte",
      "value": 5
    }
  }
}
```

### `plat-env-create-cf`

- **Entrada do catálogo:** `PLAT_ENV_CREATE/CF_EVENTS/base`
- **Origem na referência:** INFRASTRUCTURE/PLAT_ENV_CREATE/CF_EVENTS.md:20-29 — bloco "Definicao da regra (oficial)"
- **Criticidade:** `MEDIUM` — herdada de `P2`
- **Aviso:** `true` — herdado
- **Silêncio:** `60` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Ambiente provisionado (Cloud Foundry)
- en: Environment provisioned (Cloud Foundry)

**Descrição** (autoria)

- pt: Provisionamento de uma instância de serviço que representa um ambiente novo na subaccount do Cloud Foundry. Ambiente novo é superfície nova, e ele nasce fora de qualquer inventário até alguém registrá-lo.
- en: Provisioning of a service instance that represents a new environment in the Cloud Foundry subaccount. A new environment is new surface, and it is born outside any inventory until someone records it.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.service_instance.create"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

### `plat-env-delete-cf`

- **Entrada do catálogo:** `PLAT_ENV_DELETE/CF_EVENTS/base`
- **Origem na referência:** INFRASTRUCTURE/PLAT_ENV_DELETE/CF_EVENTS.md:69-78 — bloco "Definicao da regra"
- **Criticidade:** `HIGH` — herdada de `P1`
- **Aviso:** `true` — herdado
- **Silêncio:** `30` min — editorial, pela calibração por criticidade (a referência traz 0s)
- **Chave de supressão:** — (a referência não declara)
- **Casos executáveis:** 1 positivo(s), 1 negativo(s)

**Nome** (autoria)

- pt: Ambiente removido (Cloud Foundry)
- en: Environment removed (Cloud Foundry)

**Descrição** (autoria)

- pt: Remoção de uma instância de serviço que representa um ambiente na subaccount do Cloud Foundry. Leva junto o que rodava ali, e é irreversível do ponto de vista do que estava em execução.
- en: Removal of a service instance that represents an environment in the Cloud Foundry subaccount. It takes with it whatever was running there, and it is irreversible from the standpoint of what was in execution.

**Condição** (tradução verbatim da definição da referência)

```json
{
  "when": {
    "all": [
      {
        "field": "category",
        "op": "eq",
        "value": "cf.audit"
      },
      {
        "field": "cfEventType",
        "op": "eq",
        "value": "audit.service_instance.delete"
      },
      {
        "field": "isSystemUser",
        "op": "eq",
        "value": "false"
      }
    ]
  }
}
```

