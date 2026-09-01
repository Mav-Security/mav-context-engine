# ADR-0007 — Operação do provider sem serviço interno

Não existe serviço/shell "/internal": provisionamento é automático (mtxs + hooks), a trilha é o ProvisioningLog e a operação do provider usa scripts e runbooks.

## Contexto

Operar um SaaS multi-tenant exige alcançar qualquer tenant para diagnosticar e ajustar. O caminho intuitivo é um plano de controle cross-tenant — um serviço e um shell próprios do provedor —, e ele carrega um defeito estrutural: é uma superfície inteira **sem escopo automático de tenant**, onde cada consulta depende de disciplina de código para não vazar dado de um cliente para a visão de outro. Some-se o custo de existir: identidade própria, shell próprio e apps próprios, todos a manter e a proteger.

Contra isso pesa a natureza do canal: produto vendido em marketplace precisa de onboarding sem intervenção humana e de superfície de ataque mínima. Se o provisionamento é automático por construção, a operação manual se reduz a exceções — e exceção rara não justifica uma superfície permanente.

## Decisão

1. **Nenhum serviço nem app interno é construído.** Não há XSUAA dedicado de provider, não há shell interno.
2. **Provisionamento e desprovisionamento são automáticos**: ciclo SaaS pelo `cds-mtxs` + hooks do produto (seed, content pack, tier, pacote de encerramento, expurgo ordenado), com trilha idempotente em `ProvisioningLog`.
3. **Operação do provider** = runbooks versionados (`docs/operations/runbooks/`) + scripts ops versionados; knobs por tenant vivem em `TenantSettings` (registry fechado), editados por script — nunca por endpoint sem escopo.
4. Reavaliação: um mini-console de provider só será considerado se um runbook provar insuficiência operacional recorrente (registrar DT com evidência).

## Alternativas rejeitadas

### Serviço `/internal` cross-tenant

- **Descrição:** construir um plano de controle interno que alcança todos os tenants.
- **Motivo da rejeição:** superfície sem escopo estrutural de tenant — exatamente a classe de risco que o isolamento por container elimina; e o custo (XSUAA + shell + apps internos) não se justifica com provisionamento automático.

### Console de administração do provider desde o início

- **Descrição:** UI dedicada de operação antes de existir demanda comprovada.
- **Motivo da rejeição:** custo antecipado sem evidência de necessidade; o mtxs reduz a operação manual a exceções, e exceção se opera por runbook.

## Consequências

### Positivas

- Superfície de segurança mínima; nenhuma rota cross-tenant existe para ser mal usada.
- Onboarding sem intervenção humana — condição da SAP Store.

### Negativas e custos aceitos

- Diagnóstico do provider depende de disciplina de runbook/script e do `ProvisioningLog`, sem UI de conveniência — mitigado por a trilha ser gravada passo a passo.
- Ações administrativas raras (ex.: ajustar knob de um tenant) exigem operador com acesso técnico, não usuário de negócio.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P7/R6 e lição estrutural da referência; materializada pela frente F0.)*

- **2026-08-24** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c), autorizada pelo operador: o Contexto deixou de descrever o estado de um produto vizinho e passou a enunciar as forças (superfície sem escopo de tenant × custo de existir × onboarding sem intervenção); saíram a âncora de risco de PLAN e a linguagem de fase de projeto nos títulos de alternativa. **Nenhuma definição funcional mudou**: as quatro regras da Decisão, as alternativas e as consequências permanecem as mesmas.
