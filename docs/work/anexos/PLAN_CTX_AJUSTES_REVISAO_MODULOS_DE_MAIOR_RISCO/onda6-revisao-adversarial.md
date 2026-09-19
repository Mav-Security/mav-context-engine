# Onda 6 — revisão adversarial e fecho consolidado

Revisão executada pelo agente atual sobre sede única, call sites, contratos, concorrência e poder discriminador das provas da onda 6.

## Perímetro e método

A revisão seguiu a skill `revisor-adversarial` do projeto no agente atual, sem reusar os vereditos da implementação como prova. Foram relidos os mecanismos de N6, N7, N11, N15, N16, N17 e N19; as demais normas foram tratadas como itens de sede documental. As 72 declarações foram reancoradas pelos conferidores das etapas 7–9.

Não houve delegação: a revisão independente por subagente não estava disponível/autorizada nesta execução. O agente atual repetiu as buscas e os executáveis exigidos pela skill.

## Tabela de achados

| # | Severidade | Categoria | `arquivo:linha` | Defeito | Cenário concreto de falha | Evidência (comando + resultado) |
|---|---|---|---|---|---|---|

Nenhum cenário concreto sustentou um achado. Não foi criada dívida técnica e não apareceu contrato divergente novo.

## Veredito por mecanismo declarado fechado

| Gap | Veredito | Guarda/sede | Call site de produção | Teste discriminador |
|---|---|---|---|---|
| N6 — leitor inteiro positivo | **FECHADO** | `srv/lib/destinations.js:64` | `srv/service.js:188` e `srv/lib/extract/exporter.js:79`, além dos consumidores já existentes | `test/lib/test-norma-helpers.js:38`; M-N6-1 sai 1 e o controle restaurado sai 0 |
| N7 — extração de JSON | **FECHADO** | `srv/lib/ai/json-response.js:4` | `srv/ai-service.js:547` e `srv/lib/ai/analysis-planner.js:371` | `test/lib/test-norma-helpers.js:80`; M-N7-1 sai 1 e o controle restaurado sai 0 |
| N11 — erro compartilhado | **FECHADO** | `apps/shared/api-error.js:90` | `apps/shared/base-controller-core.js:416-417` e call sites diretos medidos pelo lint do shell | `tools/test-api-error.js:192`; M-N11-1/2/3 saem 1 e os controles restaurados saem 0 |
| N15 — helper de app único | **FECHADO** | `apps/ctx-sources/webapp/ext/lib/list-helpers.js:52` | `SourcesListExt.js:99` e `SystemsListExt.js:135` | `tools/check-shared.js:377-381`; M-N15-1 sai 1 e o controle restaurado sai 0 |
| N17 — toast compartilhado | **FECHADO** | `apps/shared/api-error.js:146` | `apps/shared/base-controller-core.js:143-144` e call sites diretos medidos pelo lint do shell | `tools/test-api-error.js:202`; M-N17-1 sai 1 e o controle restaurado sai 0 |
| N19 — moldura compartilhada | **FECHADO** | `apps/shared/fragments/ShellHeader.fragment.xml` e `UserMenu.fragment.xml` | referências dos nove apps medidas por `tools/check-shared.js:226-246` | `tools/check-shared.js:386-387`; M-N19-1 sai 1 e o controle restaurado sai 0 |

N16 permaneceu no contrato documental aprovado: ocupado da página por binding no modelo da view ou por `setBusy` do controle; `Core.setBusy` ocupa a view. A [decisão N16](onda6-n16-ajuste-proposto.md) e a [prova de binding/controle](onda6-n16-busy-prova.json) continuam coerentes; a revisão não encontrou um terceiro alcance implícito.

## Quatro frentes da caça

### Call site ausente

`rg -n "readPositiveIntEnv|extrairJson" srv` e `rg -n "ApiError\.(handle|ok)|Core\.(fail|toast)|recarregar|ShellHeader" apps tools` localizaram definição e uso real fora de testes. `node test/lib/test-norma-helpers.js`, `node tools/test-api-error.js` e `node tools/check-shared.js` terminaram em 0. Nenhum helper consolidado ficou inerte.

