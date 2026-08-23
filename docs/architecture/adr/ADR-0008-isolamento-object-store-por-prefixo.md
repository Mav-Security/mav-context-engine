# ADR-0008 — Isolamento no Object Store por prefixo de tenant

Bucket único do provider com prefixo obrigatório por tenant, ponto único de montagem de chave, posse verificada antes de assinar/apagar e listagem sempre escopada.

## Contexto

Os artefatos de extração (planilha de evidência e NDJSON bruto — dado potencialmente sensível) vivem fora do banco, num Object Store que o isolamento por HDI container (ADR-0014) **não alcança**. A promessa central do produto é isolamento absoluto por cliente, e um armazenamento de objetos não tem fronteira de tenant própria: o espaço de chaves é plano e a operação de listagem é global por padrão. Deixar essa fronteira implícita reintroduziria isolamento "disciplinar" — dependente da disciplina de cada call site — exatamente na camada que guarda o dado mais bruto; chave montada sem tenant no path e listagem sem prefixo são o modo de falha característico.

## Decisão

1. **Um bucket do provider**, com **prefixo obrigatório por tenant** (`t_<hash>/…`, derivado por função única de identificadores) como primeiro segmento de toda chave.
2. **Ponto único de montagem** (`tenant-storage`): nenhum call site concatena path; segmentos são sanitizados.
3. **Nenhuma leitura sem contexto de tenant**: chave assinada sempre resolvida a partir do registro no banco (nunca de input); URL assinada de curta duração; **toda emissão registrada** em `ObjectAccessLog`.
4. **Listagem só escopada** (`listByTenantPrefix`): não existe listagem sem prefixo na superfície do produto.
5. **Prova permanente no CI**: teste proibitivo de isolamento de storage quebra o build se regredir.
6. **Gatilho de reavaliação registrado**: se a qualificação da SAP Store exigir separação física, migra-se para bucket-por-tenant sem tocar o modelo (o prefixo já particiona).

## Alternativas rejeitadas

### Bucket por tenant

- **Descrição:** fronteira física por instância de bucket.
- **Motivo da rejeição:** custo de provisionamento por tenant e limite de buckets por conta, sem ganho de isolamento que o prefixo obrigatório já não dê — a separação física só se paga se uma exigência externa de qualificação a impuser; fica como gatilho de reavaliação, não como default.

### Service instance de Object Store por tenant

- **Descrição:** credencial isolada por tenant.
- **Motivo da rejeição:** N instâncias no BTP — mesmo custo/complexidade que o modelo de dados rejeitou no banco, inviável para onboarding self-service.

## Consequências

### Positivas

- Zero passo extra de onboarding; isolamento verificável por teste automatizado.
- Migração futura para bucket-por-tenant é mecânica (prefixo já é a partição).

### Negativas e custos aceitos

- A fronteira do bucket é **código com prova**, não física — um defeito no ponto único vazaria cross-tenant; por isso o teste proibitivo é obrigatório no CI e a montagem de chave é proibida fora do ponto único (guarda E call site no checklist).
- Credencial mestra única do bucket: emissão de URL é o ponto sensível — mitigada por posse verificada + trilha de acesso.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master §2/R10 e Revisões 1–2 do baseline anterior, decisão mantida no greenfield; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
