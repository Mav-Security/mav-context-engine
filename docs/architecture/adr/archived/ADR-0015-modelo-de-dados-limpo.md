# ADR-0015 — Modelo de dados limpo (Rules/RuleVersions; sem OrgUnits nem matrizes)

O modelo nasce sem hierarquia organizacional, sem camada de matrizes e sem discriminador de tenant: o container é a fronteira; regras têm versões imutáveis nativas.

## Contexto

A referência (Sentinel) carrega duas camadas que o tempo provou caras: uma hierarquia organizacional (`OrgUnits`) cujo discriminador (`orgUnit_ID`) se espalhou por ~29 tabelas como fronteira lógica de tenant, e um triângulo de matrizes (`RuleMatrices`/`MatrixRules`/`MatrixVersions`/vínculos) entre a regra e a avaliação — complexidade que a UX do produto novo esconderia de qualquer forma. Com o isolamento estrutural por HDI container (ADR-0014), o discriminador perde a função; num greenfield, carregar qualquer um dos dois seria vestígio sem serventia — e o baseline de porte que os preservava foi abandonado (Revisão 5).

## Decisão

1. **Nenhum discriminador de tenant no modelo** — o container é a fronteira; PKs naturais.
2. **Nenhuma hierarquia organizacional** — um tenant é um espaço plano; fontes (`Sources`) pertencem ao tenant diretamente.
3. **Sem camada de matrizes**: a regra referencia fontes diretamente (N:N `RuleSources`); a avaliação usa **sempre** uma **`RuleVersion` publicada** — histórico imutável nativo, com **versão, simulação e reversão expostas** na UI e usadas pelo Change Gate agêntico (ADR-0010). Reversão = republicar versão anterior, em um passo.
4. **Content packs** são artefato de primeira classe (regras prontas por área, com flag de baseline protegida herdada do pack).
5. Verificação estrutural permanente: `grep -rniE "orgunit|matrix|RuleMatrices"` em `db/`+`srv/` → **0** é item de checklist do produto (e invariante no `AGENTS.md`).

## Alternativas rejeitadas

### Portar o modelo da referência com vestígios (baseline anterior)

- **Descrição:** manter `OrgUnits` vestigial (1 default invisível) e a matriz default escondida, para não tocar nos workers portados.
- **Motivo da rejeição:** a justificativa era o porte — sem porte, o vestígio é só custo: colunas mortas em PKs/UNIQUEs, queries maiores, modelo que ninguém explica em 10 minutos.

### Versionamento de regra por trigger/auditoria (sem entidade de versão)

- **Descrição:** editar a regra in place e reconstruir histórico por log.
- **Motivo da rejeição:** a avaliação precisa de **snapshot estável** (o classificador não pode ler regra em mutação), a simulação precisa de versão endereçável e a reversão em um passo exige a versão como entidade — log de auditoria não entrega nenhum dos três.

## Consequências

### Positivas

- Modelo compreensível de imediato; menos joins, menos índices, menos superfície de erro.
- Versão/simulação/reversão nativas servem humano e agente pela mesma mecânica.

### Negativas e custos aceitos

- Cliente com múltiplas unidades organizacionais reais precisa de múltiplas assinaturas (1 tenant por unidade) — aceito: é o modelo comercial SaaS do produto; agrupamento intra-tenant pode nascer como atributo de `Sources` se houver demanda, nunca como hierarquia com discriminador.
- Sem camada de matrizes, "conjuntos de regras" avançados (combinações nomeadas, publicação em bloco) ficam limitados ao que packs + versões oferecem — reavaliação exigiria ADR novo.

## Status

Substituída por [ADR-0024](../ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) — arquivada em 2026-08-08. *(Aceita em 2026-08-06; proveniência: PLAN master P9/§2.2, Revisão 5; materializada pela frente F0. O custo aceito desta ADR previa a reavaliação — o operador a exerceu em 2026-08-08, reintroduzindo a camada de matrizes no modelo do Sentinel; as decisões 1, 2 e 4 sobrevivem re-afirmadas no sucessor.)*
