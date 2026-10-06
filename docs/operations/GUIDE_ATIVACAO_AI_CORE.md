# GUIDE — Ativação do AI Core e pré-voo do trilho de IA

Receita de ativação dos serviços de IA no BTP (SAP AI Core `extended`, AI Launchpad, destination de consumo) com a probe ponta a ponta do Orchestration, as decisões pendentes que os PLANs IA-F* precisam fechar e a derivação sugerida do trilho IA-F0..IA-F8.

**Tipo:** guia de referência (receita reutilizável, não um PLAN)
**Audiência:** operador (atos no cockpit BTP e `cf` CLI) e agente que derivar os pares PLAN/PROMPT do trilho de IA
**Última revisão:** 2026-09-25 *(linha da IA-F2 na §8 aponta para o PLAN derivado)*

---

## 0. Sobre este documento

Esta receita destrava o **trilho de IA** (fases IA-F0..IA-F8 do [PLAN master §11.6](../work/PLAN_CTX_MASTER.md)), hoje bloqueado no primeiro degrau: `cf marketplace` **não lista a oferta `aicore`** na subaccount provider `us10-001` (medido em 2026-08-19) — falta o entitlement, que é ato do operador. O ponto de extensão usado é a **subaccount BTP do provider** (entitlements, instância e destination — nenhum código do produto muda aqui). O documento alimenta o par `PLAN_CTX_IA_FUNDACAO` (IA-F0) e, por meio das §7–§8, os PLANs seguintes do trilho.

A arquitetura de IA em si **não é decidida aqui**: consumo exclusivo via Orchestration, hospedagem MAV e resource group por tenant são o [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md); a fronteira de ação é o [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md); grounding é o [ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md); motor antes de canal é o [ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md). Esta receita só materializa o ambiente que essas decisões pressupõem.

## 1. O que muda e o que NÃO muda

| # | Camada | Onde | Intervenção |
|---|---|---|---|
| 1 | Entitlements da subaccount provider (`us10-001`) | cockpit BTP | **Extensão** — atribuir `SAP AI Core` plano `extended` (e, opcional, `ai-launchpad`) |
| 2 | Instâncias de serviço no space CF | `cf` CLI | **Extensão** — instância `mav-ctx-aicore` criada **manualmente** (fora do MTA, como Object Store — [ROTEIRO §3](../ROTEIRO_IMPLEMENTACAO.md)) |
| 3 | Destinations da subaccount provider | cockpit BTP | **Extensão** — destination `CTX_AICORE` proposta na Etapa 5 (ratificação no PLAN da IA-F0) |
| 4 | `mta.yaml` | repo backend | **Nenhuma** — a decisão managed×manual e o binding só se fecham no PLAN da IA-F0; a ativação não toca o descriptor |
| 5 | `srv/` e `db/` (código e modelo) | repo backend | **Nenhuma** — nenhuma linha de produto nasce na ativação; `AiConsumptionCounters` e o restante nascem nas frentes donas (nota de minimalismo do [PLAN master §2](../work/PLAN_CTX_MASTER.md)) |
| 6 | Docs de operação | [runbooks/RUNBOOK_DEV_HANA_FREE.md](runbooks/RUNBOOK_DEV_HANA_FREE.md) | **Extensão** — fatos medidos da ativação viram seção do runbook DEV; print do entitlement exigido pela verificação R6 (§6 do runbook) |
| 7 | PLANs do trilho de IA | `docs/work/` | **Novo arquivo** — pares PLAN/PROMPT derivados conforme a §8 |

**Regra:** se a implementação exigir tocar uma camada marcada "Nenhuma", pare e reavalie — quase sempre existe um caminho via extensão. Se realmente não existir, a decisão é arquitetural: registre um ADR antes de prosseguir.

## 2. Contrato

O que TODA frente IA-F* respeita ao consumir o serviço ativado por esta receita:

