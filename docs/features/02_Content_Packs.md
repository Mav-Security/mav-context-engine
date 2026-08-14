# Content packs

Pacotes de conteúdo prontos da MAV: regras e matriz gerenciada instaladas no tenant, sincronizadas automaticamente sem sobrescrever as escolhas do cliente.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Pack built-in imutável, instalação como matriz gerenciada e sync de conteúdo |
| Entregue por | F2/F5 ([PLAN_CTX_CORRECAO_ARQUITETURA](../work/done/PLAN_CTX_CORRECAO_ARQUITETURA.md) + [PLAN_CTX_MATRIZES](../work/done/PLAN_CTX_MATRIZES.md); decisão em [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md)) |
| Docs técnicos | [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) |
| Status | Atual |

## O que é e para quem

O cliente que assina o produto não começa de uma tela em branco: a MAV mantém pacotes de regras prontas por área (ex.: baseline de auditoria BTP) que se instalam no tenant como uma **matriz gerenciada**. O cliente decide o que liga, o que notifica e com que cooldown; a MAV mantém o **conteúdo** das regras atualizado por sincronização automática.

## Conceitos e vocabulário

- **Content pack** — arquivo de catálogo versionado, imutável no tenant, com as definições de regras de uma área.
- **`ruleKey`** — a identidade estável de cada regra dentro do pack: é por ela que o sync casa a regra do arquivo com a regra instalada (o nome é rótulo livre; renomear no pack **não** é remover+criar).
- **Matriz gerenciada** — a matriz criada pela instalação do pack: a MAV é dona de QUAIS regras ela contém; o cliente é dono da ativação e dos overrides.
- **Sync** — reconciliação automática entre o pack e o conteúdo instalado, a cada upgrade de pack.

## Caminho feliz

1. No onboarding (ou depois, por ação explícita), o tenant instala um pack.
2. A instalação cria as regras (origem PACK) e a matriz gerenciada — que nasce **inativa**: a ativação é do cliente, sem exceção.
3. O cliente revisa, ajusta `enabled`/`notify`/cooldown por regra, publica e ativa a matriz.
4. Quando a MAV publica uma versão nova do pack, o sync atualiza o **conteúdo** das regras (condição, criticidade sugerida, textos) casando por `ruleKey`; regra que saiu do pack é desabilitada, nunca apagada.
5. As escolhas do cliente atravessam o upgrade intactas.

## Estados e transições

| Estado | Significado | O que provoca |
|---|---|---|
| Pack válido carregado | Catálogo aceito (validação estrutural: `ruleKey` obrigatório e único) | Carga do pack no serviço |
| Matriz gerenciada inativa | Instalada, nada roda | Instalação do pack |
| Matriz gerenciada ativa | Regras do pack em avaliação | Publicação + ativação pelo cliente |
| Regra desabilitada pelo sync | Saiu do pack; permanece no tenant desligada | Upgrade de pack sem a regra |

## Regras de negócio, limites e defaults

- O sync **NUNCA toca** `enabled`, `notify` e `cooldownMinutes` de regra existente, nem o `active` da matriz, nem os overrides de vínculo, nem os destinatários — só conteúdo ([ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md)).
- Regra nova instalada nasce com `enabled: true`, `notify` ligado (salvo o pack dizer o contrário) e **cooldown default de 60 minutos** quando o pack não define (fixo do produto; ajustável por regra pelo cliente).
- `ruleKey` duplicado ou ausente **rejeita o pack inteiro** na validação.
- Customizar conteúdo de regra de pack = **copiar** a regra (a cópia é do cliente); o conteúdo da regra gerenciada é imutável pelo cliente.

## Onde vive tecnicamente (ponte)

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| Validação e identidade do pack | `assertValid`, dedup de `ruleKey` | `srv/lib/content-packs.js` |
| Reconciliação no upgrade | sync de conteúdo, matriz nasce inativa | `srv/lib/pack-sync.js` |
| Pack built-in atual | baseline de auditoria BTP | `srv/packs/btp-audit-baseline.v1.json` |
| Decisão de imutabilidade + cópia | ADR | [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) |

## Interação com outras capacidades

- Instala regras e matrizes no modelo de [Regras, versões e matrizes](01_Regras_Versoes_Matrizes.md) — publicação e ativação seguem as regras de lá.
- Os textos do pack chegam ao e-mail de [notificação](04_Notificacao_e_Digest.md) na língua em que foram gravados no tenant.

## Dívida técnica e planos

### Dívida técnica atual

- [ ] `DT-CTX-UPSERT-PACK-GUARD-01` — a imutabilidade do conteúdo gerenciado vale só no PATCH; `UpsertSimpleRule` reescreve campos de conteúdo de regra PACK sem passar pelo guard ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).
- [ ] `DT-CTX-I18N-BACKEND-01` (recorte packs) — o texto do pack é **gravado** no tenant numa língua só; servir multilíngue exige decisão de produto ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).

### Limitações conhecidas

- Um único pack built-in disponível hoje (baseline de auditoria BTP).

### Planos futuros

_Sem itens registrados._

### Fora do escopo deste documento

- Contrato das actions de instalação/upgrade — [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md).
