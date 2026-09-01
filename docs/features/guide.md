# Guia editorial — docs/features

Contrato editorial da documentação funcional por capacidade: o que o produto faz do ponto de vista de quem o usa e opera — a camada entre a visão de negócio e os contratos técnicos.

## 1. Escopo da pasta

A pasta `docs/features` documenta **capacidades do produto** — comportamento funcional observável: o que acontece, quando, sob quais regras de negócio, com quais estados e limites. É a ponte entre o *porquê* de negócio ([business/](../business/README.md), [OVERVIEW](../architecture/OVERVIEW.md)) e o *como* técnico ([api/](../api/guide.md), [runtime/](../runtime/guide.md)).

Exemplos do que vive aqui: o ciclo de vida de uma regra e de suas versões, a semântica de um content pack, o caminho de uma extração do pedido ao download, o que o digest agrega e quando notifica.

Esta pasta **não** contém: contrato OData/erros (vai para [docs/api](../api/guide.md)), mecânica de execução em background — claim, lease, SQL (vai para [docs/runtime](../runtime/guide.md)), decisões e alternativas descartadas (vão para [ADRs](../architecture/adr/README.md)), procedimentos de operação (vão para [runbooks](../operations/runbooks/README.md)) nem planos de mudança (vivem em [docs/work/](../work/README.md)). Quando esses assuntos ajudarem a entender a capacidade, referencie por link — não copie.

## 2. Público-alvo

Cada documento deve ser legível, ao mesmo tempo, por:

- desenvolvedores novos entendendo **o que** o produto faz antes de mergulhar em como;
- IAs que precisam do comportamento funcional para analisar impacto de uma mudança;
- suporte/pré-venda respondendo "o produto faz X? como se comporta quando Y?";
- o operador validando que o implementado corresponde ao decidido no PLAN.

## 3. Princípios obrigatórios

1. Documentar o comportamento atual implementado no código — nunca o planejado como se fosse atual.
2. Linguagem **funcional**: entidades e conceitos do produto (regra, versão, matriz, extração), não nomes de handler, SQL ou variáveis de ambiente — esses vivem nos docs técnicos, referenciados na seção-ponte (§6.7).
3. Um fato, uma casa: contrato de API, mecânica de fila e decisão de arquitetura são referenciados, jamais duplicados.
4. Cenários antes de listas: descrever o caminho feliz como narrativa ("o tenant escolhe cadência de 15 min → …") antes de enumerar estados e exceções.
5. Estados, limites, quotas, cadências e defaults **funcionais** são explícitos e com valores reais do código.
6. Separar claramente: comportamento atual, limitações conhecidas, dívida técnica e planos futuros.
7. Toda afirmação funcional é rastreável: a seção-ponte aponta onde o comportamento vive (doc técnico ou arquivo-fonte).

## 4. Quando um documento nasce (regra de destilação)

A pasta **não recebe esqueletos vazios nem documentos de comportamento futuro** — o mapa do §5 é a projeção; o arquivo é a entrega. Duas regras:

1. **Nascimento:** o documento de uma capacidade nasce no fecho da frente que entrega o comportamento — a etapa de documentação do PROMPT (todo par termina em código + testes + documentação) cria o doc quando a capacidade passa a existir em runtime.
2. **Atualização:** todo PROMPT cuja entrega **altera comportamento funcional visível** de capacidade já documentada inclui, na mesma etapa, a atualização do doc correspondente. Divergência descoberta entre doc e código vira DT ([DT_GUIDE](../process/DT_GUIDE.md)).

Enquanto a frente não executou, a fonte da verdade funcional é o PLAN ([work/](../work/README.md)); depois de executada e arquivada, é o doc desta pasta — quem responde dúvida funcional citando PLAN arquivado está lendo histórico, não estado atual.

## 5. Mapa esperado de documentos

Projeção das capacidades e da frente que entrega cada uma (roadmap em [ROTEIRO_IMPLEMENTACAO](../ROTEIRO_IMPLEMENTACAO.md)); cada arquivo nasce conforme §4:

