# ONDA 6 — N16: ajuste documental de busy

A prova local delimita o alcance de Core.setBusy e apresenta a redação de N16 para decisão do operador.

## Contrato observado

`apps/shared/base-controller-core.js`, `Core.setBusy(bBusy)`, ocupa exclusivamente `this.getView()`. Não recebe alvo de controle. A [prova executada](onda6-n16-busy-prova.json) registrou `view: [true]` e `controle: []` ao passar um controle como segundo argumento. O PLAN §4.4 N16 prescreve esse helper para controle pontual.

## Redação proposta para N16 e qualidade-ui §20.1

O ocupado da página inteira vive no modelo de view e é ligado à raiz do floorplan, com `busyIndicatorDelay="0"`. Para controle pontual sem propriedade ligada, use `setBusy` do próprio controle e nomeie o alvo na chamada. `Core.setBusy` mantém seu contrato de ocupar a view sem binding de busy; chamadas existentes são preservadas.

```xml
<f:FlexibleColumnLayout busy="{ui>/busy}" busyIndicatorDelay="0" />
```

```js
this.byId("tblBindings").setBusy(true); // Ocupa apenas a tabela de vínculos.
```

## Efeito da decisão

A aprovação substitui em N16 a expressão “setBusy do core” por “setBusy do próprio controle”, permite declarar o alcance atual do Core e completar os dois exemplos. Não muda assinatura nem comportamento executável, não migra chamadas existentes e não cria dívida técnica. ETAPA 6 permanece parcial e ETAPAs 7–12 aguardam a decisão conforme o protocolo sequencial.

## Decisão (2026-09-15)

O operador autorizou prosseguir após revisar esta proposta. A redação foi incorporada ao PLAN §4.4 N16 e à norma do shell §20.1; a ETAPA 6 pode ser validada sem alterar a assinatura ou as chamadas de `Core.setBusy`.
