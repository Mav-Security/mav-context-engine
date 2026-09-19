# TEMPLATE — PLAN de revisão

Esqueleto copiável de PLAN de revisão — arquitetura, código e definições geradas por IA: copie para `docs/work/PLAN_REVISAO_<SLUG>.md`, substitua os `<PLACEHOLDERS>` e preencha o catálogo classe a classe.

<!--
COMO USAR:
1. Copie para docs/work/PLAN_REVISAO_<SLUG>.md (o <SLUG> nomeia o perímetro, ex.: COPILOTO_ONDAS_1_2).
2. Apague este cabeçalho do template (do título "# TEMPLATE — PLAN de revisão" até a linha ─── abaixo).
3. Substitua todos os <PLACEHOLDERS>. NÃO apague classes do catálogo (§3): classe que não se aplica
   fica com "pulada — <motivo>" na coluna Resultado.
4. O produto deste PLAN é a tabela da §4. Ele NÃO tem etapa de correção nem de git. A especificação
   dos ajustes é do PLAN sucessor nomeado no TL;DR; o README.txt do anexo (docs/work/anexos/<PLAN>/)
   abre dizendo isso (docs/work/README.md §5).
Regras completas: docs/process/REVIEW_GUIDE.md (caminho a partir da raiz).
-->

─────────────────────────────────────────────────────────────────────────────

# PLAN — Revisão: <o perímetro em 5 palavras, ex.: copiloto, ondas 1 e 2>

**TL;DR:** Revisão periódica do que a IA produziu em <perímetro>, entre <data/par inicial> e <data/par final>, contra o catálogo de discrepâncias do REVIEW_GUIDE e a referência <projeto de referência>. Produto: a tabela de achados da §4, com destino declarado para cada linha. **Sem correção neste PLAN.** **Sucessor:** os ajustes nascem em `PLAN_<DOMINIO>_AJUSTES_<SLUG>`, derivado da §5 quando a tabela fechar — é lá que vive a especificação do que será implementado; este PLAN só diagnostica.
**Status:** Planejamento
**Gatilho:** <qual dos gatilhos do REVIEW_GUIDE §4 disparou esta revisão, com a data ou o par>
**Referência:** <projeto e caminho de onde os padrões serão lidos, ex.: `sentinel-shell/apps/admin_matrix/`>
**Escopo:** Revisão | Sem código de produção | Sem schema change | Sem git
**Origem dos artefatos revisados:** <lista dos pares PLAN/PROMPT cujas execuções deixaram o que será revisado, com link>

---

## 0. Premissas — o perímetro fechado (não reabrir durante a revisão)

| # | Premissa | Consequência |
|---|---|---|
| P1 | **O perímetro é o inventário da §2, e só ele** | Achado fora do perímetro vira DT com gatilho, não linha desta tabela |
| P2 | **A referência é <projeto>, lida por diff, nunca de memória** | Toda comparação carrega `arquivo:linha` dos dois lados |
| P3 | **Nada é corrigido durante a revisão** | Correção é destino (§5); o objeto sob medição não muda até a tabela fechar |
| P4 | **Suíte verde é precondição, não veredito** | A bancada tem pontos cegos por construção; cada um é inventariado (D4) |
| P5 | <premissa própria deste perímetro, se houver> | <consequência> |

---

## 1. Contexto

### 1.1 Por que agora

<!-- O gatilho, com o fato que o disparou: N pares arquivados, entrega CRÍTICA, onda paralela,
     sessão concorrente, pedido do operador. 2 a 4 frases. -->

### 1.2 O que a última revisão deixou

<!-- Link para a revisão anterior (ou "primeira revisão deste perímetro") e as classes do catálogo
     que ela acrescentou ou cujos detectores não morderam. -->

---

## 2. Inventário do perímetro

<!-- Um arquivo por linha. Quem não está aqui não está sendo revisado. -->

| Arquivo | Tipo | PROMPT de origem (última alteração) | Observação |
|---|---|---|---|
| `<caminho>` | código / teste / guarda / doc / comentário | `docs/work/done/PROMPT_<X>.md` (link markdown ao preencher) | <ex.: reescrito na onda 1> |

**Comando de inventário:** `<o git log / grep que produziu a lista — para a revisão seguinte reproduzir>`

---

## 3. Catálogo aplicado

<!-- As 16 classes do REVIEW_GUIDE §3, TODAS. Para cada uma: o detector concreto que será rodado
     sobre ESTE perímetro (comando, mutação, diff) e o resultado. Classe pulada leva o motivo. -->

| # | Classe | Detector rodado neste perímetro | Resultado |
|---|---|---|---|
| D1 | Prosa que afirma o que o código não faz | `grep -n "só existe\|nunca\|sempre\|garante\|único" <arquivos>` → cada afirmação com o grep que a prova | <n achados / limpo / pulada — motivo> |
| D2 | Premissa de API sem âncora | lista de APIs de framework citadas × âncora no repo ou na referência | |
| D3 | Movimento de responsabilidade | diff de "quem popula X e quando" para cada valor movido | |
| D4 | Ponto cego de bancada | lista dos membros injetados em cada `montar*`/`alvo` × momento em que a produção os popula | |
| D5 | Guarda ou validação com sinal errado | mutação em cada guarda; cada validação de PROMPT rodada contra o código correto | |
| D6 | Número ou âncora que não se reproduz | cada número/linha citado × o comando que o gera, re-rodado | |
| D7 | Instrução de validação sem precondição | cada instrução de runtime × precondições, ação, saída, significado da ausência | |
| D8 | Reimplementação do que o core já dá | métodos privados dos apps × `grep` do core por nome e papel | |
| D9 | Caminho escrito sem leitor | `setProperty`/colunas × leituras e bindings | |
| D10 | Escrita dupla | escritores por caminho de modelo | |
| D11 | Desvio de norma compartilhado por vizinhos | os greps da "Verificação rápida" da norma, app a app | |
| D12 | Teste que passa medindo o vácuo | mutação; `caso()` aguardados; contadores anti-vacuidade | |
| D13 | Promessa sem código que a cumpra | "X garante Y" em schema/ADR/PLAN × teste ou handler que mede Y | |
| D14 | Importação, stub ou dependência sem uso | nomes importados/dublados × uso no arquivo | |
| D15 | Divergência da referência sem decisão declarada | diff por padrão contra a referência | |
| D16 | Dano de sessão paralela ou merge | `check-view-integrity`; grep antes/depois; conteúdo do `dist` | |

