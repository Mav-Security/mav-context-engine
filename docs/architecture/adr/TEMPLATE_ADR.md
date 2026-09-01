# TEMPLATE_ADR — Esqueleto copiável de ADR

Esqueleto copiável de ADR: copie tudo abaixo da linha horizontal para `ADR-NNNN-<slug>.md` neste diretório e preencha os marcadores.

Instruções rápidas (não copiar para o ADR novo):

1. `NNNN` = próximo número livre da sequência — confira o índice em [README.md](README.md).
2. Slug em kebab-case, curto e estável (ex.: `ADR-0004-fila-de-eventos.md`).
3. Substitua todos os `<marcadores>`; as orientações entre parênteses devem ser apagadas no ADR final.
4. Adicione a linha do ADR novo ao índice do `README.md` deste diretório **e ao mapa de roteamento do [OVERVIEW.md §7](../OVERVIEW.md)**, com a pergunta que a ADR responde (`npm run lint:docs` reprova ADR ativa fora do mapa).
5. Se a decisão nova restringe ou revoga parte de uma ADR aceita sem substituí-la, apende a Observação recíproca nela no mesmo ato (README §4.1).
6. Releia pelas cinco regras de economia de contexto do [README §6.1](README.md) antes de dar por pronto.
7. A skill `/new-adr` automatiza os passos 1–5.

---

# ADR-NNNN — <Título curto da decisão>

<Resumo da decisão em 1 frase, máx. 160 caracteres — o índice de docs é gerado a partir desta linha.>

## Contexto

<As FORÇAS em tensão, como princípios — a natureza do problema e as propriedades que a decisão precisa conciliar. 2–4 parágrafos, lógica e não circunstância: NADA de estado atual do projeto, evento temporal, medição datada, infraestrutura viva, arquivo:linha, nem âncora a item numerado de outro documento (`P14`, `risco R5`, `lição L7`) — escreva a CONDIÇÃO que o item representa. Isso é matéria do PLAN que materializa a ADR (invariante de agente "ADR é princípio"). Quem ler só esta seção deve entender por que uma decisão era necessária — hoje ou daqui a 5 anos.>

<TESTE (README §6.1, regra 2): se uma frase daqui pode ser colada como "Motivo da rejeição" SEM edição, ela está na seção errada — o Contexto enuncia a força, a alternativa dá o veredito.>

<Feche o Contexto declarando o que NÃO entra na tensão (README §6.1, regra 5): "X não entra na tensão: é propriedade do ADR-NNNN." Uma linha que evita suspeita de sobreposição e serve de navegação.>

## Decisão

<A decisão em voz ativa e afirmativa: "Adotamos X para Y." Inclua o escopo — onde a decisão vale e onde NÃO vale — e os parâmetros concretos (versões, nomes, limites numéricos) quando existirem. Se a decisão impõe regras operacionais, liste-as numeradas.>

<ANTES de escrever regra numerada, `grep` no acervo (README §6.1, regra 4): se a regra já existe em outra ADR, REFERENCIE a sede em vez de reenunciá-la — duas ADRs com a mesma regra é ambiguidade sobre qual manda. Restrição herdada de outra ADR entra como UMA linha com link, sem repetir os parâmetros dela (regra 3).>

## Alternativas rejeitadas

### <Alternativa A>

- **Descrição:** <o que seria feito>
- **Motivo da rejeição:** <por que perdeu — critério objetivo sempre que possível>

### <Alternativa B>

- **Descrição:** <o que seria feito>
- **Motivo da rejeição:** <por que perdeu>

<(Mínimo de 2 alternativas. Se "não havia alternativa", provavelmente a decisão não precisa de ADR.)>

## Consequências

<TESTE (README §6.1, regra 1): se o bullet pode ser deduzido lendo APENAS a seção Decisão, ele é eco — corte. Consequência boa nomeia algo observável que a Decisão não diz. Máximo sugerido: 5 bullets somando as duas subseções.>

### Positivas

- <benefício concreto e observável>

### Negativas e custos aceitos

- <custo, risco ou limitação assumidos conscientemente — obrigatório ao menos 1>

## Status

<Proposta | Aceita | Substituída por ADR-NNNN> — <AAAA-MM-DD>.

<(Se Substituída: inclua link para o ADR sucessor. Se Aceita: a partir desta data o corpo é inalterável — adendos datados só na seção final `## Observações`, criada no primeiro adendo; regras no `README.md` deste diretório.)>
