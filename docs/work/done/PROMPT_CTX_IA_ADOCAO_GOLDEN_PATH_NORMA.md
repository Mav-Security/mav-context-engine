# PROMPT — Adoção do golden path de IA, irmão 1 de 3: a norma, a guarda e as fichas

**Ref:** [PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md](../PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md) §3.1–§3.4, §5, §8 (PROMPT irmão 1) e §10 — fonte da verdade das decisões; este PROMPT executa, não re-decide. Origem das cópias: o template em `../mav-cap-template/`, citado como `tpl:`, na entrada 1.8.0 de `tpl:docs/process/CHANGELOG.md` — **somente leitura** ([acordo de entrega §5](../../process/ACORDO_DE_ENTREGA.md)).
**Pré-requisito:** a entrega da organização do módulo ([done/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md](PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md)) no working tree, ainda sem commit — git é do operador; a ETAPA 0.1 confere a lista exata de arquivos alterados. Nenhum PROMPT irmão anterior.
**Resultado:** `npm run lint:ai` sai 0 com `3 ficha(s) conferida(s), 8 prompt(s) sob trava, inventário em dia`, dentro de `npm run lint:docs`; as três fichas existem em `Construção`; o registry tem sete operações, cada uma com `capability`, e `test/lib/test-ia-registry-fichas.js` prova a paridade com as fichas; o droplet do DEV serve a política nova — sete operações, o mesmo hash de prompts de antes —; `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`; `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01` fechada.

**Categoria:** SIMPLES — guardas, documentação, testes e a saída de uma operação do registry que nenhum código de produção chama. Nenhuma persistência, worker, máquina de estados, isolamento de tenant ou contrato entre serviços muda. Sem atalho de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — Guarda local no molde de `scripts/check-harness.js` (self-test antes de julgar, piso nomeado); suíte nova no molde de `test/lib/test-exemplo-unit.js` (Node puro, fecho `OK — N caso(s), nenhum falhou.`); invólucro de skill do Codex no molde de `.agents/skills/new-plan/SKILL.md`.
2. **Zero breaking changes** — Nenhum handler, prompt, modelo, parâmetro ou contexto muda. A única mudança de produto é a saída de `ai.ping`, que só testes e o E2E opcional chamam.
3. **Leitura antes de escrita** — Ler o trecho alvo no mesmo turno da edição. As linhas citadas foram medidas em 2026-10-07; o arquivo evolui.
4. **Validação de premissas externas** — Todo arquivo de origem, âncora local, hash e contagem citados são conferidos na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de framework nova. O único contrato de plataforma tocado é o E2E real com `copilot.title`, que usa a mesma porta (`orchestrate`) e o mesmo filtro de conteúdo que a produção já usa nessa operação.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Origem só leitura; cópia literal é cópia de bytes** — Arquivo marcado "cópia literal" entra com `cp` e é conferido por sha256 contra a origem (ETAPA 7); nunca redigitado. Arquivo marcado "cópia com adaptação" recebe só as adaptações do PLAN §3.3, cada uma listada nesta etapa.
9. **A régua não se ajusta** — Guarda, harness e testes copiados reprovando alguma coisa é finding ou parada; nunca edição da guarda, do harness ou do teste para passar, além das adaptações declaradas.
10. **Escrita em `.claude/`** — A ETAPA 5 grava skills e o agente revisor; a ferramenta pode pedir aprovação a cada arquivo. Um Write ou Edit por arquivo, e a linha de progresso avisa antes de começar.
11. **Voz do que é** — Texto novo ou reescrito em documento vivo não narra estado anterior (invariantes 12 e 12b do `AGENTS.md`).
12. **Credencial só em variável** — A chave do AI Core do E2E entra por `cf service-key` dentro do mesmo comando, em variável de ambiente; nunca em arquivo, log ou linha repetida.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O CTX não tem nada da 1.8.0: nem norma de capacidades de IA, nem fichas, nem trava de prompts, nem harness de avaliação, e o registry tem uma operação de diagnóstico sem ficha possível. Este irmão traz a norma e a guarda e as faz valer já: as três fichas nascem em `Construção`, o degrau que as capacidades cumprem hoje (PLAN §3.1), e a guarda entra na cadeia `lint:docs`. Nada do que o modelo recebe muda — o droplet serve hoje exatamente os prompts e a política do repositório, medido na derivação (ETAPA 0.5), e a trava congela esse texto.

A ordem segue as dependências: as ferramentas de teste antes da norma que as cita (ETAPA 1); a norma, a guarda e as fichas juntas, porque a guarda julga as fichas e a sede aponta para a guarda (ETAPA 2); os guias que citam a sede depois dela (ETAPA 3); o registry depois das fichas com que ele fecha (ETAPA 4).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-10-07. Se a execução ocorrer depois de 2026-10-14, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Working tree esperado

```bash
git status --short
```

A saída lista exatamente estes 19 caminhos — a entrega da organização do módulo, o PLAN e este PROMPT —, em qualquer ordem:

```
 M AGENTS.md
 M docs/INDEX.md
 M docs/api/07_IA_Copiloto.md
 M docs/architecture/camada-de-ia.md
 M docs/debt/DIVIDAS_PENDENTES.md
 M docs/debt/DIVIDAS_REPRESADAS.md
 M docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md
 M docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md
 M srv/ai-service.cds
 M srv/ai-service.js
 M srv/lib/ai/analysis-planner.js
 M srv/lib/ai/context-builder-scoped.js
 M srv/lib/ai/orchestration.js
?? docs/features/07_Motor_de_IA_Embarcado.md
?? docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md
?? docs/work/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md
?? docs/work/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md
?? docs/work/done/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md
?? docs/work/done/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO.md
```

Caminho a mais em `srv/`, `db/`, `test/`, `scripts/` ou `docs/debt/`: **ABORTAR** — a base mudou desde a derivação.

### 0.2 Origem presente

- [ ] `grep -n "^## 1.8.0 (2026-09-30)" ../mav-cap-template/docs/process/CHANGELOG.md` → uma linha.
- [ ] `ls` destes arquivos de `../mav-cap-template/` → todos existem: `docs/standards/ai-capabilities.md`, `docs/ai/README.md`, `docs/process/templates/TEMPLATE_FICHA_IA.md`, `scripts/check-ai-capacidades.js`, `scripts/run-all-tests.js`, `test/evals/support/eval-harness.js`, `test/evals/support/esqueleto-eval-suite.js`, `test/evals/support/casos-exemplo.jsonl`, `test/lib/test-check-ai-capacidades.js`, `test/lib/test-eval-harness.js`, `test/lib/test-runner-only.js`, `.claude/skills/new-ai-capability/SKILL.md`, `.claude/skills/run-evals/SKILL.md`, `.claude/agents/revisor-adversarial.md`.
- [ ] sha256 de origem, os 12 primeiros caracteres (`sha256sum` em `../mav-cap-template/`): `docs/ai/README.md` `f970fb7028e5`; `TEMPLATE_FICHA_IA.md` `cecbf117660b`; `eval-harness.js` `472aedbe146f`; `esqueleto-eval-suite.js` `49a1b20220d6`; `casos-exemplo.jsonl` `d6ad75022c79`; `test-eval-harness.js` `8a0126aaf5a5`; `test-runner-only.js` `065896366f9d`. São as sete cópias literais.
- [ ] No template, as três suítes que vêm passam: `node test/lib/test-check-ai-capacidades.js` → `Resultado: 10 passed, 0 failed`; `node test/lib/test-eval-harness.js` → `Resultado: 20 passed, 0 failed`; `node test/lib/test-runner-only.js` → `Resultado: 22 passed, 0 failed` — com `git status --short` do template vazio antes e depois.

### 0.3 Alvos novos ainda inexistentes

- [ ] `ls docs/standards/ai-capabilities.md docs/ai scripts/check-ai-capacidades.js test/evals srv/ai/prompts/prompts.lock.json test/lib/test-ia-registry-fichas.js test/lib/test-runner-only.js` → todos inexistentes.
- [ ] `grep -n "lint:ai" package.json` → sem saída; `grep -n "^10c\." AGENTS.md` → sem saída; `ls .claude/skills/new-ai-capability .claude/skills/run-evals` → inexistentes.

### 0.4 Âncoras locais