### 3.1 Avaliação arquitetural

<!-- Aplicar REVIEW_GUIDE §3.1. Para desenho ainda não executado, separar observado de previsto. -->

| Aspecto | Evidência neste perímetro | Resultado |
|---|---|---|
| Acoplamento | <responsabilidades, imports e call sites> | <conforme / achado / não aplicável — motivo / não pôde ser medido> |
| Extensibilidade | <próxima extensão concreta, arquivos atingidos e custo inicial/recorrente> | |
| Crescimento de estado | <chaves, cardinalidade, retenção/limites e executor da limpeza> | |
| Dívida introduzida | <resíduo e custo × decisão aprovada; distinguir preexistente> | |

---

## 4. Achados

<!-- Um por linha, ordem de severidade. Sem `arquivo:linha` e sem comando/mutação, não entra.
     Achados REFUTADOS pela passada cética ficam aqui com "refutado — <razão>" em Severidade:
     a taxa de refutação é métrica de calibração da revisão. -->

| # | Classe | Onde (`arquivo:linha`) | Achado | Evidência (comando / mutação) | Observado/Inferido | Origem | Severidade | Destino (§5) |
|---|---|---|---|---|---|---|---|---|
| A1 | D<n> | `<arquivo:linha>` | <uma frase> | `<comando>` → <saída> | observado | introduzido / pré-existente exposto / divergência declarável / não pude medir | Alta / Média / Baixa / refutado | correção / DT / norma / guarda / aceito |

### 4.1 Passada cética

<!-- Quem tentou derrubar cada achado de severidade ≥ Média, e o que encontrou. -->

| Achado | Cético (agente/contexto/pessoa) | Tentativa de refutação | Resultado |
|---|---|---|---|

### 4.2 O que se sustenta

<!-- O que casa com a referência e o que a suíte prova de verdade — com `arquivo:linha` dos dois lados.
     É o que diz ao operador onde NÃO gastar a próxima revisão. -->

### 4.3 O que não pôde ser medido

<!-- Só em tela, só com dado real, só com a instância X. Cada item com o que seria preciso. -->

---

## 5. Destinos

<!-- Cada achado da §4 aparece em exatamente uma linha abaixo. -->

| Destino | Achados | Onde nasce |
|---|---|---|
| Correção num PROMPT | A<n>, A<m> | `docs/work/PROMPT_<X>.md` (link ao preencher) — finding + etapa com TC e mutação |
| DT | A<n> | `DT-<ID>` nos dois registries (DT_GUIDE §4.1) |
| Endurecimento de norma | A<n> | na sede: `<guia ou standard>` §<n> |
| Guarda executável | A<n> | `tools/<check-x>.js` com self-test por mutação, na cadeia do lint |
| Aceito e declarado | A<n> | uma linha no lugar: `<arquivo>` |

---

## 6. Riscos da própria revisão

| # | Risco | Mitigação |
|---|---|---|
| R1 | Revisar de memória o que a referência faz | diff com `arquivo:linha` dos dois lados (P2) |
| R2 | Corrigir no meio e perder a medida | P3; correções só depois de a §4 fechar |
| R3 | Zero refutações — ninguém tentou derrubar os achados | §4.1 obrigatória para severidade ≥ Média |
| R4 | Amostrar o perímetro em vez de percorrê-lo | §3 percorre as 16 classes; classe pulada leva motivo |

---

## 7. Checklist

- [ ] §2 lista todos os arquivos do perímetro com o PROMPT de origem, e o comando de inventário está escrito
- [ ] §3 tem as 16 classes, cada uma com detector rodado ou motivo de pular
- [ ] Todo achado da §4 tem `arquivo:linha`, comando/mutação e rótulo observado/inferido
- [ ] §4.1 tem uma tentativa de refutação para cada achado ≥ Média
- [ ] §4.2 e §4.3 preenchidas (o que se sustenta; o que não pôde ser medido)
- [ ] Cada achado aparece em exatamente uma linha da §5
- [ ] Nenhuma etapa de correção; nenhuma operação git
- [ ] Nota de fecho escrita ao marcar Executado: o que a revisão ensinou sobre o MÉTODO (classe nova, detector que não mordeu, referência que faltou)

## 8. Ordem de execução

| Etapa | Tarefa |
|---|---|
| 1 | Inventário (§2) pelo comando declarado |
| 2 | Catálogo, classe a classe (§3) — detectores rodados, resultados anotados |
| 3 | Tabela de achados (§4) com evidência |
| 4 | Passada cética (§4.1) sobre os achados ≥ Média |
| 5 | O que se sustenta e o que não pôde ser medido (§4.2, §4.3) |
| 6 | Destinos (§5): findings nos PROMPTs, DTs nos registries, normas nas sedes, guardas em `tools/` |
| 7 | Nota de fecho e Status → Executado |
