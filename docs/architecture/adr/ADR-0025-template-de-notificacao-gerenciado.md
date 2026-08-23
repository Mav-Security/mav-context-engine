# ADR-0025 — Template de notificação gerenciado por tenant (oficial MAV atualizável + versão própria do cliente)

O e-mail de notificação usa um template HTML oficial da MAV (inglês, sincronizado automaticamente) que o cliente pode adotar como está ou substituir por versão própria — a oficial permanece sempre disponível.

## Contexto

O e-mail de notificação é, ao mesmo tempo, artefato do produto e peça de identidade visual do assinante — e essas duas naturezas puxam para lados opostos. Montado apenas em código, nenhum cliente ajusta identidade, idioma ou estrutura do e-mail sem um release do produto. Entregue como arquivo livre por tenant, a evolução que a MAV faz no e-mail oficial nunca alcança quem já personalizou, e um template quebrado pelo cliente derruba a notificação inteira — justamente o canal que não pode falhar em silêncio.

São três propriedades em tensão: **personalização** por assinante, **evolução managed** do artefato oficial e **garantia de entrega** mesmo quando a personalização falha. O armazenamento não entra na tensão: a segregação por tenant é propriedade do isolamento de container (ADR-0014), e a distribuição automática de conteúdo mantido pela MAV é mecanismo estabelecido do produto (ADR-0022).

## Decisão

Adotamos um modelo de template com duas linhas por tenant e seleção explícita:

1. **Fonte oficial versionada no produto:** `srv/templates/digest-email.v<semver>.html` — o layout oficial do digest (tabela 560px, estilos inline, paleta aprovada) vive em arquivo editável e marcado com tokens, nunca embutido no código do renderer. Contrato estável em **três níveis**:
   - *esqueleto*: `{{subject}}`, `{{matrixName}}`, `{{periodFrom}}`, `{{periodTo}}`, `{{count}}`, `{{summaryCells}}`, `{{findingsRows}}`, `{{moreRow}}`, `{{footer}}`;
   - *bloco de linha*, delimitado por `<!-- ROW:START -->` / `<!-- ROW:END -->` e repetido por achado: `{{criticality}}`, `{{critColor}}`, `{{ruleName}}`, `{{eventType}}`, `{{actor}}`, `{{occurredAt}}`;
   - *bloco de célula de resumo*, delimitado por `<!-- CRITCELL:START -->` / `<!-- CRITCELL:END -->` e repetido por criticidade: `{{critLabel}}`, `{{critColor}}`, `{{critCount}}`.

   Os blocos delimitados existem para que o cliente possa reformatar **a linha da tabela**, não só a moldura — sem eles, personalizar o item exigiria release. É conteúdo managed: evolui por release da MAV.
2. **Ordem de exibição por criticidade: do MENOR para o MAIOR** (`LOW → MEDIUM → HIGH → CRITICAL`), nas linhas e nas células de resumo. A ordem de exibição é dado **separado** da ordem de severidade: o "mais grave presente" (usado no assunto) é calculado do maior para o menor.
3. **Sincronização automática:** a mesma política de worker do `pack-sync` mantém a linha `NotificationTemplates(id='MANAGED')` de cada tenant igual à versão corrente do arquivo (compara `version`; atualiza `html/version/lastSyncAt`). A linha MANAGED é imutável para o cliente (guard 403, mesmo padrão do conteúdo de regra managed).
4. **Versão própria:** action `uploadNotificationTemplate(html)` grava/atualiza a linha `id='CUSTOM'` (validação: tamanho máximo e presença do token obrigatório `{{findingsRows}}` — sem ele o e-mail sairia vazio). O sync NUNCA toca a linha CUSTOM.
5. **Seleção:** `NotificationSettings.templateMode` (`MANAGED` default | `CUSTOM`). Com `CUSTOM` selecionado e linha CUSTOM ausente/inválida, o renderer usa MANAGED (fallback — a oficial está sempre disponível) e loga warn.
6. **Escopo:** vale para o digest do canal central; os canais avançados de notificação (SMTP próprio/ANS) herdam o mesmo seletor.

## Alternativas rejeitadas

### Template hardcoded no renderer (status quo)

- **Descrição:** manter o HTML em código.
- **Motivo da rejeição:** qualquer personalização viraria release do produto — inaceitável para SaaS multi-cliente, em que identidade visual e idioma variam por assinante.

### Template só do cliente (sem linha managed sincronizada)

- **Descrição:** um único registro editável por tenant, semeado uma vez na instalação.
- **Motivo da rejeição:** melhorias da MAV no e-mail oficial nunca chegariam aos tenants — o mesmo defeito que conteúdo managed sem sincronização produz no catálogo de regras; e não haveria fallback confiável quando o custom quebrasse.

### Motor de template externo (Handlebars/mustache como dependência)

- **Descrição:** adotar lib de templating completa.
- **Motivo da rejeição:** o contrato precisa de substituição de tokens simples — dependência nova com superfície de injeção/escape própria é custo sem ganho; a substituição literal com escape já existente no renderer/sanitize cobre o caso.

## Consequências

### Positivas

- Cliente personaliza identidade/idioma sem release; MAV evolui o oficial e todos os tenants no modo MANAGED recebem automaticamente.
- Fallback estrutural: e-mail nunca deixa de sair por template quebrado.

### Negativas e custos aceitos

- Contrato de tokens vira API pública (documentada em `docs/api/03`): renomear token é breaking change de cliente — mudanças exigem tokens novos com fallback dos antigos.
- HTML de terceiro no e-mail: o conteúdo dinâmico continua escapado pelo renderer, mas o esqueleto do CUSTOM é responsabilidade do cliente (registrado na doc; o produto não valida CSS/estrutura além do token obrigatório).
- Uma linha LargeString a mais por tenant e uma política de sync a mais no worker (custo marginal).

## Status

Aceita — 2026-08-08, junto com a confirmação de início da execução do [PLAN_CTX_MATRIZES](../../work/done/PLAN_CTX_MATRIZES.md). Requisito e refinamentos ditados pelo operador na mesma data: template inicial = o layout atual extraído para arquivo, com tags de posicionamento (inclusive no bloco de linha) e ordenação de criticidade do menor para o maior.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