```jsonc
// Service key da instância `aicore` (plano extended) — campos que o produto usa.
// A chave é insumo da destination CTX_AICORE (Etapa 5); nunca vive em código ou repo.
{
  "serviceurls": { "AI_API_URL": "https://api.ai.…" }, // base da AI API (admin de RGs, deployments, inferência)
  "url": "https://…authentication…",                    // base do token OAuth2 (acrescentar /oauth/token)
  "clientid": "…",
  "clientsecret": "…"
}
// Regime de consumo (sede: ADR-0011):
//   1. toda inferência via Orchestration — nunca endpoint direto de modelo;
//   2. política de modelo POR OPERAÇÃO configurada no Orchestration, não em código;
//   3. toda chamada de runtime leva o header `AI-Resource-Group: <rg-do-tenant>` —
//      RG por tenant, criado no onSubscribe e tratado no onUnsubscribe;
//   4. tokens consumidos são medidos por tenant (contador próprio, nasce na IA-F0).
```

| Campo/insumo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `serviceurls.AI_API_URL` | URL | SIM | Base de `/v2/admin/*` (RGs) e `/v2/lm/*` (configurations/deployments) |
| `url` + `/oauth/token` | URL | SIM | Token endpoint (client_credentials) — vira `tokenServiceURL` da destination |
| `clientid` / `clientsecret` | credencial | SIM | Só em destination/binding; service key de diagnóstico é apagada após o uso (runbook §7) |
| Header `AI-Resource-Group` | string | SIM (runtime) | Sem ele a chamada cai no RG `default` — cross-tenant silencioso; é o campo que a BYO exception troca junto com a destination |

## 3. Receita de implementação

### Etapa 1 — Entitlement `SAP AI Core` plano `extended`

**Onde:** cockpit BTP, global account da MAV.

1. Global account → **Entitlements → Entity Assignments** → subaccount `us10-001` → *Add Service Plans* → **SAP AI Core** → plano **`extended`** (é o único plano que inclui o generative AI hub/Orchestration — pré-requisito de todo o trilho; ver anti-padrões §5).
2. Se "SAP AI Core" não aparecer na lista de planos atribuíveis, o bloqueio é **comercial** (o serviço precisa constar do contrato CPEA/BTPEA da global account) — registrar como bloqueio declarado e tratar com a SAP antes de qualquer outro passo.
3. Registrar o **print** da tela de entitlements — é a evidência que a verificação R6 do [runbook DEV §6](runbooks/RUNBOOK_DEV_HANA_FREE.md) exige na virada da IA-F0.

**Validação:** `cf marketplace | grep -i aicore` → uma linha `aicore … extended`. (Hoje o comando devolve vazio — é exatamente o gap que esta etapa fecha.)

### Etapa 2 — Instância e service key

**Onde:** `cf` CLI, org/space do DEV (mesmo target do runbook DEV §1).

```bash
cf create-service aicore extended mav-ctx-aicore     # nome no padrão mav-ctx-* (runbook §7.1)
cf service mav-ctx-aicore                            # aguardar "create succeeded"
cf create-service-key mav-ctx-aicore ck-aicore-setup
cf service-key mav-ctx-aicore ck-aicore-setup        # salvar SÓ no scratchpad da sessão
```

A instância é **ato manual, fora do MTA** — mesma regra do Object Store ([ROTEIRO §3](../ROTEIRO_IMPLEMENTACAO.md), tabela managed×manual); se o PLAN da IA-F0 decidir por binding via `existing-service`, a mudança no `mta.yaml` é dele, não desta receita.

### Etapa 3 — AI Launchpad (opcional, recomendado para DEV)

**Onde:** cockpit BTP, subaccount `us10-001`.

Assinatura de aplicação **`ai-launchpad`** (plano conforme o cockpit ofertar — existe oferta sem custo) + atribuição das role collections do launchpad ao operador. Serve como UI de administração (RGs, configurations, deployments, consumo) — a alternativa é operar tudo por AI API/curl. A conexão com a instância usa os campos da service key da Etapa 2.

### Etapa 4 — Probe ponta a ponta do Orchestration (contrato externo medido)

**Onde:** scratchpad da sessão (scripts descartáveis); norma 3 do [ADR-0020](../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) — o contrato real (rotas, shapes, tempos) é **medido**, nunca presumido de doc.

1. **Token** (campos da service key):

   ```bash
   curl -s -X POST "$URL/oauth/token" -u "$CLIENTID:$CLIENTSECRET" \
     -d 'grant_type=client_credentials'
   # esperado: HTTP 200 com "access_token"
   ```

