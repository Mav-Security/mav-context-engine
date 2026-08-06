# ADR-0007 — Operação do provider sem serviço interno

Não existe serviço/shell "/internal": provisionamento é automático (mtxs + hooks), a trilha é o ProvisioningLog e a operação do provider usa scripts e runbooks.

## Contexto

O produto de referência (Sentinel) mantém um plano de controle `/internal` cross-tenant — uma superfície inteira sem escopo automático de tenant, que a própria equipe documentou como fonte de risco de vazamento e que exige um segundo XSUAA, um segundo shell e onboarding manual. Num produto vendido na SAP Store, o onboarding precisa ser 100% self-service e a superfície de ataque, mínima.

## Decisão

1. **Nenhum serviço nem app interno é construído.** Não há XSUAA dedicado de provider, não há shell interno.
2. **Provisionamento e desprovisionamento são automáticos**: ciclo SaaS pelo `cds-mtxs` + hooks do produto (seed, content pack, tier, pacote de encerramento, expurgo ordenado), com trilha idempotente em `ProvisioningLog`.
3. **Operação do provider** = runbooks versionados (`docs/operations/runbooks/`) + scripts ops versionados; knobs por tenant vivem em `TenantSettings` (registry fechado), editados por script — nunca por endpoint sem escopo.
4. Reavaliação: um mini-console de provider só será considerado se um runbook provar insuficiência operacional recorrente (registrar DT com evidência).

## Alternativas rejeitadas

### Serviço `/internal` cross-tenant (padrão da referência)

- **Descrição:** replicar o plano de controle interno do Sentinel.
- **Motivo da rejeição:** superfície sem escopo estrutural de tenant — exatamente a classe de risco que o isolamento por container elimina; e o custo (XSUAA + shell + apps internos) não se justifica com provisionamento automático.

### Console de administração do provider desde o MVP

- **Descrição:** UI dedicada de operação antes de existir demanda comprovada.
- **Motivo da rejeição:** custo antecipado sem evidência de necessidade; o mtxs reduz a operação manual a exceções, e exceção se opera por runbook.

## Consequências

### Positivas

- Superfície de segurança mínima; nenhuma rota cross-tenant existe para ser mal usada.
- Onboarding sem intervenção humana — condição da SAP Store.

### Negativas e custos aceitos

- Diagnóstico do provider depende de disciplina de runbook/script e do `ProvisioningLog` — sem UI de conveniência (risco R6 do PLAN master, mitigado pela trilha por passo).
- Ações administrativas raras (ex.: ajustar knob de um tenant) exigem operador com acesso técnico, não usuário de negócio.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P7/R6 e lição estrutural da referência; materializada pela frente F0.)*