- [ ] `grep -n "^const FECHO_RE" scripts/lib/contrato-suite.js` → `:25`, com as três formas `caso(s), nenhum falhou.`, `caso(s) falharam.` e `nenhum caso falhou.`; `node -e "console.log(require('./scripts/lib/contrato-suite.js').FECHO_RE.test('Resultado: 3 passed, 0 failed'))"` → `false`.
- [ ] `grep -n "// (a) fecho" scripts/check-harness.js` → uma linha, dentro de `verificar`; `grep -n "3 violações detectadas e 4 controles limpos" scripts/check-harness.js` → uma linha.
- [ ] `grep -n "^const PER_SUITE_TIMEOUT_MS = 180000;" scripts/run-all-tests.js` → `:33`; `grep -n "suíte completa" scripts/run-all-tests.js` → uma linha.
- [ ] `grep -n "'ai.ping': Object.freeze" srv/lib/ai/model-policy.js` → `:53`; `grep -n "não colide com 16" srv/lib/ai/model-policy.js` → uma linha (comentário do `copilot.branch`); `grep -n "nas seis operações" srv/lib/ai/model-policy.js` → uma linha (comentário da narrativa).
- [ ] `grep -n "ai.ping" test/lib/test-ai-fundacao.js` → as linhas `:174`, `:218`, `:236`, `:249`, `:276`, `:292`, `:306`; `grep -n "'INTERACTIVE'" test/lib/test-ai-fundacao.js` → `:218`, `:223`, `:236`, `:249`; `grep -n "ai.ping\|para o ping" test/integration/test-ai-e2e.js` → `:75` e `:81`.
- [ ] `grep -n "ai.ping" docs/api/07_IA_Copiloto.md docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md db/schema.cds docs/product/FICHA_TECNICA_IA.md` → `07_IA_Copiloto.md:294`, `RUNBOOK_DEV_HANA_FREE.md:640`, `schema.cds:987`, `FICHA_TECNICA_IA.md:21`; `grep -n "Oito operações hoje" docs/architecture/camada-de-ia.md` → `:59`.
- [ ] `grep -n "^10b\." AGENTS.md` → `:24`; `grep -n "^| Camada de IA" AGENTS.md` → `:40`; `grep -n "revisor-adversarial/SKILL.md" AGENTS.md` → a última linha da tabela do Codex.
- [ ] Guias: `grep -n "^## 5. Convenções transversais" docs/process/PLAN_GUIDE.md` → `:285`; `grep -n "seção 10 \*Contrato da frente\*" docs/process/PLAN_GUIDE.md` → `:421`; `grep -n "^### 5.5 " docs/process/PROMPT_GUIDE.md` → `:257`; `grep -n "^## 10. Contrato da frente" docs/process/templates/TEMPLATE_PLAN.md` → `:244`; `grep -n "^## ETAPA N — Validação consolidada" docs/process/templates/TEMPLATE_PROMPT.md` → `:170`; `grep -n "^### 5.3 Medição em ambiente vivo" docs/standards/testing.md` → `:123`; `grep -n "^## 8. Como registrar\|^## 9. Fontes normativas\|^### 7.8 " docs/standards/pitfalls.md` → `:580`, `:597`, `:574`.
- [ ] Dívida: `grep -n "DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01" docs/debt/*.md docs/api/07_IA_Copiloto.md` → `DIVIDAS_PENDENTES.md:26`, `DIVIDA_TECNICA_CONSOLIDADA.md:1091`, `07_IA_Copiloto.md:403` e `:436`; `grep -n "^\*\*Total: 88 DTs ativas\*\*" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:75`; `grep -n "83 + 0 + 3 = 86" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → uma linha (finding F1); `grep -n "^## §72 " docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → a última seção.

### 0.5 Runtime: o droplet serve o que o repositório tem

Os hashes da ficha técnica, calculados no repositório e no droplet, são iguais — medido na derivação:

```bash
cat > "$TEMP/fs-local.js" <<'EOF'
const { factsheet } = require(process.cwd() + '/srv/lib/ai/factsheet.js');
const f = factsheet();
console.log(JSON.stringify({ g: f.generatedFrom, ops: f.operations.length, prompts: f.prompts.map((p) => p.id + '.' + p.version + ':' + p.sha256.slice(0, 12)) }));
EOF
node "$TEMP/fs-local.js"
cf ssh mav-ctx-srv -c "cd /home/vcap/app && /home/vcap/deps/0/node/bin/node -e 'const {factsheet}=require(\"/home/vcap/app/srv/lib/ai/factsheet.js\"); const f=factsheet(); console.log(JSON.stringify({g:f.generatedFrom,ops:f.operations.length,prompts:f.prompts.map(p=>p.id+\".\"+p.version+\":\"+p.sha256.slice(0,12))}))'" < /dev/null
```

→ as duas linhas com `policyHash` `c722fd4fbfa91796…`, `promptsHash` `727e1c3e25115a79…`, `manifestHash` `1f809a4f2e6ebefe…`, `ops` 8 e os prompts `chat-branch.v1:33f10847428d`, `chat-scoped.v1:219586c51485`, `chat-scoped.v2:fdd3f5598f90`, `chat-title.v1:462cb08b95e9`, `explain-finding.v1:224257ce4861`, `narrative-compose.v1:1e30ff57499c`, `plan-analysis.v1:5e04cfe24f4f`, `plan-analysis.v2:92007fcf8f61`. Divergência entre as duas: **ABORTAR** — a trava congelaria um texto que não é o servido.

### 0.6 Linha de base das cadeias e acesso

- [ ] `npm test` → `81 suíte(s): 80 pass, 0 fail, 1 skip`, exit 0; o skip é `test/integration/test-ai-e2e.js`.
- [ ] `npm run lint` → exit 0, `64 problems (0 errors, 64 warnings)`; `[check-autoprova] 24 script(s)`.
- [ ] `npm run lint:docs` → exit 0.
- [ ] `cf target` → org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`. Sem login: parada do §10.2 só para as provas de runtime das ETAPAs 4 e 7.

**Runtime:** n/a (only static) — etapa de leitura e verificação; a sonda do 0.5 só lê.

---

## ETAPA 1 — Ferramentas: fecho, delegação, runner e harness de avaliação (Complexidade: Média)

**Arquivos:** `scripts/lib/contrato-suite.js`, `scripts/check-harness.js`, `scripts/run-all-tests.js`, `test/evals/support/eval-harness.js` (novo), `test/evals/support/esqueleto-eval-suite.js` (novo), `test/evals/support/casos-exemplo.jsonl` (novo), `test/lib/test-runner-only.js` (novo), `package.json`

### 1.1 O fecho do template é fecho

```js
// ANTES (scripts/lib/contrato-suite.js:25)
const FECHO_RE = /caso\(s\), nenhum falhou\.|caso\(s\) falharam\.|nenhum caso falhou\./;
// DEPOIS — a quarta forma vale para a saída impressa e para o fonte com `${…}`
const FECHO_RE = /caso\(s\), nenhum falhou\.|caso\(s\) falharam\.|nenhum caso falhou\.|Resultado: (?:\d+|\$\{[^}]+\}) passed, (?:\d+|\$\{[^}]+\}) failed/;
```

O comentário acima da constante passa a dizer "quatro formas", e o bloco *A LINHA DE FECHO* do cabeçalho acrescenta a forma `Resultado: <N> passed, <M> failed`, a do harness de avaliação e das guardas copiadas do template.

### 1.2 A suíte de avaliação delega o fecho ao harness

Em `scripts/check-harness.js`:

```js
// NOVO, ao lado de PISO_SUITES — o harness de avaliação, quando existe: a suíte que
// delega o fecho a ele herda o dele, e a guarda confere que ele o tem.
const HARNESS_DE_AVALIACAO = path.join('test', 'evals', 'support', 'eval-harness.js');
function lerHarness(raiz) {
  const abs = path.join(raiz, HARNESS_DE_AVALIACAO);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
}