2. **Resource group de probe** (o mesmo caminho que o hook onSubscribe vai automatizar):

   ```bash
   curl -s -X POST "$AI_API_URL/v2/admin/resourceGroups" \
     -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
     -d '{"resourceGroupId":"ctx-probe"}'
   # esperado: 202; GET /v2/admin/resourceGroups/ctx-probe até status PROVISIONED
   ```

3. **Orchestration no RG de probe**: criar a configuration (scenario `orchestration`, executable `orchestration`) em `POST /v2/lm/configurations`, o deployment em `POST /v2/lm/deployments`, aguardar `status: RUNNING` e chamar `POST <deploymentUrl>/completion` com um template mínimo e um modelo disponível na região — **sempre com o header `AI-Resource-Group: ctx-probe`**. Esperado: 200 com texto gerado. Os shapes exatos evoluem com a plataforma: seguir a doc oficial vigente no dia e **registrar request/response reais** como artefato da probe — são eles que o PLAN da IA-F0 cita, não a doc.
4. **Medir o que decide desenho** (insumo direto da §7): tempo de criação RG→PROVISIONED, tempo configuration+deployment→RUNNING, se o deployment de orchestration é **por RG** (chamada com `AI-Resource-Group` de um RG sem deployment próprio responde ou falha?) e a lista de modelos oferecidos na região.
5. **Limpeza**: `DELETE /v2/admin/resourceGroups/ctx-probe` e `cf delete-service-key mav-ctx-aicore ck-aicore-setup` (runbook §7 — chave de diagnóstico não sobrevive à sessão).

### Etapa 5 — Destination `CTX_AICORE` (proposta a ratificar no PLAN da IA-F0)

**Onde:** cockpit BTP → Connectivity → Destinations, **subaccount do provider**.

| Campo | Valor |
|---|---|
| Name | `CTX_AICORE` |
| Type / ProxyType | `HTTP` / `Internet` |
| URL | `serviceurls.AI_API_URL` da service key |
| Authentication | `OAuth2ClientCredentials` (`clientId`/`clientSecret` da service key) |
| Token Service URL | `url` + `/oauth/token` |

Racional da forma "destination" (e não binding): a exceção **BYO AI Core** do [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) troca *destination e resource group, nunca código* — nascer por destination deixa a exceção sem fork desde o primeiro dia. A decisão final (destination × binding) é do PLAN da IA-F0 (§7 item 1); se cair em binding, esta etapa é substituída lá.

### Etapa 6 — Documentar

1. Print do entitlement anexado conforme runbook DEV §6 (verificação R6).
2. Nova seção no [runbook DEV](runbooks/RUNBOOK_DEV_HANA_FREE.md) com os **fatos medidos** da Etapa 4 (tempos, shapes, modelos disponíveis) — o runbook descreve estado real, nunca planejado.
3. Nenhuma linha em [ENVIRONMENT_PARAMS.md](../runtime/ENVIRONMENT_PARAMS.md) ainda — env nova só nasce **junto com o código** que a lê (o registro é verificado por teste nos dois sentidos); as envs de IA são das frentes IA-F*.
4. Levar a §7 preenchida (o que a probe respondeu) para dentro do `PLAN_CTX_IA_FUNDACAO` na derivação.

## 4. Checklist de validação

- [ ] `cf marketplace | grep -i aicore` → linha `aicore … extended` (antes da receita: vazio).
- [ ] `cf service mav-ctx-aicore` → `status: create succeeded`.
- [ ] Token OAuth2: `curl -s -X POST "$URL/oauth/token" -u "$CLIENTID:$CLIENTSECRET" -d 'grant_type=client_credentials'` → HTTP 200 com `access_token`.
- [ ] `GET /v2/admin/resourceGroups` com o token → 200; RG `ctx-probe` chegou a `PROVISIONED` durante a probe.
- [ ] `POST <deploymentUrl>/completion` com `AI-Resource-Group: ctx-probe` → 200 com texto gerado; request/response reais arquivados como artefato da probe.
- [ ] RG `ctx-probe` removido e service key `ck-aicore-setup` apagada após a probe.
- [ ] Print do entitlement registrado (runbook DEV §6) e fatos medidos anotados no runbook.
- [ ] Nenhuma camada marcada "Nenhuma" na §1 foi alterada.
- [ ] O documento pode ser lido isoladamente por uma IA.

## 5. Anti-padrões (não faça)