### Hang assíncrono

Os mecanismos novos da onda são leitura síncrona de configuração/JSON e delegação síncrona de apresentação. N15 moveu `recarregar` sem criar timer, listener, lock ou espera externa. A busca por `setInterval`, `setTimeout`, `Promise.race`, `SIGTERM`, `shutdown` e `close(` nos arquivos tocados pelos mecanismos não revelou caminho assíncrono novo sem desfecho. O callback de conflito de N11 só roda no `onClose` e o caso `TC-N11-CONFLICT` prova uma chamada depois do fechamento.

### Starvation e corrida

Nenhuma consolidação cria scheduler, fila, claim, lease ou escritor concorrente. N6 preserva leitura por chamada dos knobs; N7 preserva os dois vereditos anteriores; N11/N17 apenas delegam ao mesmo módulo compartilhado. Não existe par de periodicidades novo para montar tabela de corrida.

### Contrato violado

O corpo de `extrairJson` foi comparado com a implementação anterior de `analysis-planner.js`, e `parseRespostaChat` manteve sua camada adicional de `answer`, `anchorIds`, `followUps` e degradação. O teste direto executou 19 casos, 0 falhas. O teste do shell conferiu as classes HTTP, mensagem do servidor, detalhes, tradutor do Core, callback 409 e toast; 0 falhas. `check-shared` mediu nove apps, 21 arquivos comuns e 28 métodos do core, sem cópia divergente.

## Declarações, mutações e rosters

- `onda6-etapa7-conferir.cjs`: 35 IDs backend e 84 âncoras.
- `onda6-etapa8-conferir.cjs`: 31 IDs shell e 76 âncoras.
- `onda6-etapa9-conferir.cjs`: 6 registros e 24 âncoras; total 72/72.
- [Roster de execução](onda6-roster-execucao.md): dez mutações recusadas com exit 1 e dez controles restaurados com exit 0.
- [Comparação de conjuntos](onda6-etapa11-rosters.json): correções 94/94, guardas 62/62, normas 20/20, declarações 72/72 e fronteira 54/54. A referência A34 na seção de guardas é contextual e não entra no conjunto de 62.

Os registries atuais têm 62 entradas canônicas, cada uma em uma única view: 59 pendentes e 3 represadas. A fronteira da revisão continua composta por 15 achados em DTs novas e 39 achados que redimensionam 23 DTs preexistentes; as quatro DTs adicionais da §26 foram criadas e registradas por ondas anteriores, fora do conjunto original de 54.

## Fecho executável

- Backend: [testes finais](onda6-final-backend-test.txt) com 70 suítes, 69 PASS, 0 FAIL e 1 SKIP opt-in (`AI_E2E=1` + `AICORE_KEY`); exit 0.
- Backend: [lint final](onda6-final-backend-lint.txt) com `lint:guardas` completo; exit 0.
- Backend: [lint documental final](onda6-final-backend-lint-docs.txt); exit 0.
- Shell: [lint final](onda6-final-shell-lint.txt), incluindo `check:ws`, `check:deps`, `check:apps`, `check:front`, dist 9/9 e pacote MTAR; exit 0.
- Shell: [runtime de verbos](onda6-final-shell-verbos.txt), 236 casos e nenhuma falha; exit 0.
- Sede normativa: `node scripts/lint-regra-uma-sede.js` mediu 1.089 regras em 48 documentos, sem duplicação.
- Modelo: [prova final do CSN](onda6-final-csn-prova.json) com 83.203 bytes e SHA-256 `752870cb15cc08ead045896fd57b63bbb0bab6668a566a05c838d418ef15761f`, idêntico byte a byte à partida da onda 0.

## Veredito

As quatro frentes ficaram sem achado admissível. Os mecanismos têm sede, consumidor e teste que morde; as declarações apontam para o estado atual; os conjuntos fecham sem diferenças; as baterias finais estão verdes. A etapa 11 pode ser concluída sem nova dívida técnica.