// ANTES — function verificar(itens) {  …  // (a) fecho
//   if (!FECHO_RE.test(comTexto)) {
// DEPOIS
function verificar(itens, { harnessFecha = false } = {}) {
  // …
    // (a) fecho — próprio, ou delegado ao harness de avaliação que o imprime.
    // `require` vive numa string: procurar em `comTexto`, que as preserva.
    const delega = /require\([^)]*support\/eval-harness/.test(comTexto) && /\bavaliar\s*\(/.test(codigo);
    if (!FECHO_RE.test(comTexto) && !(delega && harnessFecha)) {
```

`main` calcula `const harness = lerHarness(ROOT); const harnessFecha = harness !== null && FECHO_RE.test(semComentarios(harness));` e chama `verificar(itens, { harnessFecha })`. O cabeçalho da regra (a) acrescenta: "ou delega ao harness de avaliação, `test/evals/support/eval-harness.js`, que contém o fecho".

O `selfTest` ganha três fixtures e roda com `verificar(corpus, { harnessFecha: true })`:

- controle `fixture/test-fecho-template.js` — `` console.log(`\nResultado: ${passed} passed, ${failed} failed`); `` → limpo;
- controle `fixture/test-eval-delega.js` — `const { avaliar } = require('./support/eval-harness'); avaliar({ capacidade: 'X' });` → limpo;
- positivo: a mesma fixture de delegação, em chamada separada com `{ harnessFecha: false }` → violação `fecho`.

A linha de OK do self-test passa a `10 fixtures, 4 violações detectadas e 6 controles limpos`.

### 1.3 Runner: `--only` e `TEST_SUITE_TIMEOUT_MS`

Em `scripts/run-all-tests.js`, os trechos de `tpl:scripts/run-all-tests.js`, preservando a decisão por fecho local (`FECHO_RE`, `semFecho`):

- o comentário de uso das linhas 24–27 da origem;
- as linhas 36–45 da origem no lugar de `const PER_SUITE_TIMEOUT_MS = 180000;` (`:33`) — `TIMEOUT_PADRAO_MS`, `TIMEOUT_MAXIMO_MS` e a leitura estrita de `TEST_SUITE_TIMEOUT_MS`;
- as linhas 51–58 da origem — leitura de `--only`;
- no `main`, as linhas 135–159 da origem: `todas`, o cabeçalho com o orçamento efetivo (`orçamento por suíte ${fmtMs(PER_SUITE_TIMEOUT_MS)}`), a recusa de `--only` sem valor, o filtro e a recusa de filtro que não casa nada, e o `header` com a contagem selecionada. O título fica `mav-context-engine — ${ONLY ? 'suítes selecionadas' : 'suíte completa'}`.

### 1.4 Cópias literais

```bash
mkdir -p test/evals/support
for f in test/evals/support/eval-harness.js test/evals/support/esqueleto-eval-suite.js test/evals/support/casos-exemplo.jsonl test/lib/test-runner-only.js; do cp "../mav-cap-template/$f" "$f"; done
```

### 1.5 Script

`package.json`, em `scripts`, depois de `test:coverage`: `"test:evals": "node scripts/run-all-tests.js --only test/evals/"`.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "Resultado: (?:" scripts/lib/contrato-suite.js` → 1
- [ ] `grep -c "HARNESS_DE_AVALIACAO" scripts/check-harness.js` → 2
- [ ] `grep -c "const ONLY = " scripts/run-all-tests.js` → 1
- [ ] `grep -c "TEST_SUITE_TIMEOUT_MS" scripts/run-all-tests.js` → 2
- [ ] `grep -c '"test:evals"' package.json` → 1
- [ ] `node --check` em `scripts/lib/contrato-suite.js`, `scripts/check-harness.js`, `scripts/run-all-tests.js`, `test/evals/support/eval-harness.js`, `test/lib/test-runner-only.js` → sem erro

**Runtime:**

*Prova de máquina:*
- [ ] `node scripts/check-harness.js` → `[check-harness] self-test OK — 10 fixtures, 4 violações detectadas e 6 controles limpos` e `OK — 82 suíte(s)`
- [ ] `node test/lib/test-runner-only.js` → `Resultado: 22 passed, 0 failed`, exit 0
- [ ] `node scripts/run-all-tests.js --only test/lib/test-exemplo-unit.js` → `Suítes selecionadas por --only "test/lib/test-exemplo-unit.js": 1 de 82` e `1 suíte(s): 1 pass, 0 fail, 0 skip`
- [ ] `npm run test:evals` → exit 1 com `Nenhuma suíte casa com --only "test/evals/"` — o estado certo até o PROMPT AVALIACAO criar as suítes

**Após concluir:** documentar findings.

---

## ETAPA 2 — A norma e a guarda: sede, fichas, trava e inventário (Complexidade: Alta)

**Arquivos:** `docs/standards/ai-capabilities.md`, `docs/ai/README.md`, `docs/ai/FICHA_EXPLICAR_ACHADO.md`, `docs/ai/FICHA_CONVERSA_DE_RECORTE.md`, `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md`, `docs/ai/INVENTARIO.md` (gerado), `docs/process/templates/TEMPLATE_FICHA_IA.md`, `scripts/check-ai-capacidades.js`, `test/lib/test-check-ai-capacidades.js`, `test/lib/test-eval-harness.js`, `srv/ai/prompts/prompts.lock.json` (gerado), `package.json`, `docs/INDEX.md` (gerado) — todos novos, menos os dois últimos

### 2.1 Cópias

```bash
mkdir -p docs/ai
for f in docs/standards/ai-capabilities.md docs/ai/README.md docs/process/templates/TEMPLATE_FICHA_IA.md scripts/check-ai-capacidades.js test/lib/test-check-ai-capacidades.js test/lib/test-eval-harness.js; do cp "../mav-cap-template/$f" "$f"; done
```

Literais: `docs/ai/README.md`, `TEMPLATE_FICHA_IA.md`, `test-eval-harness.js`. Com adaptação:

- `docs/standards/ai-capabilities.md` — as duas citações da revisão com agente que escreve, `pitfalls.md) §7.6` (linha 397 da origem) e `e §7.6 (revisor que escreve)` (linha 450), passam a `§7.8`, o número aqui.
- `test/lib/test-check-ai-capacidades.js` — no comentário da linha 5, `invariante 9` → `invariante 10c`.
- `scripts/check-ai-capacidades.js` — três adaptações:
  1. Cabeçalho (linha 5) e mensagem de reprovação (linha 663 da origem): `invariante 9` → `invariante 10c`.
  2. Piso nomeado, comparado na regra de camada sem ficha:

     ```js
     // NOVO, depois de NOME_TRAVA — piso da varredura (scripts/check-autoprova.js):
     // existindo camada de IA no código, ao menos esta quantidade de fichas é lida.
     const PISO_FICHAS_COM_CAMADA = 1;
     // ANTES (main)
     if (camadaPresente && !fichas.length) {
     // DEPOIS
     if (camadaPresente && fichas.length < PISO_FICHAS_COM_CAMADA) {
     ```

  3. Autoprova — a guarda roda a si mesma em subprocesso, com `--root` sobre duas raízes temporárias, antes de julgar; só sem `--root`, que é o caminho do lint e o que impede a recursão. No bloco *CONTRATO* do cabeçalho, uma linha: "sem `--root`, a guarda se prova antes de julgar (autoprova — adaptação local registrada em `docs/process/ORIGEM.md`)".

     ```js
     // NOVO, antes de main()
     const os = require('os');
     const { spawnSync } = require('child_process');

     /** A ficha mínima da autoprova: desenho completo em Construção, uma operação. */
     function fichaDeProva(autonomia) {
       const ameacas = AMEACAS.map((t) => `| ${t} | ameaça | não | autoprova da guarda |`);
       return [
         '# Ficha de capacidade de IA — Prova', '', 'Ficha mínima com que a guarda prova a si mesma.', '',
         '**ID:** PROVA', '**Estado:** Construção', '**Dono:** autoprova', '**Classe de risco:** R1',
         '**Autonomia máxima:** A1', '**Segundo plano:** não', '**Canais:** nenhum', '**Snapshot vigente:** nenhum',
         '**Suíte de avaliação:** nenhuma', '**Última avaliação:** nenhuma', '**PLAN de origem:** nenhum', '',
         '## 2. Operações', '', '| Operação | Classe | Autonomia |', '|---|---|---|', `| \`prova.gerar\` | R1 | ${autonomia} |`, '',
         '## 4. Modelo', '', '| Operação | Modelo |', '|---|---|', '| `prova.gerar` | modelo-de-prova |', '',
         '## 7. Modelo de ameaças', '', '| # | Ameaça | Aplica | Resposta |', '|---|---|---|---|', ...ameacas, '',
       ].join('\n');
     }

     /** Autoprova: a ficha válida passa; a mesma com R1/A2 reprova com [matriz]. */
     function selfTest() {
       const base = fs.mkdtempSync(path.join(os.tmpdir(), 'check-ai-capacidades-'));
       const rodar = (raiz, extra) => spawnSync(process.execPath, [__filename, '--root', raiz, ...extra], { encoding: 'utf8' });
       const montar = (nome, autonomia) => {
         const raiz = path.join(base, nome);
         fs.mkdirSync(path.join(raiz, 'docs', 'ai'), { recursive: true });
         fs.writeFileSync(path.join(raiz, 'docs', 'ai', 'FICHA_PROVA.md'), fichaDeProva(autonomia), 'utf8');
         rodar(raiz, ['--gen']);   // inventário em dia: só a regra provada pode reprovar
         return raiz;
       };
       try {
         const limpa = rodar(montar('limpa', 'A1'), []);
         const mutada = rodar(montar('mutada', 'A2'), []);
         const erros = [];
         if (limpa.status !== 0) erros.push(`a ficha válida reprovou (exit ${limpa.status}): ${String(limpa.stderr).trim()}`);
         if (mutada.status !== 1 || !String(mutada.stderr).includes('[matriz]')) erros.push(`a operação R1/A2 não foi acusada com [matriz] (exit ${mutada.status})`);
         if (erros.length) {
           console.error(`${TAG} self-test FALHOU — a guarda não discrimina:`);
           for (const e of erros) console.error(`  ${e}`);
           return false;
         }
         console.log(`${TAG} self-test OK — 1 mutação detectada ([matriz]), 1 controle limpo`);
         return true;
       } finally {
         fs.rmSync(base, { recursive: true, force: true });
       }
     }

     // main(), primeira linha:
     if (!args.includes('--root') && !selfTest()) return 1;
     ```

### 2.2 As três fichas, em `Construção`

Cada ficha nasce da cópia do esqueleto — tudo abaixo da linha `─────` de `docs/process/templates/TEMPLATE_FICHA_IA.md` —, sem renumerar seção nem renomear campo ou coluna, uma tabela por seção. O conteúdo vem do PLAN, onde está fechado (P6); o que o código sabe é conferido no código, não digitado de memória.

**Cabeçalho** (PLAN §10.1): `ID` = nome do arquivo; `Estado: Construção`; `Dono: operador`; `Classe de risco: R1`; `Autonomia máxima: A1`; `Segundo plano: não`; `Canais` — EXPLICAR_ACHADO: "API `/ai` (`explainFinding`); nenhuma tela a exibe hoje"; CONVERSA_DE_RECORTE: "tela `ctx-copilot` (`ctx-shell`)"; NARRATIVA_DE_EVIDENCIA: "API `/ai` (`composeNarrative`); a tela é a IA-F2c"; `Snapshot vigente: nenhum`; `Suíte de avaliação`: `test/evals/test-eval-explicar-achado.js`, `test/evals/test-eval-conversa-de-recorte.js`, `test/evals/test-eval-narrativa-de-evidencia.js`; `Última avaliação: nenhuma`; `PLAN de origem`: `[PLAN_CTX_IA_ADOCAO_GOLDEN_PATH](../PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md)`. Título: `Explicação de achado`, `Conversa sobre um recorte`, `Narrativa de evidência`, com o resumo de 1 frase.

| Seção | Fonte | Regra |
|---|---|---|
| 1. Propósito e limites | PLAN §0.1, a coluna da capacidade; resultado e "o que não faz" do [07_Motor_de_IA_Embarcado.md](../../features/07_Motor_de_IA_Embarcado.md) | Fronteira de ação com onde a leitura-somente é garantida (`srv/ai-service.cds:3-13`; invariante 7) |
| 2. Operações | PLAN §10.2, as linhas da capacidade | Identificador igual ao do registry; classe e autonomia R1/A1 |
| 3.1 O que chega ao modelo | O montador de cada uma — `srv/lib/ai/context-builder.js`, `context-builder-scoped.js` com `analysis-planner.js`, `narrative.js` com `grounding.js` —, conferido no código; pseudonimização de `srv/lib/ai/redactor.js` (perfil `catalog-v1`) | Por fonte: o que entra, o que é pseudonimizado, o teto e o que não é pseudonimizado |
| 3.2 O que persiste | PLAN §10.3 | `AiTraces` nas três; `AiConversations` e `AiMessages` na conversa. Coluna *Dado pessoal*: "não — anotação de dado pessoal no PROMPT CONFORMIDADE (PLAN §3.8)"; retenção `RETENTION_FINDINGS_DAYS` (`srv/lib/retention.js`); isolamento pelo container HDI do tenant |
| 3.3 Provedor | O host medido pelo runbook do módulo em 2026-10-07; a página da SAP sobre guarda e uso de dados do generative AI hub, consultada na execução, com o link e a data | O que o contrato diz, sem paráfrase além do necessário |
| 4. Modelo | PLAN §10.3 e o registry | Uma linha por operação: `gpt-4o-mini`; *Versão*: "medida no PROMPT CONFORMIDADE (PLAN §3.5)"; *Parâmetros*: o teto e o `response_format` do registry, e "temperatura e `top_p` no default do provedor"; *Filtro*: `CONTENT_SAFETY_ESTRITO`. *Revisão do modelo prevista para*: "a data de retirada medida no PROMPT CONFORMIDADE"; *Fallback*: "nenhum — a falha sobe tipada (`ai_call_failed`)" |
| 5. Prompts | PLAN §10.3, os prompts da capacidade | Uma linha por par em uso: explicação — `explain-finding` v1; conversa — `plan-analysis` v2, `chat-scoped` v2, `chat-title` v1, `chat-branch` v1; narrativa — `narrative-compose` v1 (as duas operações). As `v1` de `chat-scoped` e `plan-analysis` não entram |
| 6. Avaliação | PLAN §3.9 e §10.7 | Casos planejados por origem; graders; `**Limiar:** 90%`; amostras 3; dez transcrições lidas pelo operador |
| 7. Modelo de ameaças | PLAN §10.4, a coluna da capacidade | As doze, `sim` com mitigação e evidência (arquivo ou caso), `não` com o motivo |
| 8. Operação | PLAN §10.5 | *Desligamento*: "nasce no PROMPT CONFORMIDADE — `AI_DISABLED_CAPABILITIES` (PLAN §3.7)"; mais uma linha: a capacidade atende usuários desde a fase de origem (IA-F1, IA-F1c, IA-F2a) e o estado mede a norma, não a disponibilidade (PLAN §3.1) |
| 9. Conformidade | PLAN §10.5, a tabela | As cinco linhas como aprovadas |
| 10. Histórico de snapshots | — | Só o cabeçalho da tabela: nenhum snapshot antes da avaliação |

### 2.3 Trava, inventário e conferência

```bash
node scripts/check-ai-capacidades.js --gen
```

→ `ATENÇÃO — trava CRIADA DO ZERO com 8 prompt(s)` — o caso previsto para o repositório que nunca a teve (`ai-capabilities.md` §8.2, item 5) —, `trava atualizada — 8 prompt(s) registrado(s)` e `docs/ai/INVENTARIO.md gravado (3 capacidade(s))`. A conferência — os oito hashes da trava contra os da ficha técnica, que usam a mesma normalização de fim de linha (`srv/lib/ai/factsheet.js:93-105`):

```bash
cat > "$TEMP/confere-trava.js" <<'EOF'
const trava = require(process.cwd() + '/srv/ai/prompts/prompts.lock.json').prompts;
const { factsheet } = require(process.cwd() + '/srv/lib/ai/factsheet.js');
const ficha = Object.fromEntries(factsheet().prompts.map((p) => [`${p.id}.${p.version}.md`, p.sha256]));
const iguais = Object.keys(trava).filter((k) => trava[k] === ficha[k]).length;
console.log(`${iguais} de ${Object.keys(trava).length} hashes da trava iguais aos da ficha técnica; ficha com ${Object.keys(ficha).length}`);
EOF
node "$TEMP/confere-trava.js"
```

→ `8 de 8 hashes da trava iguais aos da ficha técnica; ficha com 8`. Qualquer diferença: **PARE** — prompt alterado depois de publicado.

### 2.4 Scripts e cadeia

`package.json`: `"lint:ai": "node scripts/check-ai-capacidades.js"` e `"gen:ai": "node scripts/check-ai-capacidades.js --gen"`; `lint:docs` termina em `&& node scripts/check-ai-capacidades.js`. Depois, `npm run gen:index`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "§7.8" docs/standards/ai-capabilities.md` → 2
- [ ] `grep -c "§7.6" docs/standards/ai-capabilities.md` → 0
- [ ] `grep -c "invariante 10c" scripts/check-ai-capacidades.js` → 2
- [ ] `grep -c "invariante 9" scripts/check-ai-capacidades.js` → 0
- [ ] `grep -c "function selfTest" scripts/check-ai-capacidades.js` → 1
- [ ] `grep -c "PISO_FICHAS_COM_CAMADA" scripts/check-ai-capacidades.js` → 2
- [ ] `grep -c "invariante 10c" test/lib/test-check-ai-capacidades.js` → 1
- [ ] `grep -c '.md": "' srv/ai/prompts/prompts.lock.json` → 8
- [ ] `grep -c " Construção " docs/ai/INVENTARIO.md` → 3
- [ ] `grep -c "scripts/check-ai-capacidades.js" package.json` → 3
- [ ] `node --check scripts/check-ai-capacidades.js` → sem erro

**Runtime:**

*Prova de máquina:*
- [ ] `npm run lint:ai` → `[check:ai-capacidades] self-test OK — 1 mutação detectada ([matriz]), 1 controle limpo` e `OK — 3 ficha(s) conferida(s), 8 prompt(s) sob trava, inventário em dia.`
- [ ] `node test/lib/test-check-ai-capacidades.js` → `Resultado: 10 passed, 0 failed`; `node test/lib/test-eval-harness.js` → `Resultado: 20 passed, 0 failed`
- [ ] `node scripts/check-autoprova.js` → `25 script(s)` e OK
- [ ] `npm run lint:docs` → exit 0, terminando na linha de OK da guarda

**Após concluir:** documentar findings.

---

## ETAPA 3 — Guias, templates e normas que acompanham a sede (Complexidade: Média)

**Arquivos:** `docs/process/PLAN_GUIDE.md`, `docs/process/PROMPT_GUIDE.md`, `docs/process/templates/TEMPLATE_PLAN.md`, `docs/process/templates/TEMPLATE_PROMPT.md`, `docs/standards/testing.md`, `docs/standards/pitfalls.md`, `docs/process/REVIEW_GUIDE.md`, `docs/ONBOARDING.md`, `docs/architecture/OVERVIEW.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/workflows/ci.yml`, `README.md`

Cada trecho vem da origem pelas linhas medidas na derivação; o que a cópia local já adaptou fica (invariante 11, `mtx/`, `apps/`, a seção 3.5.1, o REVIEW_GUIDE). Só entra o que é da 1.8.0.

| Destino | Origem (`tpl:`) | Onde entra |
|---|---|---|
| `PLAN_GUIDE.md` | linha 3 — "e capacidades de IA" no fim da frase | linha 3 |
| | linha 30 — parágrafo *Mudança em capacidade de IA nunca é trivial* | depois do parágrafo *Decisão estrutural vira ADR* |
| | linha 38 — "; se inclui capacidade de IA, as do §4b" | §3, primeira frase |
| | linha 40 — as duas frases finais do *Mapeamento para o template* (seções 9, 10 e 11) | idem |
| | linha 52 — `Capacidade de IA` no `Escopo` | §3.1 |
| | linhas 275–320 — o §4b inteiro, com o `---` | antes de `## 5. Convenções transversais` (`:285`) |
| | linhas 432–434 — três linhas da tabela de anti-padrões | depois de *Frontend como barreira de segurança* |
| | linha 456 — item do §4b no checklist; `:421` passa a "seção 11 *Contrato da frente*" | §9 |
| | linha 473 — a fonte `ai-capabilities.md` | §10, fim da lista |
| `PROMPT_GUIDE.md` | linhas 265–300 — o §5.6 inteiro | depois do §5.5 (`:257`), antes do `---` |
| | linhas 492–496 — cinco linhas de anti-padrões | fim da tabela do §8 |
| | linha 511 — item do checklist | §9, depois de *Etapa de registro de parâmetros* |
| | linha 576 — a fonte `ai-capabilities.md` | §11, depois de `testing.md` |
| `TEMPLATE_PLAN.md` | linha 23 — `Capacidade de IA` no `Escopo` | linha 23 |
| | linhas 240–291 — a seção 10 de IA, com o `---` | antes de `## 10. Contrato da frente` (`:244`), que passa a `## 11.` |
| `TEMPLATE_PROMPT.md` | linhas 90–91 — a nota de capacidade de IA | ETAPA 1, depois do objetivo |
| | linhas 172–214 — a ETAPA 4 de avaliação e snapshot, com o `---` | antes de `## ETAPA N` (`:170`) |
| | linha 288 — a linha 4 do *Resumo de Etapas* | depois da linha 3 |
| `testing.md` | linha 13 — a linha *Avaliação de IA* da tabela | §1, depois de *Integração* |
| | regra 3 do §2 | reescrita: "**Toda suíte imprime o fecho.** Em PASS e FAIL a suíte termina com o total executado numa das formas que `scripts/lib/contrato-suite.js` reconhece (`FECHO_RE`): `OK — N caso(s), nenhum falhou.` / `N caso(s) falharam.`, ou `Resultado: N passed, M failed`; e cada cenário reprovado aparece com o rótulo `FAIL: <cenário>`." |
| | linhas 37, 46 e 49 — orçamento, cabeçalho e filtro vazio | regra 4 do §2; itens 2 e 5 do §3, no texto local |
| | linhas 57–59 — os três comandos | bloco de comandos do §3 |
| | linhas 117–138 — o §5b inteiro | depois do §5.3 (`:123`), antes de `## 6.` |
| | linha 144 — "; capacidade de IA → `test/evals/`, a partir do esqueleto (§5b)" | §6, item 1 |
| | linha 182 — a fonte `ai-capabilities.md` | §9 |
| `pitfalls.md` | linhas 257–320 — o §8 inteiro (8.1 a 8.10) | antes de `## 8. Como registrar` (`:580`), que passa a `## 9.`; `## 9. Fontes normativas` (`:597`) passa a `## 10.`; "(§2–§7)" passa a "(§2–§8)" |
| | linha 340 — a fonte `ai-capabilities.md` | primeira da lista de fontes |
| `REVIEW_GUIDE.md` | — | depois da tabela do §3, o parágrafo *Capacidade de IA*: revisão que alcança código que chama modelo de linguagem percorre também as classes `IA-1` a `IA-17` de `ai-capabilities.md` §9.4 (link relativo `../standards/ai-capabilities.md`), com o detector de cada uma; a sede das classes é lá |
| `ONBOARDING.md` | linha 17 — a frase final sobre `lint:ai` e `gen:ai` | item `npm run lint:docs` do §2 |
| | linha 36 — o item *Vai mexer em algo que chama modelo de linguagem* | §4, depois de *Sintoma estranho* |
| `OVERVIEW.md` | linha 22 — a linha *Capacidades de IA* | tabela do §2, preenchida: "Explicação de achado, conversa sobre um recorte e narrativa de evidência, pela porta única do Orchestration" · `srv/lib/ai/`, `srv/ai/prompts/` · `ai-capabilities.md` e o inventário |
| | linha 85 — a fonte `ai-capabilities.md` | *Fontes normativas* |
| `PULL_REQUEST_TEMPLATE.md` | linhas 37–46 — o bloco *Capacidades de IA* | depois de *ADRs* |
| | linha 68 — o link *Capacidades de IA* | *Referências* |
| `ci.yml` | linhas 8–10 — a menção à guarda | comentário do portão 1 |
| `README.md` | — | *Fundações técnicas*, o item *Golden path de IA*: tudo que chama modelo de linguagem tem ficha em `docs/ai/` (link `docs/ai/README.md`), sob a norma `docs/standards/ai-capabilities.md` (link de mesmo texto) e a guarda `npm run lint:ai` |

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "ai-capabilities.md" docs/process/PLAN_GUIDE.md` → 5
- [ ] `grep -c "^## 4b\. " docs/process/PLAN_GUIDE.md` → 1
- [ ] `grep -c "seção 11 \*Contrato da frente\*" docs/process/PLAN_GUIDE.md` → 1
- [ ] `grep -c "^### 5.6 ETAPA de avaliação e snapshot" docs/process/PROMPT_GUIDE.md` → 1
- [ ] `grep -c "ai-capabilities.md" docs/process/PROMPT_GUIDE.md` → 2
- [ ] `grep -c "^## 10. Capacidade de IA" docs/process/templates/TEMPLATE_PLAN.md` → 1
- [ ] `grep -c "^## 11. Contrato da frente" docs/process/templates/TEMPLATE_PLAN.md` → 1
- [ ] `grep -c "^## ETAPA 4 — Avaliação e snapshot da capacidade de IA" docs/process/templates/TEMPLATE_PROMPT.md` → 1
- [ ] `grep -c "^## 5b\. Suítes de avaliação de IA" docs/standards/testing.md` → 1
- [ ] `grep -c "ai-capabilities.md" docs/standards/testing.md` → 3
- [ ] `grep -c "TEST_SUITE_TIMEOUT_MS" docs/standards/testing.md` → 3
- [ ] `grep -c "^### 8\." docs/standards/pitfalls.md` → 10
- [ ] `grep -c "^## 9. Como registrar uma armadilha nova" docs/standards/pitfalls.md` → 1
- [ ] `grep -c "^## 10. Fontes normativas" docs/standards/pitfalls.md` → 1
- [ ] `grep -c "IA-17" docs/process/REVIEW_GUIDE.md` → 1
- [ ] `grep -c "lint:ai" docs/ONBOARDING.md` → 1
- [ ] `grep -c "ai-capabilities.md" docs/architecture/OVERVIEW.md` → 2
- [ ] `grep -c "^### Capacidades de IA" .github/PULL_REQUEST_TEMPLATE.md` → 1
- [ ] `grep -c "check-ai-capacidades" .github/workflows/ci.yml` → 1
- [ ] `grep -c "docs/standards/ai-capabilities.md" README.md` → 1
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

**Após concluir:** documentar findings.

---

## ETAPA 4 — O registry fecha com as fichas (Complexidade: Média)

**Arquivos:** `srv/lib/ai/model-policy.js`, `test/lib/test-ia-registry-fichas.js` (novo), `test/lib/test-ai-fundacao.js`, `test/integration/test-ai-e2e.js`, `db/schema.cds`, `docs/api/07_IA_Copiloto.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`, `docs/architecture/camada-de-ia.md`, `docs/product/FICHA_TECNICA_IA.md` (gerado)

### 4.1 Registry

- Sai a entrada `ai.ping` (`model-policy.js:51-57`, com o comentário que a precede).
- Cada uma das sete entradas ganha, como primeira chave, `capability: '<ID>'` com um comentário de uma linha que nomeia a ficha: `finding.explain` → `EXPLICAR_ACHADO`; `copilot.plan`, `copilot.chat`, `copilot.title`, `copilot.branch` → `CONVERSA_DE_RECORTE`; `narrative.summary`, `narrative.full` → `NARRATIVA_DE_EVIDENCIA`.
- Dois comentários deixam de ser verdade com a saída do teto 16 e são reescritos no que é: o do `copilot.branch` ("200 não colide com 16, 40, 300, 500 nem 700") passa a dizer que o teto não colide com nenhum outro do registry; o da narrativa ("o mesmo nas seis operações") passa a "o mesmo em todas as operações".

### 4.2 Paridade — `test/lib/test-ia-registry-fichas.js` (NOVO)

```js
#!/usr/bin/env node
'use strict';

// Paridade entre o registry de política (srv/lib/ai/model-policy.js) e as fichas
// de capacidade de IA (docs/ai/FICHA_*.md, seção 2) — o limite 1 da guarda
// scripts/check-ai-capacidades.js (docs/ai/README.md §4): ela lê texto, e só um
// teste do projeto prova que o registry tem SÓ as operações das fichas.
//
//   TC-IAGP-1  as chaves do registry e as operações das fichas são o mesmo conjunto
//   TC-IAGP-2  o campo `capability` de cada operação é o ID da ficha que a lista
//   TC-IAGP-3  operação a mais no registry é acusada pelo nome (fixture)
//
// Comando: node test/lib/test-ia-registry-fichas.js
// Pré-condições de ambiente: nenhuma (só Node) — nunca SKIP.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIR_FICHAS = path.join(ROOT, 'docs', 'ai');
const { _registry: REGISTRY } = require(path.join(ROOT, 'srv', 'lib', 'ai', 'model-policy.js'));

/** Operação → ID da ficha, lido da primeira tabela da seção 2 de cada ficha. */
function operacoesDasFichas(dir) {
  const mapa = new Map();
  for (const nome of fs.readdirSync(dir).filter((n) => /^FICHA_[A-Z0-9_]+\.md$/.test(n)).sort()) {
    const id = nome.slice('FICHA_'.length, -'.md'.length);
    const linhas = fs.readFileSync(path.join(dir, nome), 'utf8').replace(/\r\n/g, '\n').split('\n');
    const ini = linhas.findIndex((l) => /^## 2\.\s/.test(l));
    assert.ok(ini !== -1, `${nome}: sem a seção 2`);
    let coluna = -1;
    for (let i = ini + 1; i < linhas.length && !/^## /.test(linhas[i]); i++) {
      const l = linhas[i].trim();
      if (!l.startsWith('|')) continue;
      const celulas = l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (coluna === -1) { coluna = celulas.findIndex((c) => /^opera/i.test(c)); continue; }
      if (celulas.every((c) => /^:?-+:?$/.test(c))) continue;
      const op = celulas[coluna].replace(/`/g, '');
      assert.ok(!mapa.has(op), `operação ${op} aparece em duas fichas: ${mapa.get(op)} e ${id}`);
      mapa.set(op, id);
    }
  }
  return mapa;
}

/** O que diverge entre um registry e o mapa das fichas. */
function divergencias(registry, mapa) {
  const doRegistry = Object.keys(registry).sort();
  return {
    semFicha: doRegistry.filter((op) => !mapa.has(op)),
    semRegistry: [...mapa.keys()].filter((op) => !Object.hasOwn(registry, op)).sort(),
    capacidadeErrada: doRegistry.filter((op) => mapa.has(op) && registry[op].capability !== mapa.get(op)),
  };
}

let passed = 0;
let failures = 0;
function caso(nome, fn) {
  try { fn(); passed += 1; console.log(`  ok  ${nome}`); }
  catch (e) { failures += 1; console.log(`  FAIL: ${nome} — ${e.message}`); }
}

const mapa = operacoesDasFichas(DIR_FICHAS);
const real = divergencias(REGISTRY, mapa);

caso('TC-IAGP-1: as chaves do registry e as operações das fichas são o mesmo conjunto', () => {
  assert.ok(mapa.size > 0, 'nenhuma operação lida das fichas — a varredura mediu o vazio');
  assert.deepStrictEqual(real.semFicha, [], `operação do registry sem ficha: ${real.semFicha.join(', ')}`);
  assert.deepStrictEqual(real.semRegistry, [], `operação de ficha sem registry: ${real.semRegistry.join(', ')}`);
});

caso('TC-IAGP-2: o campo capability de cada operação é o ID da ficha que a lista', () => {
  assert.deepStrictEqual(real.capacidadeErrada, [],
    `capability diverge da ficha: ${real.capacidadeErrada.map((op) => `${op} (${REGISTRY[op].capability} × ${mapa.get(op)})`).join(', ')}`);
});

caso('TC-IAGP-3: operação a mais no registry é acusada pelo nome', () => {
  const comExtra = { ...REGISTRY, 'copilot.extra': { capability: 'CONVERSA_DE_RECORTE' } };
  assert.deepStrictEqual(divergencias(comExtra, mapa).semFicha, ['copilot.extra']);
});

console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
```

### 4.3 Testes e documentos que usavam `ai.ping`

- `test/lib/test-ai-fundacao.js`: nas sete linhas, `operation: 'ai.ping'` → `operation: 'copilot.title'`; nas quatro, `'INTERACTIVE'` → `'GENERATION'`. Nenhuma asserção depende do teto de saída.
- `test/integration/test-ai-e2e.js`: `:75` → `operation: 'copilot.title'`; `:81` → "fora do plausível para o título"; o comentário de abertura diz que a cadeia real roda numa operação de produção, com o filtro de conteúdo dela.
- `db/schema.cds:987`: o exemplo do comentário passa a `'finding.explain'`.
- `docs/api/07_IA_Copiloto.md:294`: sai a frase sobre a sonda `ai.ping`; fica "Toda operação do registry declara `CONTENT_SAFETY_ESTRITO`".
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md:638-640`: o E2E passa a "1 chamada real de poucas dezenas de tokens (`copilot.title`, gpt-4o-mini) pela cadeia do produto".
- `docs/architecture/camada-de-ia.md:59`: "Sete operações hoje, todas `gpt-4o-mini`, cada uma com um teto de saída **único** de propósito (40 · 200 · 300 · 350 · 500 · 700 · 1200)".
- `npm run gen:factsheet` — a ficha técnica sai sem a linha de `ai.ping` e com o hash de política novo.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "'ai.ping'" srv/lib/ai/model-policy.js` → 0
- [ ] `grep -c "capability: '" srv/lib/ai/model-policy.js` → 7
- [ ] `grep -c "capability: 'CONVERSA_DE_RECORTE'" srv/lib/ai/model-policy.js` → 4
- [ ] `grep -c "não colide com 16" srv/lib/ai/model-policy.js` → 0
- [ ] `grep -c "TC-IAGP-" test/lib/test-ia-registry-fichas.js` → 6
- [ ] `grep -c "ai.ping" test/lib/test-ai-fundacao.js` → 0
- [ ] `grep -c "'INTERACTIVE'" test/lib/test-ai-fundacao.js` → 0
- [ ] `grep -c "ai.ping" test/integration/test-ai-e2e.js` → 0
- [ ] `grep -c "ai.ping" docs/api/07_IA_Copiloto.md` → 0
- [ ] `grep -c "ai.ping" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → 0
- [ ] `grep -c "ai.ping" db/schema.cds` → 0
- [ ] `grep -c "ai.ping" docs/product/FICHA_TECNICA_IA.md` → 0
- [ ] `grep -c "Sete operações hoje" docs/architecture/camada-de-ia.md` → 1
- [ ] `node --check srv/lib/ai/model-policy.js` e `node --check test/lib/test-ia-registry-fichas.js` → sem erro

**Runtime:**

*Prova de máquina:*
- [ ] `node test/lib/test-ia-registry-fichas.js` → `OK — 3 caso(s), nenhum falhou.`
- [ ] `node test/lib/test-ai-fundacao.js` → `OK — 12 caso(s), nenhum falhou.`
- [ ] `node scripts/gen-ai-factsheet.js --check` → `OK` com `7 operação(ões), 8 prompt(s), 8 documento(s)`
- [ ] E2E real, numa operação de produção (TC-IAGP-9) — a credencial só vive na variável do comando:

  ```bash
  AICORE_KEY="$(cf service-key mav-ctx-aicore mav-ctx-aicore-key | sed -n '/^{/,$p' | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{const j=JSON.parse(s);process.stdout.write(JSON.stringify(j.credentials||j));})')" AI_E2E=1 node test/integration/test-ai-e2e.js
  ```

  → `ok  TC-IAF-12: cadeia real — … model=gpt-4o-mini` e `OK — 1 caso(s), nenhum falhou.`

**Após concluir:** documentar findings.

---

## ETAPA 5 — Invariante, skills, agente revisor e o registro da absorção (Complexidade: Média)

**Arquivos:** `AGENTS.md`, `.claude/skills/new-ai-capability/SKILL.md` (novo), `.claude/skills/run-evals/SKILL.md` (novo), `.agents/skills/new-ai-capability/SKILL.md` (novo), `.agents/skills/run-evals/SKILL.md` (novo), `.claude/skills/new-plan/SKILL.md`, `.claude/skills/new-prompt/SKILL.md`, `.claude/skills/run-prompt/SKILL.md`, `.claude/skills/verify-docs/SKILL.md`, `.claude/agents/revisor-adversarial.md`, `docs/process/ORIGEM.md`, `TEMPLATE_VERSION`, `docs/process/CHANGELOG.md`

> Linha de progresso **antes** de começar: a etapa grava em `.claude/` e a ferramenta pode pedir aprovação por arquivo.

### 5.1 `AGENTS.md`

- **Invariante 10c**, depois do 10b (`:24`): o texto do invariante 9 de `tpl:AGENTS.md` (linha 21), com `docs/standards/ai-capabilities.md` e `docs/ai/README.md` como links relativos.
- **Linha *Camada de IA*** (`:40`): a coluna de diretórios ganha `test/evals/` e `docs/ai/`; a de documento principal ganha "norma: [docs/standards/ai-capabilities.md] · fichas: [docs/ai/README.md]", depois da porta de entrada.
- **Tabela do Codex**: duas linhas — "Registrar capacidade de IA (ficha e suítes)" → `[$new-ai-capability](.agents/skills/new-ai-capability/SKILL.md)`; "Rodar as avaliações de IA" → `[$run-evals](.agents/skills/run-evals/SKILL.md)`.

### 5.2 Skills e agente

- `cp` de `tpl:.claude/skills/new-ai-capability/SKILL.md` e `tpl:.claude/skills/run-evals/SKILL.md`; na primeira, "invariante 9" passa a "invariante 10c".
- Invólucros do Codex, no molde de `.agents/skills/new-plan/SKILL.md`: frontmatter com `name` e `description`; título; os passos "leia o AGENTS.md e o ONBOARDING", "leia inteiro e execute o fluxo de `.claude/skills/<nome>/SKILL.md`, com a norma e o contrato das fichas como autoridade", "valide com `npm run gen:ai`, `npm run gen:index` e `npm run lint:docs`" (`new-ai-capability`) ou "reporte a tabela de comandos do fluxo com os exit codes reais" (`run-evals`), e o desvio de `npm.cmd` do PowerShell.
- `new-plan`: na tabela de preenchimento, a linha `## 10. Capacidade de IA` da origem (linha 46) e `## 10. Contrato da frente` → `## 11.`; na validação, o item da origem (linha 56).
- `new-prompt`: o item da ETAPA de avaliação (linha 33 da origem).
- `run-prompt`: o item 8 (linha 35 da origem).
- `verify-docs`: o passo 1 descreve a cadeia real deste repositório — os lints e geradores do `lint:docs` do `package.json`, terminando em `node scripts/check-ai-capacidades.js` (fichas, trava de prompts e inventário); no passo 2, os três itens da origem (linhas 15–17), depois do item de INDEX defasado.
- `revisor-adversarial.md`: `tools: Read, Grep, Glob, Bash` no frontmatter; a descrição ganha "e, em capacidade de IA, perímetro furado ou avaliação que mede o vazio"; *Postura* ganha o item 4 da origem (linha 20), com `§7.6` → `§7.8`; a frente **6. Capacidade de IA** é a §5 da origem (linhas 53–64), depois da frente 5 local (*Avaliação arquitetural*); *Categoria* ganha `capacidade-de-ia` e a frase sobre a classe `IA-<n>`; *Proibições* passam ao texto da origem (linhas 85–86).

### 5.3 Registro da absorção

- `docs/process/ORIGEM.md`: toda linha passa à base `1.8.0`, mantendo as partes da 1.9.0 já registradas (PLAN §3.3, *Registro da absorção*); entram catorze linhas, todas `1.8.0`: `docs/standards/ai-capabilities.md` (adaptação: §7.8), `docs/ai/README.md`, `docs/process/templates/TEMPLATE_FICHA_IA.md`, `scripts/check-ai-capacidades.js` (adaptação: autoprova, piso e invariante 10c), `test/evals/support/eval-harness.js`, `test/evals/support/esqueleto-eval-suite.js`, `test/evals/support/casos-exemplo.jsonl`, `test/lib/test-check-ai-capacidades.js` (adaptação: invariante 10c no comentário), `test/lib/test-eval-harness.js`, `test/lib/test-runner-only.js`, `.claude/skills/new-ai-capability/SKILL.md` (adaptação: invariante 10c), `.claude/skills/run-evals/SKILL.md`, `.agents/skills/new-ai-capability/SKILL.md` e `.agents/skills/run-evals/SKILL.md` (origem: a skill de mesmo nome). As linhas de `PLAN_GUIDE`, `PROMPT_GUIDE`, `TEMPLATE_PLAN` (seção 10 de IA e 11 de contrato, como na origem), `TEMPLATE_PROMPT`, `testing.md` (adaptação: fecho), `pitfalls.md`, `run-all-tests.js` (adaptação: decisão por fecho), skills e agente (adaptação: frente 5 local) dizem o que ficou local.
- `TEMPLATE_VERSION`: passa a começar por `1.8.0 (2026-09-30)`, mantendo o histórico, que ganha no fim "; metodologia 1.8.0 (golden path de capacidades de IA: norma, fichas, guarda e harness de avaliacao) originada no template em 2026-09-30 e absorvida neste produto em 2026-10-08, com as adaptacoes registradas em docs/process/ORIGEM.md".
- `docs/process/CHANGELOG.md`: entrada `## 1.8.0 (2026-10-08)` no topo — "Absorvido do template o golden path de capacidades de IA (origem: a entrada 1.8.0 de `tpl:docs/process/CHANGELOG.md`, de 2026-09-30)", o que passou a valer em uma lista curta (norma, invariante 10c, fichas e guarda na cadeia, harness e runner, guias), as adaptações locais do PLAN §3.3 e a decisão de aplicação: as três capacidades em `Construção` até a avaliação do PROMPT irmão 3.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "^10c\. " AGENTS.md` → 1
- [ ] `grep -c "docs/ai/" AGENTS.md` → 2
- [ ] `grep -c "new-ai-capability/SKILL.md" AGENTS.md` → 1
- [ ] `grep -c "run-evals/SKILL.md" AGENTS.md` → 1
- [ ] `grep -c "invariante 10c" .claude/skills/new-ai-capability/SKILL.md` → 1
- [ ] `grep -c "## 11. Contrato da frente" .claude/skills/new-plan/SKILL.md` → 1
- [ ] `grep -c "## 10. Capacidade de IA" .claude/skills/new-plan/SKILL.md` → 1
- [ ] `grep -c "Avaliação e snapshot da capacidade de IA" .claude/skills/new-prompt/SKILL.md` → 1
- [ ] `grep -c "run-evals" .claude/skills/run-prompt/SKILL.md` → 1
- [ ] `grep -c "prompt-imutavel" .claude/skills/verify-docs/SKILL.md` → 1
- [ ] `grep -c "^tools: Read, Grep, Glob, Bash" .claude/agents/revisor-adversarial.md` → 1
- [ ] `grep -c "IA-17" .claude/agents/revisor-adversarial.md` → 2 (a abertura da frente e o item de transação, como na origem)
- [ ] `grep -c "§7.8" .claude/agents/revisor-adversarial.md` → 1
- [ ] `grep -c "^| \`" docs/process/ORIGEM.md` → 60
- [ ] `grep -c "1.7.0" docs/process/ORIGEM.md` → 1 (só o exemplo de formato do parágrafo de abertura)
- [ ] `grep -c "^1.8.0 (2026-09-30)" TEMPLATE_VERSION` → 1
- [ ] `grep -c "^## 1.8.0 (2026-10-08)" docs/process/CHANGELOG.md` → 1
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação, skills e registro; nenhum caminho de código.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Os documentos do módulo apontam as fichas (Complexidade: Baixa)

**Arquivos:** `docs/features/07_Motor_de_IA_Embarcado.md`, `docs/architecture/camada-de-ia.md`, `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, `docs/api/07_IA_Copiloto.md`

Um ponteiro por documento, na voz do que é; a ficha é o contrato de governança de cada capacidade, e nenhum destes documentos reenuncia o que ela diz (`lint-regra-uma-sede`):

- `07_Motor_de_IA_Embarcado.md`: na tabela *Status*, linha *Docs técnicos*, "fichas das capacidades" com o link relativo `../ai/INVENTARIO.md`; em *Onde vive tecnicamente*, uma linha com `docs/ai/` e `test/evals/`.
- `camada-de-ia.md`: em *Referências*, as fichas, link relativo `../ai/README.md`, e a norma.
- `RUNBOOK_IA_COPILOTO.md`: em *Causa-raiz e prevenção*, "defeito visto em operação vira caso de suíte antes da correção, na ficha da capacidade", com o link relativo `../../ai/README.md`.
- `07_IA_Copiloto.md`: em *Fora do escopo deste documento*, "classe de risco, avaliação, snapshot e desligamento de cada capacidade: as fichas", com o link relativo `../ai/README.md`.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "../ai/INVENTARIO.md" docs/features/07_Motor_de_IA_Embarcado.md` → 1
- [ ] `grep -c "../ai/README.md" docs/architecture/camada-de-ia.md` → 1
- [ ] `grep -c "../../ai/README.md" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → 1
- [ ] `grep -c "../ai/README.md" docs/api/07_IA_Copiloto.md` → 1
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — ponteiros de documentação.

**Após concluir:** documentar findings.

---

## ETAPA 7 — Validação consolidada, mutações, deploy e o droplet (Complexidade: Média)

**Arquivos:** somente execução.

### 7.1 Cadeias

- [ ] `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`, exit 0 — as quatro novas são `test-runner-only`, `test-check-ai-capacidades`, `test-eval-harness` e `test-ia-registry-fichas`; o skip segue o E2E (pede credencial)
- [ ] `npm run lint` → exit 0; avisos anotados na tabela de findings contra os 64 da linha de base
- [ ] `npm run lint:docs` → exit 0

### 7.2 Cópias literais conferidas

`sha256sum` das sete cópias literais (ETAPA 0.2) no CTX → os mesmos 12 primeiros caracteres da origem.

### 7.3 Mutações

As 4 mutações desta entrega são M-IAGP-1, M-IAGP-2, M-IAGP-11 e M-IAGP-12. Cada uma roda sobre a árvore viva com o sha256 do arquivo anotado antes e conferido depois do revert (`git diff` não serve: a entrega não está commitada).

| ID | Mutação (reverter depois) | Caso que TEM de cair |
|---|---|---|
| M-IAGP-1 | Chave `'copilot.extra': Object.freeze({ capability: 'CONVERSA_DE_RECORTE' })` no registry | `node test/lib/test-ia-registry-fichas.js` → TC-IAGP-1 com `operação do registry sem ficha: copilot.extra` |
| M-IAGP-2 | Uma linha a mais no fim de `srv/ai/prompts/chat-title.v1.md` | `npm run lint:ai` → `[prompt-imutavel]` — TC-IAGP-4 |
| M-IAGP-11 | A delegação sai da regra (a): `if (!FECHO_RE.test(comTexto)) {` | `node scripts/check-harness.js` → self-test FALHOU na fixture `test-eval-delega.js` — TC-IAGP-7 |
| M-IAGP-12 | `if (!args.includes('--root') && !selfTest()) return 1;` comentada | `node scripts/check-autoprova.js` → `declara \`selfTest()\` e nunca o chama` — TC-IAGP-5 |

### 7.4 Deploy e runtime

```bash
npm test                                   # 0 FAIL antes de buildar
mbt build -p=cf > "$TEMP/mbt.log" 2>&1; MBT=$?; echo "mbt exit=$MBT"   # exit antes de qualquer pipe (pitfalls §4.14)
ls -la --time-style=full-iso mta_archives/mav-context-engine_1.0.0.mtar   # timestamp desta execução
cf deploy mta_archives/mav-context-engine_1.0.0.mtar
```

*Prova de máquina — o droplet serve a política nova:*
- [ ] A sonda do 0.5, depois do deploy → `ops` 7; `policyHash` igual ao do repositório, que é o da ficha técnica regenerada ("política de modelo `<16 primeiros>`"); `promptsHash` `727e1c3e25115a79…` e `manifestHash` `1f809a4f2e6ebefe…` inalterados; os mesmos oito prompts.
- [ ] `cf ssh mav-ctx-srv -c "cd /home/vcap/app && /home/vcap/deps/0/node/bin/node -e 'const p=require(\"/home/vcap/app/srv/lib/ai/model-policy.js\"); console.log(p.policyOf(\"ai.ping\"), Object.values(p._registry).map(o=>o.capability).join(\",\"))'" < /dev/null` → `null EXPLICAR_ACHADO,CONVERSA_DE_RECORTE,CONVERSA_DE_RECORTE,CONVERSA_DE_RECORTE,CONVERSA_DE_RECORTE,NARRATIVA_DE_EVIDENCIA,NARRATIVA_DE_EVIDENCIA`

**Após concluir:** documentar findings.

---

## ETAPA 8 — Sincronização de registries de dívida e arquivamento do PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/api/07_IA_Copiloto.md`, este PROMPT. O PLAN fica em `docs/work/`: os irmãos 2 e 3 ainda vão citá-lo.

### 8.0 Inventário de `PENDENTE-CONSUMIDOR`

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → os marcadores de outras frentes, listados aqui com a frente dona; nenhum desta.
- [ ] `node scripts/check-exports-sem-consumidor.js` → OK; todo símbolo novo tem leitor: `capability` (o teste de paridade), os exports do harness (as suítes que o usam), `lerHarness` e `HARNESS_DE_AVALIACAO` (o `main` de `check-harness`).

### 8.1 Dívida resolvida

- [ ] RESOLVIDA, seção nova `## §73 — Adoção do golden path de IA, irmão 1 (PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA)`: `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01` — ✅ Resolvida, pela decisão do PLAN §3.10: a trava de hash torna o par (id, versão) imutável, e a versão já está na chave do cache. Guarda: `conferirTrava` em `scripts/check-ai-capacidades.js`; chamada: o fim de `lint:docs` no `package.json`; teste discriminador: M-IAGP-2; runtime: `npm run lint:ai` na árvore real. Mais o marco de execução, com as contagens de teste.
- [ ] CONSOLIDADA: sai a entrada `:1091`; o total passa a 87, com as contagens do bloco (`87` corpo, `78` acionáveis, `4`, `5`) e a linha `83 + 0 + 3 = 86.` passa a `78 + 4 + 5 = 87.` (F1).
- [ ] PENDENTES: sai a linha `:26`.
- [ ] `07_IA_Copiloto.md`: o parágrafo *O que a chave ainda não cobre* (`:403`) passa a dizer o que é — o conteúdo do prompt entra pela identidade, porque o par (id, versão) é imutável sob a trava (`npm run lint:ai`) e texto novo é versão nova; sai o item da DT em *Dívida técnica e planos* (`:436`).

### 8.2 Dívidas novas

Nenhuma prevista; finding desta execução que vire dívida entra nos dois registros no mesmo ato.

### 8.3 Arquivamento

- [ ] `mv docs/work/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md docs/work/done/` e os links relativos do arquivo movido reescritos para a pasta nova; `npm run gen:index`.

### Validação da Etapa 8

- [ ] `grep -c "DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0
- [ ] `grep -c "DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01" docs/debt/DIVIDAS_PENDENTES.md` → 0
- [ ] `grep -c "DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1 (a linha da §73)
- [ ] `grep -c "DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01" docs/api/07_IA_Copiloto.md` → 0
- [ ] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 87
- [ ] `grep -c "83 + 0 + 3 = 86" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0
- [ ] `ls docs/work/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md` → inexistente; `ls docs/work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md docs/work/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md` → presentes
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Fecho, delegação, runner e harness de avaliação | Média | `scripts/`, `test/evals/support/`, `test/lib/`, `package.json` |
| 2 | Norma, guarda, fichas, trava e inventário | Alta | `docs/standards/`, `docs/ai/`, `docs/process/templates/`, `scripts/`, `test/lib/`, `srv/ai/prompts/`, `package.json` |
| 3 | Guias, templates e normas que acompanham a sede | Média | `docs/`, `.github/`, `README.md` |
| 4 | Registry fecha com as fichas; sai `ai.ping` | Média | `srv/lib/ai/model-policy.js`, `test/`, `db/schema.cds`, `docs/` |
| 5 | Invariante, skills, agente revisor, registro da absorção | Média | `AGENTS.md`, `.claude/`, `.agents/`, `docs/process/`, `TEMPLATE_VERSION` |
| 6 | Documentos do módulo apontam as fichas | Baixa | `docs/features/`, `docs/architecture/`, `docs/operations/`, `docs/api/` |
| 7 | Validação consolidada, mutações, deploy e o droplet | Média | somente execução |
| 8 | Sync de registries de dívida + arquivamento do PROMPT | Trivial | registries + este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. A 3 e a 6 só dependem da 2; a 4 depende da 2; a 7 fecha todas.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | derivação | Baixa | A CONSOLIDADA declara "Total: 88" e o bloco de contagens 88 · 79 · 4 · 5, mas a frase seguinte ainda diz `83 + 0 + 3 = 86.` — resíduo da triagem da organização do módulo | Quem confere o total lê duas somas diferentes | Reescrita na ETAPA 8 com o total novo |
| F2 | 2 | Info | As páginas da SAP sobre o generative AI hub recusam leitura automatizada (403 no site do produto; o portal de ajuda devolve só o cabeçalho). A declaração de que dado de cliente não treina modelo de terceiro veio da busca | A seção 3.3 das fichas cita a página do produto pela busca, com a data | A conferência no contrato de tratamento de dados da SAP fica com o operador, como item de juízo do PROMPT AVALIACAO (PLAN §10.5) |
| F3 | 3 | Baixa | O levantamento da derivação comparou só os títulos das armadilhas e não viu duas referências internas à numeração — a frase de uso do §1 e o item 7.5, que apontavam "§8" para *Como registrar* | Depois da renumeração, as duas apontariam para a seção de IA | Corrigidas na ETAPA 3, com a contagem de cada `§N` conferida contra a origem |
| F4 | 3 | Baixa | `testing.md` §3, item 3, dizia "exit 0 → PASS", sem a exigência da linha de fecho que o runner aplica desde a revisão de 2026-09-11 | Quem lia a norma não sabia por que uma suíte com exit 0 reprovava | Reescrito na ETAPA 3: exit 0 com fecho é PASS, exit 0 sem ele é FAIL |
| F5 | 4 | Baixa | Os dois comentários de `model-policy.js` que justificam o teto único por operação contavam as operações — "o mesmo nas quatro operações" (título) e "nas seis operações" (narrativa) —, números de quando foram escritos; o registry tinha oito e fica com sete | Comentário falso sobre o próprio registry | Reescritos na ETAPA 4 sem número ("em todas as operações"), junto com o "não colide com 16" do roteiro |
| F6 | 4 | Info | Sem `ai.ping`, nenhuma operação do registry usa o grupo `INTERACTIVE`; o regime continua definido pelo ADR-0011 r.4 e descrito em `model-policy.js:13-16` e no comentário de `db/schema.cds:991` | Nenhum: o grupo é valor do contrato, não lista de operações | Sem mudança; operação interativa futura o usa |
| F7 | 5 | Info | A execução atravessou a meia-noite: a absorção fecha em 2026-10-08, e o PROMPT, redigido em 2026-10-07, datava a entrada do CHANGELOG e o `TEMPLATE_VERSION` com a data da redação | Data de absorção falsa no registro | Entrada `## 1.8.0 (2026-10-08)`, o `TEMPLATE_VERSION` com a mesma data, e a instrução e a validação da ETAPA 5 corrigidas |
| F8 | 5 | Baixa | O invólucro do Codex `.agents/skills/revisor-adversarial/SKILL.md`, fora da lista de arquivos da ETAPA 5, mandava executar "todas as cinco frentes" e proibia só "correções de produção" | Com a frente de IA, o Codex pularia a sexta; e a proibição era mais estreita que a do roteiro | Na ETAPA 5: "todas as frentes — a de capacidade de IA quando a onda a toca —", e "não edite arquivo nem aplique mutação na árvore viva"; linha do `ORIGEM.md` em 1.8.0 |
| F9 | 5 | Baixa | A validação `grep -c "IA-17"` do revisor esperava 1, mas a origem cita `IA-17` em duas linhas (a abertura da frente e o item de transação) — contagem da redação, não defeito da cópia | A validação reprovaria a cópia literal | Esperado corrigido para 2; o bloco copiado conferido idêntico à origem por comparação de texto (frente, Postura 4 salvo `§7.8`, proibições) |
| F10 | 7 | Média | `npm run lint` reprovava em `check-exports-sem-consumidor`, com 5 problemas do harness copiado. (1) A guarda resolvia `require` por literal e por `path.join` de literais, não por constantes encadeadas (`ROOT` → `SUPORTE` → `HARNESS`), a forma do guard-do-guard `test-eval-harness.js`: `carregarCasos` e `PISOS` eram dados por mortos, e o esqueleto, por não importado. (2) `avaliar` e `skipSeAusente` não têm chamador em código: o guard-do-guard os chama só em suítes que gera em texto, e o esqueleto só resolve o `require` depois de copiado. A ETAPA 8.0 previa "as suítes que o usam", que só nascem no PROMPT AVALIACAO | A porta 1 ficaria vermelha da entrega até o terceiro PROMPT | (1) Quarta forma em `requiresDe` — constantes ancoradas em `__dirname` ou em constante já resolvida, só em código —, com três casos no self-test (a forma vista; cadeia sem âncora; cadeia em comentário) e as mutações G-1, G-2 e G-3 caindo cada uma no seu caso, sha256 restaurado. (2) Marcador `PENDENTE-CONSUMIDOR(PLAN_CTX_IA_ADOCAO_GOLDEN_PATH)` em `scripts/check-harness.js`, porque o harness é cópia literal: o PROMPT AVALIACAO dá o chamador e remove o marcador, e a regra (e) da guarda o acusa se o PLAN for arquivado com ele |
| F11 | 7 | Info | `npm run lint` com 68 avisos contra os 64 da linha de base; os 4 novos são `no-unused-vars` em `catch (_e)` e `catch (e)` de cópias do template: `eval-harness.js`, `test-eval-harness.js` (dois) e `test-check-ai-capacidades.js` | Nenhum: aviso, não erro | Mantidos: editar a cópia quebraria a conferência por hash contra a origem |
| F12 | 7 | Alta | A ETAPA 7.4 parou em dois bloqueios da máquina, nenhum do código. (1) A sessão do `cf` expirou: `cf oauth-token` → "The token expired, was revoked, or the token ID is incorrect". (2) O Smart App Control do Windows está ligado (`Get-MpComputerStatus` → `SmartAppControlState=On`) e veta o `mbt.exe` global, que não é assinado: `mbt build -p=cf` → `Error: spawn UNKNOWN` (errno -4094) e `mbt exit=1`; a execução direta → "An Application Control policy has blocked this file"; o log `Microsoft-Windows-CodeIntegrity/Operational` registra os eventos 3033 e 3077 com a política `{0283ac0f-fff1-49ae-ada1-8a933130cad6}`. O último `.mtar` bom é de 2026-09-28; o plugin de deploy (`multiapps.exe`, também sem assinatura) roda | O `.mtar` em `mta_archives/` é o de 2026-09-28: publicá-lo levaria código velho com tudo verde | Parada e devolvida ao operador, que refez o login e desligou o Smart App Control (`SmartAppControlState=Off`; `mbt --version` → `Cloud MTA Build Tool version 1.2.47`). A 7.4 rodou inteira: `mbt exit=0`, `.mtar` de 2026-10-08 01:44:38, `resources.tgz` presente, e o pacote conferido por dentro — `model-policy.js` sem `'ai.ping'` e com 7 `capability` |
| F13 | 7 | Média | O primeiro `cf deploy` falhou: a task `deploy` do `mav-ctx-db-platform-deployer` caiu três vezes e o `upgrade` do `mav-ctx-mtx` também, com "HANA Database instance is stopped" no log da task. O `hana-free` do DEV para sozinho (`cf service mav-context-engine-hana-free --params` → `"serviceStopped": true`) | O processo do MTA ficou suspenso, esperando `retry` ou `abort` | `cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'` → "HanaService is ready. All pods are running"; `cf deploy -i 13a1b9d2-c2d3-11f1-a601-eeee0a9825a4 -a retry` → `Process finished.`, exit 0. Depois do deploy, o worker faz claim e lê o crédito do tenant, e o srv não registra erro de pool. As falhas `Failed to build headers.` do worker são das fontes quebradas do DEV (`DT-CTX-SCAN-ERRO-CREDENCIAL-OPACO-01`), anteriores a esta entrega |
| F14 | 8 | Baixa | A validação da RESOLVIDA esperava o ID da DT em 2 linhas; a RESOLVIDA não o citava antes desta execução, e a entrada da §73 o cita uma vez — contagem da redação | A validação reprovaria a entrada correta | Esperado corrigido para 1; o texto não foi esticado para caber na régua |
| F15 | 8 | Baixa | O índice da RESOLVIDA não tinha a linha da §72 (organização do módulo de IA), embora a seção exista desde 2026-10-07 | Quem navega pelo índice não acha o marco da organização | Linhas da §72 e da §73 acrescentadas juntas |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