| Anti-padrão | Por que evitar | Alternativa |
|---|---|---|
| Ativar plano `standard` ou `free` do `aicore` | Não incluem o generative AI hub → sem Orchestration, o trilho de IA inteiro fica bloqueado com a instância "verde" (mesma armadilha do plano `dev` do Event Mesh — [ROTEIRO §3](../ROTEIRO_IMPLEMENTACAO.md)) | Só `extended`, e somente ele |
| Chamar endpoint de modelo direto na probe ou no produto | Perde masking/grounding/filtering gerenciados e prende a escolha de modelo ao código | Sempre via Orchestration ([ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md)) |
| Omitir o header `AI-Resource-Group` "porque funciona" | A chamada cai no RG `default` — consumo e artefatos de tenants se misturam em silêncio | Header obrigatório em toda chamada de runtime (contrato §2) |
| Criar `AiTraces`/`AiConsumptionCounters`/destination definitiva "já que estamos aqui" | Schema/config especulativos violam a nota de minimalismo do [PLAN master §2](../work/PLAN_CTX_MASTER.md); cada artefato nasce na frente dona | Ativação entrega serviço + probe + decisões; código é da IA-F0 em diante |
| Presumir o shape da AI API pela doc e codificar em cima | Contrato de terceiro muda; "pronto que não roda" descoberto só no deploy | Probe medida com artefato (Etapa 4; [ADR-0020](../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) norma 3) |
| Guardar a service key em arquivo do repo ou em PLAN | Credencial vazada em histórico é rotação forçada | Scratchpad da sessão + destination; chave de diagnóstico apagada ao fim |

## 6. Fontes normativas

- [runbooks/README.md](runbooks/README.md) — contrato editorial da pasta de operações
- [PLAN master §11](../work/PLAN_CTX_MASTER.md) — sede da arquitetura, governança e fases da camada de IA
- [ROTEIRO §3 e §5](../ROTEIRO_IMPLEMENTACAO.md) — entitlements por frente e o trilho IA-F0..IA-F8
- [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) · [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md) · [ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md) · [ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) — decisões que o ambiente materializa
- [ADR-0020](../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) — por que a probe é medida, não presumida
- [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) e [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) — onde o consumo de IA vira crédito
- [RUNBOOK_DEV_HANA_FREE.md §6](runbooks/RUNBOOK_DEV_HANA_FREE.md) — verificação R6 (disponibilidade na região us10)

---

## 7. Decisões pendentes (insumo dos PLANs — nenhuma se decide nesta receita)

