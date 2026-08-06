# ADR-0013 — UI híbrida com Work Zone como entrada principal

Apps Fiori Elements + freestyle no HTML5 App Repository, expostos como content provider do SAP Build Work Zone; approuter standalone permanece como fallback sem fork.

## Contexto

O produto precisa de: telas canônicas (listas/objetos de regras, execuções, extrações), UX própria (wizard de onboarding, painel do copiloto), presença no launchpad do cliente e **navegação por intenção** — que é pré-requisito verificado da navegação do Joule (*"content exposure through Work Zone navigation service is essential for navigational scenarios"*). Nem todo cliente terá Work Zone assinado, e clientes MSSP/SOC podem não ter identidade SAP (P14). No baseline greenfield, não há shell herdado a preservar — a decisão é livre.

## Decisão

1. **Apps no HTML5 Application Repository**, em repo shell separado (ADR-0002): **Fiori Elements** (OData V4 + annotations) para os casos canônicos — Horizon, acessibilidade e i18n por construção; **freestyle** apenas onde há UX própria (wizard com content pack, copiloto).
2. **Entrada principal: content provider do SAP Build Work Zone** (federação CDM), com **objetos semânticos + inbounds declarados nos manifests desde o esqueleto** — navegação por intenção nos dois sentidos e cadeia do Joule pronta.
3. **Fallback de primeira classe: approuter standalone** servindo a mesma aplicação (mesmo HTML5 repo, sem fork) para cliente sem Work Zone e para MSSP/SOC via IdP default do XSUAA.
4. Registro como **URL apps** no Work Zone do cliente fica disponível como degrau comercial (presença no launchpad sem federação plena), nunca como caminho principal.

## Alternativas rejeitadas

### Shell freestyle próprio como entrada principal (launchpad caseiro)

- **Descrição:** portal próprio com tiles, fora do Work Zone (padrão da referência Sentinel).
- **Motivo da rejeição:** deixa o produto fora do launchpad do cliente, quebra a navegação por intenção e **bloqueia a navegação do Joule** — além de reconstruir por conta (tiles, roles, tema) o que o Work Zone entrega; era a maior distância entre a referência e o padrão SAP.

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

- Dependência externa: federação content provider pressupõe Work Zone assinado no cliente — por isso o fallback standalone não é opcional (risco R8 do master).
- Duas superfícies de entrada para testar (federada e standalone), ainda que sobre o mesmo artefato.
- Freestyle e FE convivendo exigem disciplina de padrões de UX para não divergirem visualmente.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P16/§3.5, Revisão 5 — supersede a formulação de shell próprio como linha de base da Revisão 4; materializada pela frente F0.)*
