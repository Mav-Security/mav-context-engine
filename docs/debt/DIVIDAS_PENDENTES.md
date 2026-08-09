# Dívidas Pendentes — view de trabalho por criticidade

Índice priorizado das DTs em que dá para trabalhar, mais crítica no topo; o detalhe completo de cada uma vive na CONSOLIDADA.

**Fonte de verdade:** este arquivo é só um **índice** — a descrição completa de cada DT (arquivos, contexto, decisões) vive em [`DIVIDA_TECNICA_CONSOLIDADA.md`](./DIVIDA_TECNICA_CONSOLIDADA.md); a coluna `§` aponta para a seção de lá. Formatos, estados e transições: [`../process/DT_GUIDE.md`](../process/DT_GUIDE.md).

**Como manter este arquivo:**

1. **DT criada** → adicionar linha aqui (na prioridade correta) **E** entrada na CONSOLIDADA.
2. **DT concluída** → criar a entrada na [`DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) **primeiro** e **REMOVER** a linha daqui **e** da CONSOLIDADA. **Não se tacha — remove-se.**
3. **DT concluída em parte** → permanece nos dois arquivos, **reescrita e reduzida ao resíduo real** (`⚠️ PARCIAL`).
4. **DT bloqueada por decisão** → move para a seção 2, com **o que precisa ser decidido e por quem**.
5. **DT bloqueada por evento externo** → sai daqui, entra em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md) com gatilho conferível, e ganha `[⏸️ represada]` na CONSOLIDADA. Quando o gatilho disparar, faz o caminho de volta.

Severidades: `🔴 Alta` · `🟠 Média` · `🟢 Baixa` · `⚪ n/d`. Áreas entre colchetes indicam o módulo/subsistema.

---

## 1. ✅ Acionável agora — 0 DTs

> Estas são de quem chega: nenhuma depende de decisão de terceiro nem de evento futuro. Ordenar da mais crítica para a menos.

| DT | Sev | § | Área | Descrição |
|---|---|---|---|---|

*Registro vazio — a DT do `ruleKey` e a validação de runtime da onda de correção foram fechadas em 2026-08-08 e vivem apenas em [`DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) §3.*

---

## 2. ⛔ Aguardando decisão — 1 DT

> **Não comece nenhuma destas sem a decisão.** O fix é conhecido; falta alguém **escolher** (produto, arquitetura, custo) ou **autorizar** (acesso a ambiente). Trabalhar antes = risco de jogar fora.

| DT | Sev | § | Área | O que precisa ser decidido — e por quem |
|---|---|---|---|---|
| DT-CTX-ATIVACAO-UNIDADE-01 | 🔴 Alta | [§5](DIVIDA_TECNICA_CONSOLIDADA.md#5--onda-de-correção-de-arquitetura-prompt_ctx_correcao_arquitetura) | Motor / modelo | **Qual é a unidade de ativação: a regra ou o conjunto?** Hoje é a regra (ADR-0015 removeu as matrizes de propósito e previu esta reavaliação); esta onda reintroduziu meia camada de conjunto via `ContentPacks.enabled`. Decidir **antes da F7** — a UI é desenhada em cima disso |

---

## 3. ⏸️ Represadas — em arquivo próprio

DTs que dependem de um evento do mundo (escala, carga, versão de terceiro, demanda de cliente) vivem em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md), cada uma com a condição de disparo conferível. **Não são backlog.**
