# Roteiro — sessão de tela de 2026-09-10

Uma sessão de navegador fecha três dívidas e arquiva três pares. O que cada parte prova:

| Parte | Dívida | Par que ela destrava |
|---|---|---|
| A0 | DT-CTX-SHELL-ROLAGEM-VERTICAL-01 *(fechada em 2026-09-10 — [RESOLVIDA §35](../../done/DIVIDA_TECNICA_RESOLVIDA.md))* | nenhum; é a barra de rolagem corrigida em 2026-09-09 |
| A1–A7 | DT-VALIDATION-RUNTIME-PENDING-12 *(fechada em 2026-09-10 — [RESOLVIDA §36](../../done/DIVIDA_TECNICA_RESOLVIDA.md))* | [PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO](../../done/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md) e [PLAN_CTX_COPILOT_BIFURCAR_CONVERSA](../../done/PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md) |
| B1–B8 | [DT-VALIDATION-RUNTIME-PENDING-13](../../done/DIVIDA_TECNICA_RESOLVIDA.md#52--afinidade-de-conector-por-regra-e-dry-run-contextual-prompt_ctx_afinidade_conector_por_regra) | [PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA](../../done/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md) |

**Resultado da parte A (2026-09-10).** O operador aprovou A0, A1, A2, A3, A4 e A7, e a fase `depois` da sonda aprovou E4b, E4c, E5a', E5b', E9a e E9b. As duas dívidas da parte A fecharam e os dois pares do copiloto foram para `done/`. O A6 não foi feito: o proxy do E7 reprovou por tamanho de resposta, e o operador adiou o modo estrito para o gate final ([DT-CTX-AI-TITULO-LATENCIA-AB-01](../../../debt/DIVIDAS_REPRESADAS.md), represada). **A parte B continua aberta** e é o que resta deste roteiro: ela fecha a DT-VALIDATION-RUNTIME-PENDING-13 e arquiva o par da afinidade.

**Estado antes da sessão (2026-09-10, 06:05 UTC).** Os dois MTAs estão no DEV com a **bifurcação** (backend 05:57Z, shell 06:05Z, `Process finished` nos dois). O droplet do backend carrega `prepareBranch`, as colunas `branchOf_ID`/`branchContext`, os prompts `chat-branch.v1` e `chat-scoped.v2`; o do shell serve o botão Bifurcar, o cartão herdado e os seletores na barra de envio. A sonda `scripts/probe-copilot-titulo-runtime.js` rodou na fase `antes` às 06:01:45Z, depois do deploy do backend, e fotografou a linha de base: `copilot.branch` com **0** chamadas, `copilot.title` com **1** (a conversa "Sistemas configurados", que você criou pelo link antigo às 04:57Z, nasceu com título gerado — o elo 5 já respondeu uma vez), **14** conversas, grupo de controle de **13** primeiros turnos anteriores ao título (mediana 4.135 ms, máximo 7.047 ms). A flag `AI_CHAT_TITLE_GENERATED` está ausente no DEV, isto é, **ligada**; `AI_CHAT_BRANCH_SUMMARY_GENERATED` também ausente, isto é, resumo **gerado pelo modelo**.

**O cache do navegador engana nesta sessão.** O `Component-preload.js` do `ctx-copilot` e o `base.css` compartilhado mudaram; antes do A0 e do A1, **Ctrl+F5** na tela do copiloto (e nas outras quatro do A0). Se a barra de envio não mostrar Sistema, Fonte de dados e Bifurcar, é o preload velho, não a entrega.

**Onde.** Superfície standalone: `https://mav-ctx-shell.cfapps.us10-001.hana.ondemand.com/ctx-copilot/` e `/ctx-rules/` (a rota do assinante, `https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com/`, é a mesma moldura). Superfície Work Zone: o tile no site do assinante, `https://customer-consumer-subaccount.launchpad.cfapps.us10.hana.ondemand.com`. Desktop, densidade cozy, tema `sap_horizon`, que foi como a rolagem foi medida.

**Como reportar.** Uma linha por item, `ok` ou o que viu de diferente. Uuids só se você editar o texto da pergunta no passo A3, porque a sonda infere as conversas quando a pergunta viaja intacta.

---

## A0 — a rolagem do shell (cinco apps)

Nos cinco apps freestyle, `ctx-admin`, `ctx-copilot`, `ctx-matrices`, `ctx-notify` e `ctx-rules`, com a tela aberta e sem nada selecionado, cole no console do navegador:

```js
(() => { const d = document.documentElement; return { viewport: innerHeight, documento: d.scrollHeight, excesso: d.scrollHeight - innerHeight }; })()
```

- [x] `excesso: 0` nos cinco. Antes da correção era 52, exatamente a altura do ShellBar. Recarregue com Ctrl+F5 antes de medir: o CSS compartilhado não viaja no preload do app e o navegador o guarda. A primeira medição de 2026-09-10 deu 52 com a regra carregada, e a correção foi refeita com `!important` no mesmo dia.
- [x] Nada ficou **por baixo** do cabeçalho: a primeira linha de conteúdo de cada app aparece inteira. É o modo falho do conserto errado, e por isso se olha.

Os quatro apps Fiori Elements (`launchpad`, `onboarding`, `runs`, `sources`) não têm o defeito por construção; não precisam de medição.

## A — o copiloto: elos 1, 2, 3 e 6, e o elo 7 estrito

A tela mudou nesta entrega: o cabeçalho da conversa ficou só com título, subtítulo do ambiente, Desempenho e Ajuda; os seletores **Sistema** e **Fonte de dados** desceram para a **barra de envio**, ao lado de Enviar, junto do botão **Bifurcar conversa**. A faixa e o link "Perguntar isto em outro ambiente" não existem mais.

### A1 · elo 1 — o botão Bifurcar só liga onde há turno

- [x] Abrir, pela lista, a conversa **"me informe quais sistemas existem configurados"** (6 turnos, ambiente inteiro). Na barra de envio, o botão **Bifurcar conversa** está habilitado, e os seletores Sistema e Fonte de dados estão desabilitados, com a dica de que o ambiente desta conversa é fixo.
- [x] Clicar em **+** (conversa nova) **sem digitar nada**: o botão Bifurcar fica desabilitado, porque não há turno do usuário. Voltar à conversa anterior.

### A2 · elo 2 — bifurcar traz o contexto, a pergunta e o ambiente

- [x] Clicar em **Bifurcar conversa**. A tela vira conversa nova com o cartão **"Contexto herdado da conversa «me informe quais sistemas existem configurados»"** no topo, com o resumo e a nota de que é resumo gerado por IA (ou trecho literal, se a geração falhou). O resumo fala do que a conversa investigava, do que as respostas afirmaram e do que ficou em aberto.
- [x] O **rascunho = a última pergunta** daquela conversa, em texto cru: sem `&lt;`, sem `<br>`.
- [x] Os seletores Sistema e Fonte de dados estão **habilitados**, com o ambiente da origem (inteiro, nenhum eixo escolhido). O foco está no seletor de **Sistema**.
- [x] Na aba Rede: um `POST …/odata/v4/ai/prepareBranch` com `{ "conversation": "<id da origem>" }`, cuja resposta traz `summary` (o texto do cartão), `sourceTitle`, `scope` e `generated`.

### A3 · elo 3 — o envio sai como conversa nova, com escopo, origem e contexto

**Não edite o texto da pergunta.** Só troque o ambiente.

- [x] No seletor de **Sistema**, escolher qualquer sistema. Enviar.
- [x] O `POST …/odata/v4/ai/chat` tem no corpo `scope.system` com o sistema escolhido, `branchOf` com o id da origem e `branchContext` **igual ao texto do cartão**, e **não** tem `conversation`.
- [x] A resposta traz `title` preenchido e **diferente da pergunta**, e `conversationId`. A resposta do copiloto sabe do que a conversa de origem falava.

### A4 · elo 6, primeira metade — o título gerado aparece, e o cartão fica

- [x] O cabeçalho da conversa e a lista mostram o **título gerado** (curto, até 60 caracteres, sem aspas). O cartão herdado continua no topo. **Não renomear ainda**: o renomear é o A7, depois da sonda, senão ela mediria o nome que você deu.
- [x] Abrir outra conversa pela lista e voltar à bifurcada: o cartão herdado reaparece.

**Aqui você me avisa.** Eu rodo a fase `depois` da sonda: E4 (nova com título gerado e outro escopo; anterior intacta), E5 (a linha rica `copilot.title` cresceu 1, e o custo do título está no trace do turno), E7 pelo proxy (a latência do 1º turno cabe na distribuição dos anteriores) e E9 (a nova aponta para a origem e carrega o texto herdado; a linha rica `copilot.branch` no extrato).

### A6 · elo 7 estrito — a mesma pergunta com a geração desligada *(adiado para o gate final — DT-CTX-AI-TITULO-LATENCIA-AB-01)*

O proxy é sinal, não prova. A versão estrita compara a MESMA pergunta com e sem geração de título.

1. Eu desligo a flag e reinicio o serviço, cerca de dois minutos: `cf set-env mav-ctx-srv AI_CHAT_TITLE_GENERATED false` e `cf restart mav-ctx-srv`. Eu aviso quando voltar.
2. - [ ] Você: **+**, escolher o **mesmo sistema** do A3, colar a **mesma pergunta**, enviar. Pelo **+**, não por Bifurcar: o controle precisa ser um 1º turno sem contexto herdado e sem título gerado, para a comparação medir só o título. O título desta conversa será a própria pergunta, o fallback: é o esperado.
3. Eu rodo a sonda de novo. Ela infere o controle (a conversa criada depois da nova, com a mesma 1ª pergunta) e compara os dois `durationMs`. Depois eu religo a flag (`cf unset-env` e `cf restart`).

### A7 · elo 6, segunda metade — renomear continua sobrescrevendo

- [x] Na conversa nova, **⋮ → Renomear**, dar um nome qualquer. O cabeçalho e a lista mostram o nome novo.

## B — as regras: a Fonte de dados, e o que a revisão acrescentou

Fontes do tenant DEV, medidas às 02:08 UTC de 2026-09-10: `Central_Audit_Log_Service` (AUDITLOG, ligada), `CFEvents_CTX_Provider` (CF_EVENTS, desligada) e `IAS_Audit_Log_Service` (ligada, **sem tipo** na coluna: o tipo só é gravado na primeira varredura bem-sucedida, e o leitor de IAS é planejado). Isso decide o que a tela pode afirmar, e o B5 explica.

### B1 · criar com fonte, e o "Qualquer fonte" escrito no campo

- [ ] Na lista de regras, a coluna **Fonte** existe.
- [ ] **Nova regra**: o campo **Fonte de dados** abre mostrando **"Qualquer fonte"** escrito, não em branco. Era o item que nunca aparecia selecionado.
- [ ] Escolher **AUDITLOG** na lista (o texto traz o nome da fonte; os tipos com "leitor planejado" também aparecem). Nome `AFN tela — 2026-09-10`, campo `eventType`, operador `EQ`, valor `user.created`, criticidade Média. Criar.

### B2 · ler

- [ ] Abrir a regra criada: o campo mostra AUDITLOG. Voltar à lista: a coluna Fonte mostra AUDITLOG.
- [ ] **Publicar** a regra (o botão da tela).

### B3 · cancelar não deixa o campo em branco

- [ ] Editar, trocar a fonte para "Qualquer fonte", **Cancelar**: o campo volta a mostrar AUDITLOG escrito, não vazio.

### B4 · trocar só a fonte acende a tarja

- [ ] Editar, trocar a fonte para **IAS_AUDITLOG** (o item traz "leitor planejado" no texto) e **nada mais**. Salvar.
- [ ] Aparece a tarja **"Esta regra tem alterações que ainda não foram publicadas…"**. Antes, trocar só a fonte não acendia nada.
- [ ] Na aba Rede, `GET …/odata/v4/main/Rules(<id>)` devolve `"connectorType":"IAS_AUDITLOG"`.

### B5 · o que a tela afirma sobre a fonte do tipo (a correção F19, com o dado real do DEV)

Precisa de uma matriz publicada e ativa com a regra. Se faltar tempo, B1–B4 e B6–B8 já fecham a PENDING-13 original e a tarja; este item fica aberto e eu o registro.

- [ ] Em `ctx-matrices`: criar a matriz `AFN tela — matriz`, vincular a regra, publicar, ativar.
- [ ] Em `ctx-rules`, abrir a regra: a versão **publicada** ainda diz AUDITLOG, que tem fonte ligada, então a linha da matriz diz **"Avaliando"** e o resumo fica verde, **com** a tarja de alterações não publicadas acesa (a linha diz IAS_AUDITLOG). A tela fala do que roda, não do que foi salvo.
- [ ] **Publicar** a regra (vira v2 com IAS_AUDITLOG): a linha da matriz passa a **"Usando versão anterior"**, porque a matriz congelou a v1.
- [ ] Em `ctx-matrices`, **republicar** a matriz. De volta à regra: a linha diz **"Fonte deste tipo: desconhecida"**, neutra e sem cor, com a dica nomeando IAS_AUDITLOG; o resumo mostra o **"?"** de "não sei", com a explicação de que nenhuma fonte configurada é desse tipo, mas há uma cujo tipo só a primeira varredura grava. Na lista, a coluna Avaliação mostra o mesmo "não sei" com a dica. É a terceira resposta da tela: com a fonte de IAS sem tipo, "sem fonte deste tipo" não é afirmável para tipo nenhum neste tenant, e "Avaliando" seria deduzir o que a varredura ainda vai dizer.
- [ ] Editar, voltar para **"Qualquer fonte"**, salvar, publicar a regra, republicar a matriz: a linha volta a **"Avaliando"** em verde.

O estado **"Sem fonte deste tipo"** não é alcançável no DEV enquanto `IAS_Audit_Log_Service` estiver sem tipo; a prova dele é TC-RUL-AFN-3 e o caso (b) de TC-RUL-AFN-4. E uma regra marcada **CF_EVENTS** mostra "Avaliando" porque existe fonte desse tipo, ainda que desligada: a tela olha o tipo, não o interruptor. Limitação registrada como `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01`.

### B6 · limpar de verdade

- [ ] Depois de salvar com "Qualquer fonte", `GET …/odata/v4/main/Rules(<id>)` devolve `"connectorType":null`. É a action que não limpa; quem limpa é o PATCH que a tela manda antes.

### B7 · regra de pack

- [ ] Abrir qualquer regra do pack `btp-auditlog-corpus`: o campo Fonte de dados está **visível e desabilitado**, com AUDITLOG.

### B8 · a superfície Work Zone

- [ ] Repetir o B2 pelo tile do launchpad do assinante.

Os objetos `AFN tela — …` podem ficar; eu os removo pela API quando você quiser.

---

## Para o agente — a fase `depois` da sonda *(rodada em 2026-09-10; resultado na RESOLVIDA §36)*

A linha de base que a fase `antes` imprimiu às 06:01:45Z de 2026-09-10, **depois** do deploy da bifurcação (fica também em `/tmp/probe-titulo-baseline.json` no droplet, até o próximo `cf restart`). A de 01:59Z foi descartada: era de antes da entrega e o `cf deploy` reiniciou o droplet.

```text
PROBE_BASELINE_B64=eyJhdCI6IjIwMjYtMDktMTBUMDY6MDE6NDUuMTc2WiIsImNvbnZlcnNhcyI6MTQsImNvbnRhZG9yZXMiOnsiY29waWxvdC5wbGFuIjp7ImNhbGxzIjozNiwicHJvbXB0VG9rZW5zIjo2OTU3OSwiY29tcGxldGlvblRva2VucyI6MzUwfSwiY29waWxvdC5jaGF0Ijp7ImNhbGxzIjozNiwicHJvbXB0VG9rZW5zIjo4MzA0NCwiY29tcGxldGlvblRva2VucyI6NTg1NH0sImNvcGlsb3QudGl0bGUiOnsiY2FsbHMiOjEsInByb21wdFRva2VucyI6MzI5LCJjb21wbGV0aW9uVG9rZW5zIjo1fSwiY29waWxvdC5icmFuY2giOnsiY2FsbHMiOjAsInByb21wdFRva2VucyI6MCwiY29tcGxldGlvblRva2VucyI6MH19LCJjb250cm9sZSI6W3siY29udiI6IjRjZDQyOGUxLTNkNmItNGI3Ny1hM2YzLTYzMTA1YmM4YmZkMCIsImR1cmF0aW9uTXMiOjQ3NzYsInByb21wdFRva2VucyI6NDM1MiwidmlzdGEiOiJpbnZlbnRvcnkifSx7ImNvbnYiOiJlZTBhNTJkNC04MDA3LTQ3MzktYjI5Yy0xMDMyM2E0Yzg5NTYiLCJkdXJhdGlvbk1zIjozOTM1LCJwcm9tcHRUb2tlbnMiOjQzMDEsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiJjMGRhM2QyMy0zZDcxLTQzNTMtYjViMC1lYmJlZjA0MTI5ZjgiLCJkdXJhdGlvbk1zIjozNjc4LCJwcm9tcHRUb2tlbnMiOjQyMzcsInZpc3RhIjoiaW52ZW50b3J5In0seyJjb252IjoiZDNmNjRmZmQtMGExMS00ZmY3LTgxNzktMzc0YmExNGUxMDVkIiwiZHVyYXRpb25NcyI6MjUyNiwicHJvbXB0VG9rZW5zIjo0MjQxLCJ2aXN0YSI6ImludmVudG9yeSJ9LHsiY29udiI6IjNkMDdiYWRiLTIwMTItNGI3OC05Nzk4LWFkNTQzODM0ZDE5YyIsImR1cmF0aW9uTXMiOjQzMjgsInByb21wdFRva2VucyI6NDM4MywidmlzdGEiOiJpbnZlbnRvcnkifSx7ImNvbnYiOiI4OTFhZjU0Zi03MDJmLTRiNzAtODc5Mi0xMzRmMzM2YTk0MTMiLCJkdXJhdGlvbk1zIjoyNzkxLCJwcm9tcHRUb2tlbnMiOjQwODYsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiIwMTRkZWEwNS0yODgyLTQxYTYtYmYxNS02MGVmYmM2NThlNWMiLCJkdXJhdGlvbk1zIjozMzc3LCJwcm9tcHRUb2tlbnMiOjQwODgsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiI4YTMzODEzOS0xNzcwLTQzYzEtOTAxMy1iYmVhMzgyMTBiODUiLCJkdXJhdGlvbk1zIjo2MjY5LCJwcm9tcHRUb2tlbnMiOjQwOTIsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiI3YmQ0OTAwZC0yYzE1LTRhYzYtYTQ3OC1lYzgxMzMyMzIxNjQiLCJkdXJhdGlvbk1zIjozMTczLCJwcm9tcHRUb2tlbnMiOjM2MTMsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiJiOTViMzBhZC0yMWQ5LTRjZWUtYjk0YS0zMmNkNGEwZjVkODIiLCJkdXJhdGlvbk1zIjo0MTM1LCJwcm9tcHRUb2tlbnMiOjQxMDgsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiIxYmMzYjA2Mi0wMDdmLTQwZWEtOGFlZC1hOTU0NzZiNWEwMWMiLCJkdXJhdGlvbk1zIjo2MzM5LCJwcm9tcHRUb2tlbnMiOjQxMDgsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiJiNWVkMjQ4NS00MDc1LTRlOWUtYTBlZS0yNzdiZWM4NzU0M2EiLCJkdXJhdGlvbk1zIjo2OTAwLCJwcm9tcHRUb2tlbnMiOjQyNjUsInZpc3RhIjoiZmluZGluZ3MifSx7ImNvbnYiOiI5M2U5ZmQxOS1jMzI0LTQ1MzUtYTdiNC0wNDBhZGM4NTQ4NGMiLCJkdXJhdGlvbk1zIjo3MDQ3LCJwcm9tcHRUb2tlbnMiOjQyMTIsInZpc3RhIjoiZmluZGluZ3MifV0sImRlcGxveUF0IjoiMjAyNi0wOS0xMFQwMTozMDowMC4wMDBaIn0=
```

```bash
TENANT=90ea880a-45db-4c36-a2c9-59634e2e9715
cat scripts/probe-copilot-titulo-runtime.js | cf ssh mav-ctx-srv -c \
  "cat > /tmp/probe-titulo.js && cd /home/vcap/app && \
   CDS_ENV=production NODE_ENV=production PROBE_TENANT=$TENANT PROBE_FASE=depois \
   PROBE_BASELINE_B64=<o valor acima> \
   /home/vcap/deps/0/bin/node /tmp/probe-titulo.js"
```

A sonda infere a nova, a anterior e o controle. Se a inferência não fechar, ela diz o que faltou; então `PROBE_CONV_NOVA`, `PROBE_CONV_ANTERIOR` e `PROBE_CONV_CONTROLE` recebem os uuids (da resposta do `POST …/ai/chat`, campo `conversationId`).