| Documento (projetado) | Capacidade | Nasce com |
|---|---|---|
| `01_Regras_Versoes_Matrizes.md` | Regras de catálogo, versões imutáveis, matrizes como unidade de ativação, simulação e reversão | F2 (motor) — criar na próxima alteração funcional da capacidade |
| `02_Content_Packs.md` | Pacotes por área: instalação no wizard, o que instalam, atualização | F2/F5 |
| `03_Ingestao_e_Normalizacao.md` | Leitura por cadência (pull), porta push, janela/watermark, vocabulário canônico de eventos | F4 |
| `04_Notificacao_e_Digest.md` | O que o digest agrega, cadência, prova de entrega, cooldown | F5 |
| `05_Extracao_de_Evidencia.md` | Pedido → planilha + NDJSON → download auditado; quotas e retenção por tier | F6 |
| `06_Ciclo_de_Vida_do_Tenant.md` | Assinatura, onboarding com primeira varredura, tiers, encerramento e expurgo | F1/F7 |
| `07_Motor_de_IA_Embarcado.md` | O **motor de IA embarcado**: o que a IA explica, o que ela pode fazer e sob quais guardas — capacidade que existe para todo assinante, sem depender de canal de terceiro ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)) | IA-F1+ |
| `08_Canais_de_Agente.md` | Como o Joule, o catálogo de agentes da SAP e os agentes do próprio cliente alcançam o motor: endpoint A2A/BYOA, servidor MCP, o recorte de capacidade exposto por canal e as guardas que valem igual para toda origem | IA-F7/IA-F8 |

Regras do mapa:

- Um documento por capacidade — recorte pelo que o usuário/operador percebe como uma coisa, não por tela nem por serviço técnico.
- Capacidade nova (fora do mapa) entra primeiro como linha aqui, no PLAN que a decide; o arquivo vem com a entrega.
- Renumerar não: o prefixo é ordem de leitura sugerida, estável após criado.

## 6. Estrutura obrigatória de cada documento

Ordem fixa de seções; títulos adaptáveis ao domínio, ordem e conteúdo mínimo, não.

### 6.1 Status (cabeçalho)

```md
## Status

| Campo | Valor |
|---|---|
| Capacidade | <nome funcional> |
| Entregue por | <frente(s)/pares PLAN-PROMPT> |
| Docs técnicos | <links para api/ e runtime/ relacionados> |
| Status | Atual / Parcial |
```

### 6.2 O que é e para quem

Dois parágrafos no máximo: a dor que a capacidade resolve e quem a usa. Referenciar o [POSICIONAMENTO_MERCADO](../business/POSICIONAMENTO_MERCADO.md) quando a motivação de negócio for relevante — não repetir.

### 6.3 Conceitos e vocabulário

Definição de 1–2 frases por termo que a capacidade introduz (ex.: *versão publicada*, *watermark*, *content pack*). É o glossário funcional que os docs técnicos assumem conhecido.

### 6.4 Caminho feliz

O fluxo principal como narrativa numerada, do gatilho ao efeito observável, na perspectiva do usuário/tenant — sem nomes de handler ou job.

### 6.5 Estados e transições

Estados funcionais e o que provoca cada transição (tabela ou diagrama mermaid `stateDiagram`). Valores reais dos status quando expostos ao usuário.

### 6.6 Regras de negócio, limites e defaults

O comportamento condicional: quotas, cadências mínimas/máximas, retenção por tier, cooldowns, idempotências percebidas pelo usuário — com os valores reais do código e a origem de cada um (configurável pelo tenant × fixo do produto).

### 6.7 Onde vive tecnicamente (ponte)

Tabela que ancora cada aspecto funcional no seu doc técnico ou arquivo-fonte:

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| ex.: publicar versão | action `publish` | [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) |
| ex.: execução da varredura | job `SCAN` | doc em [runtime/](../runtime/guide.md) |

### 6.8 Interação com outras capacidades

Cross-links: o que esta capacidade consome ou dispara nas demais (ex.: classificação produz os achados que a notificação agrega).

### 6.9 Dívida técnica e planos

Seção final obrigatória, mesmo bloco de 4 sub-seções prescrito em [docs/api/guide.md §5.10](../api/guide.md) (usar `_Sem itens registrados._` quando vazio).

## 7. Nomenclatura

- `NN_<Capacidade>.md` — prefixo numérico como ordem de leitura sugerida (ver mapa §5).
- Sem espaços nem acentos no nome do arquivo.
- Um documento por capacidade; sub-recortes viram seções, não arquivos novos.

## 8. Como atualizar um documento existente