| # | Decisão | Contexto em 1 frase | Onde fecha |
|---|---|---|---|
| 1 | **Consumo por destination × binding** (e managed×manual no `mta.yaml`) | A exceção BYO do ADR-0011 troca destination+RG sem fork — a forma de consumo precisa preservar isso; recomendação desta receita: destination `CTX_AICORE` (Etapa 5) | `PLAN_CTX_IA_FUNDACAO` |
| 2 | **Política de modelo por operação** (grupo geração × interativo) + cadeia de fallback | Configurada no Orchestration, nunca em código; depende da lista real de modelos na região us10 (Etapa 4.4) | `PLAN_CTX_IA_FUNDACAO` (config), revisitada a cada frente que cria operação nova |
| 3 | **Orchestration deployment: um por RG?** — custo ocioso, quota e tempo de criação por tenant | Decide se o onSubscribe cria RG **e** deployment (custo por tenant parado) ou se o deployment nasce lazy na 1ª chamada (latência no 1º uso); a Etapa 4.4 mede | `PLAN_CTX_IA_FUNDACAO`, com a probe como evidência |
| 4 | **Convenção de id do RG por tenant** | Proposta: derivado pela **mesma função única** que já produz `storagePrefix` (lição L8 — localizador nunca é calculado em dois lugares), respeitando o charset permitido pela AI API | `PLAN_CTX_IA_FUNDACAO` |
| 5 | **Peso do token de IA na tabela de pesos do crédito** + default de `AI_TOKEN_BUDGET_MONTHLY` | O contador nasce na IA-F0; o preço em créditos entra na tabela versionada do [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (pesos v2) | `PLAN_CTX_IA_FUNDACAO` propõe; operador ratifica o peso |
| 6 | **DPA/subprocessadores de LLM** | Pendência registrada no posicionamento: o provedor de modelo entra na cadeia de subprocessamento do produto — confirmação jurídica antes do 1º tenant real com IA | [GTM_PENDENCIAS_E_RISCOS.md](../business/GTM_PENDENCIAS_E_RISCOS.md) (ato do operador, fora de PLAN técnico) |
| 7 | **AI Launchpad: assinar ou operar só por API** | UI de administração sem custo declarado × superfície a menos; não bloqueia nada | Operador, na execução desta receita (Etapa 3) |
| 8 | **Gatilho da exceção BYO AI Core** | Sem ação agora; registrar no PLAN da IA-F0 o gatilho (1º contrato com exigência de jurisdição) e o teste de que a troca é só destination+RG | `PLAN_CTX_IA_FUNDACAO` (gatilho documentado, execução futura) |

## 8. Sugestão de PLANs — derivação do trilho (sede do escopo: [PLAN master §11.6](../work/PLAN_CTX_MASTER.md))

Com o trilho principal executado até a F8b, **a IA-F0 está destravada por dependências — o único bloqueio é o entitlement desta receita**. Nomes sugeridos (prefixo `CTX_IA`, um par PLAN/PROMPT por fase, criados por `/new-plan`):

| Fase | PLAN sugerido | Recorte (1 linha; escopo integral no §11.6) | Estado hoje |
|---|---|---|---|
| IA-F0 | `PLAN_CTX_IA_FUNDACAO` | Instância/destination, RG por tenant nos hooks, contador de tokens, chamada ponta a ponta via Orchestration; fecha as decisões §7.1–§7.5 e §7.8 | **Próxima** — derivar após esta receita |
| IA-F1b | `PLAN_CTX_IA_IDENTIDADE` | Validação formal e documentação da cadeia IAS OIDC + IPS (P14) — sem código de produto | Destravada (F1 executada); pode correr em paralelo à IA-F0 |
| IA-F1 | `PLAN_CTX_IA_COPILOTO` | `AiAssistService` + Context Builder + Redactor + Trace Store + explicação de achado no painel do copiloto | Aguarda IA-F0 (F5/F7 já executadas) |
| IA-F2 | [`PLAN_CTX_IA_NARRATIVA`](../work/PLAN_CTX_IA_NARRATIVA.md) | Narrativa de evidência com grounding da biblioteca regulatória, ficha técnica de IA e relatório xlsx/csv gerado por agente | **Aprovado em 2026-09-25** (Planejado; um PLAN, três PROMPTs irmãos — o primeiro, `PROMPT_CTX_IA_NARRATIVA_GROUNDING`, derivado no mesmo dia) |
| IA-F3 | `PLAN_CTX_IA_CONSULTA_SIMULACAO` | Consulta NL validada + motor de simulação contra janela histórica | Aguarda IA-F1 |
| IA-F4 | `PLAN_CTX_IA_CHANGE_GATE` | Change Gate completo + change log append-only estrutural + baseline protegida + escopos | Aguarda IA-F3 (simulação antes da governança) |
| IA-F5 | `PLAN_CTX_IA_AUTORIA` | Autoria de regra, roteamento, supressão com prazo via `RuleOpsService` | Aguarda IA-F4 (governança antes de escrita) |
| IA-F6 | `PLAN_CTX_IA_ATIVACAO_AGENTE` | Ativação/desativação/supressão por agente sob `AI.Activate` | Aguarda IA-F5 |
| IA-F1a | `PLAN_CTX_IA_NAV_JOULE` | Conteúdo do Work Zone validado para navegação do Joule — curto; candidato a ser absorvido como ETAPA da IA-F7 | Destravada (F7 executada); só vale a pena junto do canal |
| IA-F7 | `PLAN_CTX_IA_CANAL_A2A_JOULE` | Endpoint A2A/BYOA + registro no catálogo de agentes + skills/agente no Joule Studio | Por último — motor antes de canal ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)) |
| IA-F8 | `PLAN_CTX_IA_MCP` | Servidor MCP com o recorte conservador do §11.5 | Aguarda IA-F5 |

Ordem inegociável e dependências finas: [PLAN master §10](../work/PLAN_CTX_MASTER.md) e [ROTEIRO §5](../ROTEIRO_IMPLEMENTACAO.md) — esta tabela não as reabre, só nomeia os arquivos e marca o que já está destravado.
