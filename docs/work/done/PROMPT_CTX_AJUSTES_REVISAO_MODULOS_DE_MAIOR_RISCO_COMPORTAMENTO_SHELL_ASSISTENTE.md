# PROMPT — Ajustes da revisão, ONDA 3.5: comportamento de `ctx-onboarding` e `ctx-copilot`

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 3.5 da tabela de irmãos na §3.3, as subseções **§4.2.2 `ctx-onboarding`** (S10–S21) e **§4.2.4 `ctx-copilot`** (S31–S33) da §4.2, os cenários da §5.1 que citam os mesmos ids, o §7 "ONDA 3" e a etapa 20 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:978-982` (`fieldError` para endereço em branco), o par "conhecido × desconhecido" entregue na onda 3.4 (`versionsUnknown` em `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`) e a bancada `montarWizard`/`montarChat` de `tools/test-verbos-runtime.js`.
**Pré-requisito:** ondas 0, 1, 2 e os irmãos 3.1, 3.2, 3.3 e 3.4 fechados — os sete PROMPTs em `docs/work/done/` e o PLAN com `3.4` registrado ao lado do Status (conferido na ETAPA 0). **A bancada do shell está em 189 casos; nenhum pode sumir.**
**Resultado:** o assistente deixa de afirmar "0 eventos, 0 achados" quando a contagem falhou; os seis textos do caminho de criação passam a corresponder à fonte ADOTADA; o piso da cadência deixa de ser literal na view; Admin sem escopo lido não cria fonte em silêncio; o passo 5 não pede ativação de matriz já ativa; o painel não anuncia varredura que a ativação não agenda; a escolha nova de sistema não é ignorada; "Eventos analisados" não sai verde com o laço esperando; a restauração de conteúdo corre dentro do envelope de `busy`; a candidata adotada sobrevive ao Continuar; "Verificar agora" reentra com a graça zerada; e o destinatário em branco responde no campo. No `ctx-copilot`: a resposta do turno de A não cai na conversa B, o transcript que não carregou não é lido como conversa sem turno, e Bifurcar recusa com turno em voo.

Categoria: **MEIO-TERMO** — a entrega muda o que o usuário vê durante a primeira varredura e o que o assistente escreve a partir de estado incerto, em dois apps; não toca persistência do backend. Sem seção de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — Erro de preenchimento fica NO CAMPO, no molde de `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:978-982`; o terceiro estado "não sei" segue a forma de `versionsUnknown`/`matricesUnknown` entregue na onda 3.4; tratamento de rejeição segue `ApiError.handle`. Nenhuma forma nova é inventada.
2. **Zero breaking changes** — Nenhuma rota, nome de fragmento, id de controle ou chave de i18n **existente** é removida ou renomeada; chave nova entra nos dois bundles que o `check-i18n` cobra. Caminho que hoje funciona e está correto continua byte a byte.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno; ancorar por **símbolo**, nunca por número de linha (norma N4). As âncoras da §4.2 são de 2026-09-11 e o `ctx-onboarding` recebeu entrega concorrente desde então.
4. **Validação de premissas externas** — Todo arquivo, símbolo, id de controle e chave de i18n citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Sobre UI5, nada além do que os apps já usam. Uma que importa e é medida: o paginador compartilhado **recusa `$top`** antes da rede, e a recusa não tem status para classificar — é o defeito que a seção do `ctx-onboarding` na bancada existe para pegar.
7. **Contrato de retorno de lib externa** — `Api.count` devolve o `@odata.count` do servidor; hoje `Number.isFinite(Number(n)) ? Number(n) : 0` transforma **ausência em zero**, e é desse `0` que sai a frase "0 eventos, 0 achados" numa leitura que falhou. O contrato a respeitar é: contagem ausente ≠ contagem zero.
8. **O app roda do `dist/`, não do `webapp/`.** Toda edição em `apps/*/webapp/` exige rebuild antes de qualquer observação de tela, e `tools/check-dist.js` fecha a cadeia `check:front` comparando `mtime`. A ETAPA 9 faz o rebuild — **depois** da bateria de mutação, que reescreve os arquivos ao reverter e move o `mtime` (F10 da onda 3.4).
9. **Toda correção que recusa ou esconde algo prova que não recusa o legítimo.** Seis itens endurecem um caminho (S12, S13, S16, S21, S31, S33). Cada caso traz o par: o que passa a ser barrado **e** o irmão legítimo que continua passando.
10. **A ordem das etapas é a prova.** As sondas nascem antes, rodam contra o código atual e a saída vai para o anexo. Caso que já passe verde é declarado como ausência de caso — e item corrigido sem sonda escrita antes **não tem quem o defenda** (a onda 3.3 mediu isso em três itens; a 3.4 registrou a ordem real no anexo quando ela se inverteu).
11. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida. Três travas que a onda 3.4 acrescentou ao instrumento e valem aqui: o id do caso casa por **palavra** (`TC-AJ-SHA-1` não pode achar a linha do `-11`), a mutação **restaura o código antigo inteiro** (apagar só a guarda pode derrubar por exceção, não pelo comportamento medido) e a âncora é convertida para o fim de linha do arquivo (o shell é **CRLF**, o backend é LF).
12. **Guardas que se cobrem ficam as duas sem prova.** Onde duas camadas barram o mesmo caso, cada uma recebe a asserção que só ela alcança e a sua própria mutação.
13. **Uma bateria por vez**; nunca `npm test` do backend concorrendo com `npm run lint` do shell ou com `mbt build`.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA; `completed` só com a validação verde.
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte o resultado-chave verbatim.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para** confirmar etapa verde, anunciar o próximo passo ou registrar finding não-crítico.
7. **Deploy não é parada** — ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando, output esperado e bloqueador.
8. **RELATÓRIO FINAL** no formato do §10.4; git nunca (operador).

## Contexto

Quinto dos seis irmãos da onda 3 e o segundo do shell. O perímetro é `apps/ctx-onboarding/` (12 itens) e `apps/ctx-copilot/` (3), a bancada é `tools/test-verbos-runtime.js` — que já tem `montarWizard` com dublê estrito por `Proxy` e `montarChat` — e a porta é `npm run lint` → `check:front`.

O `ctx-onboarding` é o **assistente de primeira varredura**: a única tela do produto que um tenant novo vê antes de qualquer outra. Os doze itens dele se organizam em quatro famílias.

A primeira é **o que a tela afirma sobre a varredura** (S10, S15, S17, S20). `Api.count` transforma contagem ausente em zero, e `_finishRun` completa o serviço com o `0` do `initialState`: o assistente conclui "0 eventos, 0 achados" para um tenant cujas contagens não chegaram — a frase mais cara do produto, dita na primeira impressão. O polling lê `JobRuns?$top=1` **sem janela**, então a retomada de uma fonte adotada mostra o SCAN antigo como se fosse o da ativação. A linha "Eventos analisados" sai verde com o laço ainda esperando. E "Verificar agora" reentra sem zerar `_scanClosedAt`, fechando o run novo com a graça do anterior.

A segunda é **o caminho da retomada** (S11, S14, S19). Seis textos do fluxo de CRIAÇÃO aparecem em quem ADOTOU uma fonte existente — confirmação, busy, faixa do passo 1, painel, resumo e nota de cadência. O passo 5 pede ativação de matriz que já está ativa. E `_loadCandidates` zera a candidata a cada Continuar do passo 0, apagando a fonte adotada.

A terceira é **decisão tomada sem o dado** (S13, S16). `/isAdmin` nasce `false` e não distingue "não é Admin" de "ainda não sei": com o `/user-api` falhando, o Admin cria a fonte **sem a checagem de destination**. E `_ensureSystem` devolve o sistema já gravado sem comparar com o que o usuário acabou de escolher — a escolha nova é ignorada em silêncio.

A quarta é **o campo e o piso** (S12, S21): o piso da cadência é o literal `15` na view (o piso do plano PAGO; o FREE é 60), e confirmar destinatário em branco não responde nada na tela.

Fecha a lista o `ctx-copilot`, com três itens do mesmo eixo: **estado de uma conversa gravado em outra** (S31), **transcript que não carregou lido como conversa vazia** (S32) e **Bifurcar aceito com turno em voo** (S33).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_{FRONTEIRA,BANCADA,CONCORRENCIA,COMPORTAMENTO_PIPELINE,COMPORTAMENTO_SERVICO,COMPORTAMENTO_IA,COMPORTAMENTO_SHELL_MATRIZES}.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # contém 3.4
( cd ../mav-context-engine-shell && node tools/test-verbos-runtime.js 2>&1 | tail -2 )              # 189 casos, OK
( cd ../mav-context-engine-shell && ls node_modules | wc -l )
```

- Qualquer um vazio ou ≠ 0 → **ABORTAR**. A linha `= 189 caso(s).` é a **referência desta onda**: nenhum caso pode sumir.

### 0.1 Ancoragem por símbolo — `ctx-onboarding`

- [ ] `grep -n "_finishRun\|initialState" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` e `grep -n "count:" apps/ctx-onboarding/webapp/service/Api.js` (S10).
- [ ] `grep -n "alreadyConnected\|_continueFromSource" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` e as seis chaves de texto do caminho de criação nos dois bundles (S11).
- [ ] `grep -n "scanEveryMinutes" apps/ctx-onboarding/webapp/view/Wizard.view.xml apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (S12); **e a porta do piso por plano** — `grep -n "listTenantParameters" ../mav-context-engine/srv/service.cds` e o papel que ela exige.
- [ ] `grep -n "isAdmin" apps/ctx-onboarding/webapp/controller/Wizard.controller.js apps/ctx-onboarding/webapp/model/models.js` e `grep -n "_cache" apps/shared/user-scopes.js` (S13).
- [ ] `grep -n "activated" apps/ctx-onboarding/webapp/controller/Wizard.controller.js apps/ctx-onboarding/webapp/view/Wizard.view.xml` (S14).
- [ ] `grep -n "JobRuns\|_pollStartedAt\|_scanClosedAt" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (S15, S20).
- [ ] `grep -n "_ensureSystem" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (S16).
- [ ] `grep -n "Eventos analisados\|eventCount\|steps" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (S17).
- [ ] `grep -n "_restoreInstalledContent\|_run:" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (S18).
- [ ] `grep -n "_loadCandidates\|selectedCandidate" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (S19).
- [ ] `grep -n "onConfirmTarget\|inpTargetAddress" apps/ctx-onboarding/webapp/controller/Wizard.controller.js apps/ctx-onboarding/webapp/view/fragments/AddTargetDialog.fragment.xml` (S21).

### 0.2 Ancoragem por símbolo — `ctx-copilot`

- [ ] `grep -n "_applyTurn\|/chat/sending" apps/ctx-copilot/webapp/controller/Copilot.controller.js` (S31).
- [ ] `grep -n "hasTurns\|_loadTranscript" apps/ctx-copilot/webapp/controller/Copilot.controller.js apps/ctx-copilot/webapp/view/Copilot.view.xml` (S32).
- [ ] `grep -n "onBranchConversation" apps/ctx-copilot/webapp/controller/Copilot.controller.js` (S33).

Divergência → **PARAR**.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — As sondas nascem antes (Complexidade: Alta)

**Arquivos:** `tools/test-verbos-runtime.js`.

Nenhuma linha de `apps/*/webapp/` é editada nesta etapa. A saída vai para `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-5-sondas-antes.txt` (no repositório do backend, onde vive o anexo do PLAN).

Um caso por item, com o id `TC-AJ-SHA-<n>` (`<n>` = o número do item: S10 → `TC-AJ-SHA-10`). Regras:

- **Reaproveitar a infraestrutura existente:** `montarWizard`/`chamarWizard` para o `ctx-onboarding` e `montarChat` para o `ctx-copilot`. O dublê estrito por `Proxy` do Wizard derruba o caso que tocar membro inexistente — é ele que impede a sonda de medir o vácuo.
- **Estado desconhecido (S10, S13, S32):** o caso afirma sobre o TERCEIRO estado, não sobre o texto renderizado: "não sei" tem de ser distinguível de "zero" e de "não". Caso que só olhe o texto não discrimina.
- **Caminho de retomada (S11, S14, S15, S19):** o caso monta o ambiente da fonte ADOTADA (`alreadyConnected`) e afirma sobre a chave de i18n pedida e sobre a URL emitida — nunca sobre o texto traduzido.
- **Recusa (S12, S16, S21, S31, S33):** o caso afirma o EFEITO — nenhuma chamada ao backend emitida, nenhum estado gravado —, nunca a presença do `if` no fonte. Cada um traz o gêmeo legítimo.
- **S18 não tem sonda na revisão.** A etapa dele começa criando o caso que observe `/busy` durante `_restoreInstalledContent`, e a mutação é especificada junto com o caso.

### Validação da Etapa 1

**Estática:** `git -C ../mav-context-engine-shell diff --name-only -- apps/` → sem saída; `node --check tools/test-verbos-runtime.js`.

**Runtime:** `node tools/test-verbos-runtime.js` → os casos novos **reprovam nomeadamente**, e os 189 existentes continuam passando. Saída no anexo.

---

## ETAPA 2 — `ctx-onboarding`: o que a tela afirma sobre a varredura (S10, S15, S17, S20) (Complexidade: Alta)

**Arquivos:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `service/Api.js`, `i18n/i18n.properties` (+ `i18n_en.properties`).

- **S10** — `Api.count` distingue contagem **ausente** de zero (devolve `null`, nunca `0`), e `_finishRun` mostra o texto de contagem desconhecida em vez do `0` do `initialState`; o erro passa por `ApiError.handle`.
- **S15** — o polling filtra a leitura por janela (`createdAt ≥ _pollStartedAt`) e o texto "agendada no instante em que a fonte foi criada" fica condicionado ao caminho de criação.
- **S17** — o estado da linha "Eventos analisados" depende do fim do ciclo: enquanto `terminou=false`, ela não sai `{state:Success, icon:accept}`.
- **S20** — `onPollNow` zera `_scanClosedAt` ao reentrar, como `_startPolling` já faz.

### Validação da Etapa 2

**Estática:** chaves novas presentes nos dois bundles (`node tools/check-i18n.js` → exit 0).

**Runtime:** `node tools/test-verbos-runtime.js` → `TC-AJ-SHA-10`, `-15`, `-17` e `-20` verdes, com os 189 preservados.

---

## ETAPA 3 — `ctx-onboarding`: o caminho da retomada (S11, S14, S19) (Complexidade: Alta)

**Arquivos:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `view/Wizard.view.xml`, `i18n/i18n.properties` (+ `i18n_en.properties`).

- **S11** — os seis textos passam a depender do caminho (adoção × criação): confirmação, busy, faixa do passo 1, painel da varredura, resumo e nota de cadência refletem a fonte adotada e a cadência **dela**.
- **S14** — na retomada, `/activated` reflete o estado da matriz: o passo 5 não exibe o aviso pré-ativação nem o botão, e o clique (se houver botão) não reenvia `setMatrixActive` nem abre polling sobre o SCAN anterior.
- **S19** — `_loadCandidates` zera `/selectedCandidate` **só quando a fonte muda**, preservando a candidata adotada.

### Validação da Etapa 3

**Runtime:** `node tools/test-verbos-runtime.js` → os três casos verdes; `node tools/check-view-integrity.js` e `node tools/check-ux.js` → exit 0.

---

## ETAPA 4 — `ctx-onboarding`: decisão tomada sem o dado (S13, S16) (Complexidade: Alta)

**Arquivos:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `model/models.js`, `apps/shared/user-scopes.js`.

- **S13** — `/isAdmin` ganha o terceiro estado "não sei", distinto de "não é Admin"; a memoização de `user-scopes.js` passa a guardar **só o sucesso**; com "não sei", `_continueFromSource` não cria a fonte sem `checkSourceDestination` ou confirmação explícita.
- **S16** — `_ensureSystem` usa o sistema **selecionado**, ou recusa dizendo que ignorou a nova escolha. O caso inalcançável do `RadioButtonGroup` (item (a) do achado) é corrigido no texto na mesma etapa.

**Cuidado declarado:** `apps/shared/user-scopes.js` é **compartilhado** pelos nove apps. A mudança na memoização é aditiva (guardar só o sucesso), e `tools/test-user-scopes.js` mais `tools/check-shared.js` fecham a cadeia — se algum app depender de o `catch` memoizar a negativa, isso é finding, não ajuste silencioso. Depois de editar a FONTE, rodar `node tools/sync-shared.js`.

### Validação da Etapa 4

**Runtime:** `node tools/test-user-scopes.js`, `node tools/check-shared.js` e `node tools/test-verbos-runtime.js` (um por vez) → exit 0.

---

## ETAPA 5 — `ctx-onboarding`: o piso da cadência vem do plano (S12) (Complexidade: Média)

**Arquivos:** `apps/ctx-onboarding/webapp/view/Wizard.view.xml`, `controller/Wizard.controller.js`, `i18n/i18n.properties` (+ `i18n_en.properties`).

O piso real é `max(SCAN_FLOOR_MINUTES=10, minScanMinutes do plano)` (`mav-context-engine/srv/service.js`), e o registry dá `MIN_SCAN_MINUTES` com `min 15 / max 1440 / default 60` — o `15` da view é o piso do plano **pago**, e o FREE é 60. O campo aceita 15–59 e o servidor recusa depois.

**A etapa começa medindo a porta**, como o PLAN registra em "Prova que falta":

1. Localizar por qual porta o shell pode ler o piso do tenant (`listTenantParameters` é a candidata) e **qual papel ela exige**.
2. Se a porta for alcançável para o papel do assistente: o piso e a frase de ajuda passam a vir dela, com fallback honesto (o piso absoluto, sem prometer o do plano) quando a leitura falhar.
3. Se **não** for alcançável (a porta exige papel que o assistente não tem): **não inventar endpoint**. O item vira `DT-CTX-PISO-CADENCIA-SEM-PORTA-01` com a pergunta externa (qual porta, com qual papel), o custo das saídas e o gatilho — e a etapa entrega apenas o que não depende dela: a frase de ajuda deixa de cravar um número que pode ser falso.

**Fronteira:** o teto fixo `1440` e os dois PATCH em `Promise.all` sem compensação são objeto da DT de B25 e ficam **fora** deste item.

### Validação da Etapa 5

**Runtime:** `node tools/test-verbos-runtime.js` → `TC-AJ-SHA-12` verde (ou, no ramo 3, o caso não existe e a DT está nos dois registries); `node tools/check-ux.js` → exit 0.

---

## ETAPA 6 — `ctx-onboarding`: restauração dentro do envelope, e o campo que responde (S18, S21) (Complexidade: Média)

**Arquivos:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `view/fragments/AddTargetDialog.fragment.xml`, `i18n/i18n.properties` (+ `i18n_en.properties`).

- **S18** — a restauração de conteúdo passa para dentro do `_run`, de modo que o passo 2 não fique interativo durante as leituras. **Sonda e mutação são especificadas nesta entrega** — a revisão não escreveu nenhuma das duas.
- **S21** — o Wizard usa `fieldError` para o endereço em branco, como o `ctx-matrices` faz para a mesma entidade: diálogo aberto, nenhuma chamada ao backend, marca no campo.

### Validação da Etapa 6

**Runtime:** `node tools/test-verbos-runtime.js` → `TC-AJ-SHA-18` e `TC-AJ-SHA-21` verdes, com o gêmeo legítimo do S21 (endereço preenchido) confirmando o caminho feliz.

---

## ETAPA 7 — `ctx-copilot`: o turno pertence à conversa (S31, S32, S33) (Complexidade: Alta)

**Arquivos:** `apps/ctx-copilot/webapp/controller/Copilot.controller.js`, `view/Copilot.view.xml`.

- **S31** — `_applyTurn` confere a conversa antes de gravar, e a troca de conversa fica travada enquanto `/chat/sending` — as duas metades do mesmo fecho.
- **S32** — `/chat/hasTurns` distingue **desconhecido** de vazio: com a leitura do transcript rejeitando, nem `chatEmpty` nem as sugestões aparecem.
- **S33** — `onBranchConversation` recusa também `/chat/sending`, como o `enabled` da view já faz.

### Validação da Etapa 7

**Runtime:** `node tools/test-verbos-runtime.js` → os três casos verdes, e os 45 casos de verbos freestyle do `ctx-copilot` preservados.

---

## ETAPA 8 — As mutações da onda (Complexidade: Média)

Uma por item, sobre cópia com backup independente, com a linha de base verde exigida e `maxBuffer` de 64 MB. Cada mutação é a que o item da §4.2 nomeia, e tem de derrubar **exatamente** o caso nomeado. As três travas do instrumento (Diretiva 11) valem: casar o id por palavra, restaurar o código antigo inteiro, converter a âncora para CRLF.

### Validação da Etapa 8

**Runtime (obrigatória):** tabela preenchida com a saída real em `.../onda3-5-mutacoes.txt`. Mutação que não derrubar o caso nomeado é **finding crítico**.

---

## ETAPA 9 — Rebuild do artefato servido (Complexidade: Baixa)

**Arquivos:** `apps/*/dist/` (gerado).

O app roda do `dist/`. **Depois** da bateria de mutação — que reescreve os arquivos e move o `mtime` —, rebuild e conferência:

```bash
npm run build            # tools/check-mbt.js barra o mbt que não builda neste caminho
node tools/check-dist.js # cadeia webapp/ → dist/ → .mtar em ordem
```

Nenhuma conclusão sobre comportamento em tela vale antes deste passo (risco R9 do PLAN).

---

## ETAPA 10 — Validação consolidada (Complexidade: Baixa)

**Runtime (obrigatória):**

- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0`, com `check:ws`, `check:deps`, `check:apps` e `check:front` inteiros; gravado no anexo.
- [ ] `node tools/test-verbos-runtime.js` → `= <N> caso(s).` com N ≥ 189 + os casos novos, e `OK — nenhum caso falhou.`
- [ ] `( cd ../mav-context-engine && NO_COLOR=1 npm test )` → `0 fail`; `npm run lint` e `npm run lint:docs` em `exit=0`. **Esta onda não toca o backend** — a bateria roda para provar que não toca.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios no anexo.

---

## ETAPA 11 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 11.0 Inventário de `PENDENTE-CONSUMIDOR` (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" ../mav-context-engine/db/ ../mav-context-engine/srv/ ../mav-context-engine/mtx/ apps/ tools/` → cada hit com a frente dona; os de 2026-09-12 são da **onda 5**.
- [ ] Chave de i18n nova sem consumidor, ou id de controle sem uso: consumido, ou comentado com marcador e frente, ou apagado. `node tools/check-i18n.js` e `node tools/check-dist.js` cobram os órfãos.

### 11.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista.

### 11.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 8 vira DT com comando, output esperado e gatilho, nos dois registries no mesmo ato.
- [ ] O ramo 3 da ETAPA 5 (porta do piso inalcançável) vira `DT-CTX-PISO-CADENCIA-SEM-PORTA-01` nos dois registries, com a pergunta externa e o custo das saídas.
- [ ] Item cujo efeito só se observe em navegador entra como `DT-VALIDATION-RUNTIME-PENDING-<NN>`, com os passos exatos da sessão de tela — nunca "smoke pendente".

### 11.3 Marco na RESOLVIDA

- [ ] Nova seção `## §46 — Ajustes da revisão, onda 3.5: ctx-onboarding e ctx-copilot (…_COMPORTAMENTO_SHELL_ASSISTENTE)` (ou a próxima livre), com o que entrou, os vereditos verbatim, a tabela de mutações e o que fica para 3.6. Acrescentar a linha ao **índice**.

### 11.4 Irmão registrado no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → acrescentar `3.5 (COMPORTAMENTO_SHELL_ASSISTENTE, AAAA-MM-DD)`.
- [ ] Com as três portas atravessadas: mover este PROMPT para `docs/work/done/`.
- [ ] Reescrever os links relativos **no arquivo já movido**: o par da revisão passa a ser irmão; o PLAN sobe um nível; processo e normas ganham um nível; anexos idem. Conferir com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SHELL_ASSISTENTE.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index`; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SHELL_ASSISTENTE" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 11

- [ ] `ls docs/work/done/PROMPT_…_COMPORTAMENTO_SHELL_ASSISTENTE.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `3.5 (COMPORTAMENTO_SHELL_ASSISTENTE`.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, ancorando por símbolo nos dois apps | Baixa | somente leitura |
| 1 | As 15 sondas nascem antes, na bancada do shell | Alta | `tools/test-verbos-runtime.js` |
| 2 | O que a tela afirma sobre a varredura (S10, S15, S17, S20) | Alta | `Wizard.controller.js`, `service/Api.js`, i18n |
| 3 | O caminho da retomada (S11, S14, S19) | Alta | controller, view, i18n |
| 4 | Decisão tomada sem o dado (S13, S16) | Alta | controller, `model/models.js`, `apps/shared/user-scopes.js` |
| 5 | O piso da cadência vem do plano (S12) | Média | view, controller, i18n |
| 6 | Restauração dentro do envelope e o campo que responde (S18, S21) | Média | controller, fragmento, i18n |
| 7 | `ctx-copilot`: o turno pertence à conversa (S31, S32, S33) | Alta | `Copilot.controller.js`, view |
| 8 | As 15 mutações, uma por vez | Média | somente execução + anexo |
| 9 | Rebuild do artefato servido, **depois** da bateria | Baixa | `apps/*/dist/` |
| 10 | Validação consolidada: as duas bancadas, os dois lints, CSN | Baixa | somente execução + anexo |
| 11 | Inventário de marcadores, marco na RESOLVIDA, irmão no PLAN, arquivamento | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 11. A ETAPA 1 é pré-requisito de todas; 2 a 7 são independentes entre si; a 9 vem depois da 8.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 1 | Média | A sonda do S15 afirmava sobre a URL inteira e `createdAt` já aparecia no `$select`: ela passaria com a leitura sem janela nenhuma | Caso verde pelo nome de uma coluna | Asserção passou a ler só o `$filter` e a exigir `createdAt ge` |
| F2 | 1 | Média | A sonda do S13 lia `amb.reg.campos`, que **não existia** na bancada do Wizard; e o `fieldError` do controller derrubaria o caso pelo dublê estrito | Caso que nunca acusaria | A bancada ganhou `campos`, `fieldError` e `fieldOk`; a asserção passou a medir a ESCRITA (`Api.create`) |
| F3 | 1 | Média | A sonda do S32 chamava `_loadTranscript` com o estado já montado; o defeito mora no caminho em que `onSelectConversation` reseta o `/chat` **antes** de ler | Caso verde medindo outro caminho | Passou pelo verbo real, e ganhou a asserção sobre a expressão da view |
| F4 | 1 | **Alta** | Dois casos PENDURARAM a bancada: o do S31 esperava a promessa do turno `EM_VOO`, e o do S13 esperava a que só resolve quando a confirmação fecha (o dublê de `MessageBox.warning` não chama `onClose`) | Suíte sem fim, sem linha de resumo, exit 0 | Os dois passaram a invocar sem esperar (molde do CP11) |
| F5 | 2 | Média | A correção do S20 deixa o laço ARMADO (é o que ela faz: volta a esperar), e o timer de 5 s segurava o processo da bancada por todo o orçamento | `npm run lint` sem terminar | O caso desarma o laço depois de medir |
| F6 | 3 | Baixa | `/sourceAdopted` era calculado só por `_recompute`, e o rodapé saía errado quando o verbo era chamado direto | Texto por caminho dependente de ordem de chamada | `_createSourceAndAdvance` recalcula antes de abrir o envelope |
| F7 | 6 | Baixa | O id do campo do endereço é `targetAddress`, não `inpTargetAddress` como a §4.2 do PLAN supunha | `fieldError` marcaria um controle inexistente | Id conferido na view e corrigido |
| F8 | 8 | Média | A mutação do S10 não derrubava o caso: ele exercita a REJEIÇÃO da contagem, e a mutação mexia no ramo da ausência de `@odata.count` — duas guardas, um caso | Item sem discriminador | Nasceu `TC-AJ-SHA-10b` (a porta real, com `fetch` do caso) e a segunda mutação `M1b` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma. As 16 mutações derrubaram o caso nomeado, e a ETAPA 5 fechou pelo ramo 2: a porta do piso existe (`listTenantParameters`, TenantAdmin) e é consumida com fallback honesto — `DT-CTX-PISO-CADENCIA-SEM-PORTA-01` não chegou a ser necessária | — | — |