1. Ler o PLAN/PROMPT da entrega que alterou a capacidade (o delta decidido).
2. Confirmar o comportamento no código e nos docs técnicos (api/, runtime/) — nunca copiar do PLAN sem conferir o implementado.
3. Atualizar caminho feliz, estados e regras de negócio afetados.
4. Conferir a seção-ponte: links ainda resolvem e apontam para o lugar certo.
5. Mover o que deixou de valer para fora (documento vivo descreve o que É — invariante 12 do [AGENTS](../../AGENTS.md)); divergências não resolvidas viram DT.

## 9. Anti-padrões (não faça)

| Anti-padrão | Por que evitar | Alternativa |
|---|---|---|
| Documentar comportamento planejado como atual | Leitor age sobre o que não existe | Doc nasce/atualiza só com a entrega (§4); planos ficam em "Planos futuros" |
| Duplicar contrato de API ou mecânica de fila | Divergência silenciosa entre cópias | Seção-ponte com link (§6.7) |
| Doc por tela ou por serviço técnico | Recorte errado: UI muda, capacidade permanece | Um doc por capacidade percebida (§5) |
| Virar mini-PLAN (alternativas, justificativas, trade-offs) | Decisão tem casa própria e imutável | Referenciar o ADR/PLAN; aqui só o comportamento resultante |
| Esqueleto vazio criado "para quando a frente chegar" | Pasta com promessa apodrece e engana o INDEX | O mapa §5 é a projeção; o arquivo é a entrega |

## 10. Checklist de qualidade

- [ ] O comportamento descrito existe no código (não é plano).
- [ ] Linguagem funcional no corpo; nomes técnicos só na seção-ponte.
- [ ] Caminho feliz narrado do gatilho ao efeito observável.
- [ ] Estados, limites e defaults com valores reais e origem (tenant × produto).
- [ ] Seção-ponte cobre todos os aspectos citados, com links que resolvem.
- [ ] Nada duplicado de api/, runtime/, ADR ou business/ — só referenciado.
- [ ] Dívida técnica não foi misturada com comportamento atual.
- [ ] O documento pode ser lido isoladamente por uma IA.

## 11. Prompt base para gerar ou revisar um documento

```text
Você está trabalhando no projeto <PROJETO>.

Objetivo:
Gerar ou revisar a documentação funcional da capacidade <CAPACIDADE>, seguindo o contrato editorial em docs/features/guide.md.

Escopo:
- Documentar o comportamento funcional atual implementado no código.
- Cobrir: status, o que é/para quem, conceitos, caminho feliz, estados e transições, regras de negócio/limites/defaults, ponte técnica, interações e dívida técnica.
- Linguagem funcional no corpo; detalhes técnicos apenas como links na seção-ponte.
- Não inventar comportamento que não exista no código.

Fontes obrigatórias:
- os docs técnicos relacionados em docs/api/ e docs/runtime/
- o código da capacidade (srv/, db/) para confirmar valores e estados
- o par PLAN/PROMPT que entregou ou alterou a capacidade (delta decidido)
- docs/business/POSICIONAMENTO_MERCADO.md (motivação — referenciar, não copiar)

Regras:
1. Comece pelos docs técnicos e confirme no código; o PLAN é contexto, não fonte de estado atual.
2. Narre o caminho feliz na perspectiva do usuário/tenant.
3. Estados, quotas e defaults com valores reais e origem.
4. Monte a seção-ponte com um link por aspecto funcional citado.
5. Use as seções obrigatórias do guia, na ordem prescrita.
6. Registre divergências entre código e doc em "Dívida técnica e planos".

Entrega esperada:
- Arquivo Markdown com seção "Status" no início e "Dívida técnica e planos" no final.
- Sem planos ou promessas misturados ao comportamento atual.
```

## 12. Fontes normativas

- [`../api/guide.md`](../api/guide.md) — contrato editorial dos serviços CAP (a ponte aponta para lá)
- [`../runtime/guide.md`](../runtime/guide.md) — contrato editorial dos componentes de background
- [`../architecture/OVERVIEW.md`](../architecture/OVERVIEW.md) — visão geral: contexto, módulos e fluxos macro
- [`../architecture/adr/README.md`](../architecture/adr/README.md) — decisões: a features referencia, nunca rediscute
- [`../business/POSICIONAMENTO_MERCADO.md`](../business/POSICIONAMENTO_MERCADO.md) — motivação de negócio das capacidades
- [`../process/PROMPT_GUIDE.md`](../process/PROMPT_GUIDE.md) — a etapa de documentação que dispara §4
