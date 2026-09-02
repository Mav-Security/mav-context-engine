# ADR-0013 — UI híbrida com Work Zone como entrada principal

Apps Fiori Elements + freestyle no HTML5 App Repository, expostos como content provider do SAP Build Work Zone; approuter standalone permanece como fallback sem fork.

## Contexto

A interface de um produto assim precisa conciliar quatro exigências que puxam para lados diferentes. Há telas **canônicas** (listas e objetos de regras, execuções, extrações), que um framework declarativo entrega prontas com tema, acessibilidade e i18n por construção; há telas de **UX própria** (assistente de onboarding, painel do copiloto), que nenhum framework declarativo cobre bem; há a exigência de **presença no launchpad do cliente**, porque produto que vive fora do lugar onde o usuário já trabalha perde a rotina de uso; e há a **navegação por intenção**, que é o pré-requisito para o copiloto da plataforma conseguir levar o usuário ao ponto certo do produto.

Contra a quarta exigência pesa uma quinta: exigir do cliente a assinatura do serviço de launchpad da plataforma criaria pré-requisito de entitlement para o produto sequer abrir — e há clientes, como operações de segurança terceirizadas, que sequer usam a identidade da plataforma. A entrada principal, portanto, não pode ser a única.

## Decisão

1. **Apps no HTML5 Application Repository**, em repo shell separado (ADR-0002): **Fiori Elements** (OData V4 + annotations) para os casos canônicos — Horizon, acessibilidade e i18n por construção; **freestyle** apenas onde há UX própria (wizard com content pack, copiloto).
2. **Entrada principal: content provider do SAP Build Work Zone** (federação CDM), com **objetos semânticos + inbounds declarados nos manifests desde o esqueleto** — navegação por intenção nos dois sentidos e cadeia do Joule pronta.
3. **Fallback de primeira classe: approuter standalone** servindo a mesma aplicação (mesmo HTML5 repo, sem fork) para cliente sem Work Zone e para MSSP/SOC via IdP default do XSUAA.
4. Registro como **URL apps** no Work Zone do cliente fica disponível como degrau comercial (presença no launchpad sem federação plena), nunca como caminho principal.

## Alternativas rejeitadas

### Shell freestyle próprio como entrada principal (launchpad caseiro)

- **Descrição:** portal próprio com tiles, fora do Work Zone.
- **Motivo da rejeição:** deixa o produto fora do launchpad do cliente, quebra a navegação por intenção e **bloqueia a navegação do Joule** — além de reconstruir por conta (tiles, roles, tema) o que o Work Zone entrega pronto.

### Work Zone como única entrada (sem standalone)

- **Descrição:** exigir Work Zone assinado de todo cliente.
- **Motivo da rejeição:** cria pré-requisito de entitlement no cliente para o produto abrir — fere o onboarding self-service e exclui MSSP/SOC sem identidade SAP.

### 100% freestyle (sem Fiori Elements)

- **Descrição:** todas as telas codadas à mão.
- **Motivo da rejeição:** multiplica LOC e custo de a11y/i18n/tema em telas que são list-report/object-page canônicos; FE entrega o padrão que o architecture review espera ver.

## Consequências

### Positivas

- Produto dentro do launchpad do cliente, com deep-link nos dois sentidos e pré-requisito do Joule satisfeito.
- UI canônica com fração do código; freestyle concentrado onde diferencia.

### Negativas e custos aceitos

- Dependência externa: a federação como content provider pressupõe Work Zone assinado no cliente — por isso o fallback standalone não é opcional.
- Duas superfícies de entrada para testar (federada e standalone), ainda que sobre o mesmo artefato.
- Freestyle e FE convivendo exigem disciplina de padrões de UX para não divergirem visualmente.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P16/§3.5, Revisão 5 — supersede a formulação de shell próprio como linha de base da Revisão 4; materializada pela frente F0.)*

## Observações

- **2026-08-24** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c), autorizada pelo operador: o Contexto passou a enunciar as exigências em tensão em vez de citar estado de projeto e premissa de PLAN; saíram a citação datada de documentação de terceiro, a comparação com o produto de referência e as âncoras de risco. **Nenhuma definição funcional mudou**: as quatro regras da Decisão, as três alternativas e as consequências permanecem as mesmas.
- **2026-08-28** — Esclarecimento de leitura: "a mesma aplicação, sem fork" implica que o artefato não conhece a raiz de nenhuma superfície — toda URL de dados que ele monta deriva da base do componente, e cada superfície roteia o prefixo que ela própria impõe. Uma URL raiz-absoluta é um fork implícito: funciona numa superfície e quebra na outra. A sede da regra e da verificação executável é [ui5-frontend.md §5.6](../../standards/ui5-frontend.md).
