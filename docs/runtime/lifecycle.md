# Runtime — ciclo de vida SaaS e purge-sweep (`mtx/sidecar/lib/lifecycle.js`)

> Categoria **B — scheduler in-process** ([guide.md §6.3](guide.md)) rodando no **sidecar mtxs**
> (`mav-context-engine-mtx`), não no `srv`. Cobre também os hooks event-driven de
> subscribe/unsubscribe que moram no mesmo módulo.

## 1. Visão geral

Anota o ciclo de vida das assinaturas SaaS nas tabelas da **plataforma** (container do
provider, binding `mav-context-engine-hdi`) e executa o expurgo pós-grace dos containers
de tenant. É in-process no sidecar porque os serviços do cds-mtxs
(`cds.xt.SaasProvisioningService`, `cds.xt.DeploymentService`) só existem lá — um worker
dedicado exigiria chamada HTTP autenticada de volta ao sidecar para cada operação, com
custo e superfície extras que a frequência (boot + a cada 6 h) não justifica.

```
subscribe (saas-registry)          unsubscribe (saas-registry)
        │                                   │
        ▼                                   ▼
after UPDATE tenant                on DELETE tenant (override prepend —
  upsert Tenants ONBOARDING          o default do mtxs NUNCA roda)
        │                            marca INACTIVE + unsubscribedAt
after subscribe (DeploymentService)  callback SUCCEEDED ao registry ≈5 s
  marca ACTIVE                       APÓS a resposta (F17; container
                                     SOBREVIVE — grace)
                                            │
                    timer: boot+90s, depois a cada 6h
                                            ▼
                              purge-sweep: INACTIVE com grace vencida
                                → DeploymentService.unsubscribe (deleta container)
                                → status PURGED + ProvisioningLog
```

## 2. Configuração

| Variável | Default | Descrição |
|---|---|---|
| `PURGE_SWEEP_ENABLED` | `true` | Kill-switch: `false` desliga o agendamento do sweep (os hooks continuam ativos) |
| `PURGE_SWEEP_INTERVAL_MS` | `21600000` (6 h, ms) | Intervalo entre varreduras |
| `PURGE_SWEEP_INITIAL_DELAY_MS` | `90000` (90 s, ms) | Atraso da primeira varredura após o boot |
| `PURGE_GRACE_DAYS_DEFAULT` | `30` (dias) | Grace default do ambiente; inteiro 0–365, valores inválidos são ignorados |

Parâmetro lido do banco: `TenantSettings` com `paramName = 'PURGE_GRACE_DAYS'`
(override **por tenant**; validado pelo registry `srv/lib/tenant-settings-registry.js`).
Precedência da grace efetiva: override do tenant > `PURGE_GRACE_DAYS_DEFAULT` > `30`.

## 3. Ciclo de vida

- Inicia em `cds.on('served')` do `mtx/sidecar/server.js`, somente se os serviços mtxs
  **e** `cds.requires['platform-db']` existirem no perfil (em dev/test sem binding, loga
  warn e não registra nada).
- Em produção a conexão da plataforma é um cliente `hdb` dedicado e **lazy**
  (`lib/platform-conn.js` — pitfall §2.7: o `@cap-js/hana` do perfil mtx-sidecar é
  multitenant e ignora binding estático); falha de conexão aparece na primeira anotação,
  nunca no boot.
- Timers com `unref()` — nunca seguram o shutdown do processo.
- Em teste, a suíte de integração sobe o sidecar com `PURGE_SWEEP_ENABLED=false` e chama
  `purgeSweep()` diretamente (varredura manual determinística).
- Reentrada local: o intervalo (horas) é ordens de grandeza maior que a varredura; uma
  execução que falhe apenas loga e espera o próximo tick.

## 4. Aquisição de trabalho (claim)

Sem fila persistida — a estratégia equivalente é *cursor por estado*: cada varredura lê o
conjunto `INACTIVE` inteiro e decide o vencimento em memória:

```sql
SELECT t.tenantId, t.unsubscribedAt, s.paramValue AS graceOverride
  FROM mav_context_platform_Tenants t
  LEFT JOIN mav_context_platform_TenantSettings s
    ON s.tenant_tenantId = t.tenantId AND s.paramName = 'PURGE_GRACE_DAYS'
 WHERE t.status = 'INACTIVE'
```

Não há `FOR UPDATE SKIP LOCKED`: o sidecar roda com `instances: 1` (mta.yaml) e a
operação é idempotente (ver §6). Migração para a fila única de jobs: DT-CTX-PURGE-QUEUE-01.

## 5. Processamento

Por tenant vencido: `DeploymentService.unsubscribe(tenant)` (deleção real do container,
por caminho que **não** passa pelo override do DELETE) → `status = 'PURGED'` →
`ProvisioningLog` passo `container-purged`. Erro em um tenant **continua o lote**:
`404` = container já ausente → marca `PURGED` mesmo assim; outro erro → log `FAILED` e
retry natural na próxima varredura.

## 6. Concorrência

Instância única (`instances: 1`). Ainda assim toda transição é idempotente: `UPDATE` por
`tenantId` com guarda de estado (`status <> 'PURGED'`), `unsubscribe` repetido responde
`404` (tolerado) e o log de passos `OK` não re-insere duplicata. Escalar o sidecar
horizontalmente exige antes migrar o sweep para a fila única (DT-CTX-PURGE-QUEUE-01).

## 7. Dependências externas e tratamento de erros

| Módulo | Caminho | Função |
|---|---|---|
| `@sap/cds-mtxs` | serviços in-process no sidecar | `DeploymentService.unsubscribe`, eventos de subscribe |
| `platform.js` | `mtx/sidecar/lib/platform.js` | todo SQL da plataforma (parametrizado; ponto único) |

| Cenário | Comportamento |
|---|---|
| `platform-db` sem credenciais no binding | hooks não registrados, warn no log (sidecar sobe); conexão é lazy — indisponibilidade aparece na 1ª anotação |
| Falha de anotação no subscribe | `warn` e segue — anotação **nunca** derruba a assinatura |
| Falha de anotação no unsubscribe | **throw sem callback** — o não-2xx da resposta do DELETE sinaliza ao registry, que re-tenta (F17: callback FAILED inline reproduz a corrida) |
| Falha na listagem do sweep | varredura aborta com `warn`; próximo tick tenta de novo |
| Falha de deleção de um container | log `FAILED` daquele tenant; lote continua; retry no próximo tick |

Cuidados com SQL cru (contrato de retorno, caixa de colunas): [pitfalls.md](../standards/pitfalls.md);
aqui todos os SELECTs usam alias quotado para fixar a caixa em HANA e sqlite.

## 8. Dívida técnica e planos

- **DT-CTX-PURGE-QUEUE-01** (média): migrar o `setInterval` para a fila única de jobs
  quando a F3 a entregar (gatilho: F3 em `done/`). Registrada em
  [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md).
