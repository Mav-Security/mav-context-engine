# PROMPT — Revisão: módulos de maior risco, backend e shell

**Ref:** [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md) (fonte da verdade do perímetro, das hipóteses, dos detectores e dos destinos — este PROMPT executa, não re-decide); método, catálogo e formato de saída em [REVIEW_GUIDE.md](../../process/REVIEW_GUIDE.md) §3, §5 e §6; instrumento `scripts/medir-risco-revisao.js` e linha de base [medicao-backend-2026-09-11.md](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/medicao-backend-2026-09-11.md) e [medicao-shell-2026-09-11.md](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/medicao-shell-2026-09-11.md); tabela de findings de referência em [done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md](PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md); mutações já registradas em [done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md](PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md) (M1–M14) e [done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md](PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md) (M-BRC-1..5, M-UI-BRC-1..3); ciclo de vida de DT em [DT_GUIDE.md](../../process/DT_GUIDE.md); esqueleto do PLAN sucessor em [TEMPLATE_PLAN.md](../../process/templates/TEMPLATE_PLAN.md).
**Pré-requisito:** Nenhuma entrega de código — a revisão mede o estado de 2026-09-11 (backend `aa93281` + working tree; shell `146810e` + `apps/shared/css/base.css`). **Entrega concorrente:** [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md](../PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) executa nos mesmos dois repositórios durante esta revisão (instrução do operador de 2026-09-11); as Diretivas 8–11 e 13 isolam as duas execuções.
**Resultado:** a §4 do PLAN tem uma linha por achado dos itens 1–9l e 10–18, cada uma com classe, `arquivo:linha`, comando ou mutação, observado/inferido, uma das quatro origens, severidade e destino; a coluna Resultado da §3 está preenchida para as 16 classes nas duas ondas; H1–H31 terminaram como achado ou refutada; todo achado ≥ Média tem tentativa de refutação por outro contexto na §4.1; §4.2 e §4.3 preenchidas; cada achado cujo arquivo a entrega concorrente alterou tem o estado final anotado; as DTs nasceram nos dois registries; `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` existe em `Planejamento`; nenhum arquivo de código, teste, guarda ou build dos dois repositórios foi alterado por esta execução.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é a tabela de saída do [REVIEW_GUIDE §6](../../process/REVIEW_GUIDE.md), a tabela de findings de `done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md` e o formato das DTs da §23 da [CONSOLIDADA](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md).
2. **Zero breaking changes** — Nenhum código, teste, guarda, build, deploy ou dado do DEV muda por esta execução; toda escrita vai para o PLAN, este PROMPT, o anexo, os registries de dívida e o PLAN sucessor.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-11; o arquivo evolui.
4. **Validação de premissas externas** — Todo arquivo, símbolo, âncora e comando citado pelo PLAN tem a existência verificada na ETAPA 0 **antes** do primeiro detector: o texto do PLAN foi conferido afirmação por afirmação em 2026-09-11, e a ETAPA 0 prova que o estado medido não mudou desde então.
5. **Findings** — Registrar divergências e dívidas **da execução** (método, ambiente, instrumento, concorrência) ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA` deste PROMPT; os **achados da revisão** vão para a §4 do PLAN.
6. **Premissas de framework** — Esta execução não escreve código contra API de framework; premissa de API do perímetro é objeto da classe D2 e só é provada por smoke na cópia de mutação.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega: a revisão não escreve código. Quando um achado depende do retorno de uma lib, a evidência cita o source em `node_modules/<lib>/<arquivo>:linhas`.
8. **O objeto medido é a cópia congelada** — a entrega concorrente edita `srv/`, `db/`, `test/`, `_i18n/`, `docs/` e `apps/ctx-onboarding/` nos repositórios reais durante esta execução. As ETAPAs 1–7 leem, medem e rodam detectores **só** na cópia congelada criada na ETAPA 0; o repositório vivo só é lido na ETAPA 8. Número medido no repositório vivo antes disso mistura dois estados (classe D16).
9. **Mutação só na cópia de mutação, uma por vez** — nunca na cópia congelada, que os detectores leem em paralelo, nem no repositório vivo (PLAN P3). `sha256sum` do arquivo antes da mutação e depois do revert; ao fim da etapa, o manifesto de hashes da cópia de mutação é igual ao da cópia congelada.
10. **Suíte e build nunca compartilham artefato entre as duas execuções** ([pitfalls §6.14](../../standards/pitfalls.md): o `cds build` reescreve o `gen/` que a suíte lê) — a revisão roda suíte e guarda só na cópia de mutação, com `gen/` e `node_modules/` próprios; a entrega concorrente, só no repositório vivo. A carga das duas pode se sobrepor: exit 42, timeout ou falha em bloco observados enquanto a concorrente builda ou roda suíte são repetidos isolados antes de registrar. O sinal da suíte é a linha de sumário do runner (`OK — nenhuma suíte falhou`), nunca o `$?` de um comando canalizado.
11. **Um escritor por vez em registries e índice** — `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` e `docs/INDEX.md` só são editados nas ETAPAs 10 e 11, depois de a ETAPA 11 da entrega concorrente terminar (concluída ou parcial); até lá, o texto de cada DT fica no anexo. Os arquivos de trabalho do anexo são `.txt` durante a execução — `gen-index` e `lint-doc-links`, que a entrega concorrente roda, ignoram `.txt` —, e a ETAPA 11 publica em `.md` os que ficam como registro.
12. **Nada é corrigido** (PLAN P3; REVIEW_GUIDE §5.6) — achado confirmado não vira edição em código, teste, guarda, norma ou comentário. "Correção num PROMPT", "Guarda executável", "Endurecimento de norma" e o "Aceito e declarado" que exige comentário em código nascem como itens do PLAN sucessor (ETAPA 10); só o "Aceito e declarado" que cabe no próprio PLAN é escrito aqui (Escopo do PLAN: sem código de produção).
13. **Achado que a entrega concorrente alcança** — a ETAPA 8 re-roda, no estado final, a evidência de cada achado cujo arquivo mudou: persiste (âncora re-medida), corrigido pela entrega concorrente (destino "Correção num PROMPT — entregue por `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA` ETAPA <n>", com a evidência dos dois estados) ou alterado sem correção (re-ancorado). Nenhuma linha é escrita na tabela de findings da entrega concorrente durante a execução dela.
14. **Achado sem `arquivo:linha`, comando ou mutação e rótulo observado/inferido não entra** (REVIEW_GUIDE §5.3); o cético é outro contexto, com a pergunta "o que tornaria isto falso?" (§5.4); refutado fica na tabela com a razão.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O PLAN fecha o perímetro (§2: itens 1–9l no backend, 10–18 no shell), dá 31 hipóteses com âncora e comando (§1.5), o detector de cada classe sobre esse perímetro (§3) e os destinos (§5). A execução percorre as 16 classes por onda, mede com comando ou mutação, passa todo achado ≥ Média por um cético e distribui os achados — sem corrigir nada. Esperar e reler é parte do método: as ETAPAs 8 e 10 têm precondições que dependem da entrega concorrente, e esperar por elas não é parada.

A entrega concorrente altera arquivos do perímetro (`srv/service.js`, `srv/lib/errors.js`, `db/schema.cds`, `srv/worker/index.js`, `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `tools/test-verbos-runtime.js`) e roda suíte, build e deploy. Por isso a revisão mede uma cópia congelada do estado de 2026-09-11 e só olha o repositório vivo no fim, para anotar o que mudou.

Dois repositórios: backend em `mav-context-engine/` (raiz deste arquivo) e shell em `mav-context-engine-shell/` (pasta-mãe). Referências, só leitura: `sentinel-shell/apps/admin_matrix/`, `sentinel/srv/` e `mav-cap-template/` (pasta-mãe). Anexo desta execução: `docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/` (abreviado `<anexo>`).

---

## ETAPA 0 — Estado, cópia congelada e re-validação (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura nos repositórios; escreve as duas cópias (fora do OneDrive) e `<anexo>/execucao-estado.txt`.

PLAN e PROMPT redigidos em 2026-09-11. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência. Esta etapa termina **antes** de a entrega concorrente editar o primeiro arquivo.

### 0.1 Estado registrado (PLAN P6 e R11)

```bash
cd mav-context-engine && git rev-parse --short HEAD && git status --porcelain | sort
cd ../mav-context-engine-shell && git rev-parse --short HEAD && git status --porcelain | sort
cd ../mav-context-engine && sha256sum docs/INDEX.md docs/work/*.md
```

- [ ] backend → `aa93281`; shell → `146810e`, com uma única linha ` M apps/shared/css/base.css`.
- [ ] Gravar as três saídas em `<anexo>/execucao-estado.txt`, com data e hora.

### 0.2 Delta zero contra a linha de base

```bash
node scripts/medir-risco-revisao.js . srv mtx db test scripts tools --since=2026-07-01 --top=999 --md=<tmp>/b.md
node scripts/medir-risco-revisao.js ../mav-context-engine-shell apps tools approuter --since=2026-07-01 --top=999 --md=<tmp>/s.md
diff <(sed 1,3d <tmp>/b.md) <(sed 1,3d <anexo>/medicao-backend-2026-09-11.md)
diff <(sed 1,3d <tmp>/s.md) <(sed 1,3d <anexo>/medicao-shell-2026-09-11.md)
```

- [ ] Os dois `diff` → vazios (as 3 primeiras linhas são título com a data e o comando). Qualquer linha = o estado medido mudou depois da conferência → **PARE**.

### 0.3 Cópia congelada

- [ ] Links reais nos dois repositórios, antes de copiar: `Get-ChildItem -LiteralPath <repo> -Recurse -Force -Attributes ReparsePoint | Where-Object { $_.LinkType }` (PowerShell). Os reparse points sem `LinkType` são placeholders do OneDrive e copiam como arquivo. Link real encontrado (workspace do npm em `node_modules/`) → a cópia o recria como link relativo **dentro** da cópia ou o omite; nunca um link que aponte para o repositório vivo.
- [ ] Copiar `mav-context-engine/` (com `.git/`, `gen/` e `node_modules/`; sem `mta_archives/`) e `mav-context-engine-shell/` (com `.git/`, `dist/` e `node_modules/`; sem `mta_archives/`) para um diretório comum fora do OneDrive, mantendo os dois como irmãos (os caminhos `../mav-context-engine-shell` do PLAN resolvem na cópia). Gravar o caminho em `execucao-estado.txt`.
- [ ] Manifesto de conteúdo igual nos dois lados:

```bash
manifesto() { ( cd "$1" && find $2 -type f -print0 2>/dev/null | sort -z | xargs -0 sha256sum ); }
diff <(manifesto mav-context-engine "srv db mtx test scripts tools _i18n app") <(manifesto <cópia>/mav-context-engine "srv db mtx test scripts tools _i18n app")
diff <(manifesto mav-context-engine-shell "apps tools approuter") <(manifesto <cópia>/mav-context-engine-shell "apps tools approuter")
```

- [ ] `git -C <cópia>/mav-context-engine status --porcelain | sort` igual ao da 0.1 (idem shell).

### 0.4 Cópia de mutação

- [ ] Copiar a cópia congelada para um segundo diretório comum irmão, com as mesmas exclusões — é onde as ETAPAs 3 e 6 plantam defeitos. Manifestos da 0.3 iguais contra ela; caminho gravado em `execucao-estado.txt`.

### 0.5 Instrumento e referências na cópia

- [ ] `node scripts/medir-risco-revisao.js <cópia>/mav-context-engine srv mtx db test scripts tools --since=2026-07-01 --top=999 --md=<tmp>/b2.md` e `diff <(sed 1,3d <tmp>/b2.md) <(sed 1,3d <tmp>/b.md)` → vazio (o instrumento mede a cópia igual ao vivo).
- [ ] `ls ../sentinel-shell/apps/admin_matrix ../sentinel/srv ../mav-cap-template/TEMPLATE_VERSION` → existem.

### Validação da ETAPA 0

**Estática:**

- [ ] HEADs e `git status` como na 0.1; os `diff` da 0.2, 0.3 e 0.5 vazios; manifestos da cópia de mutação iguais aos da congelada; `grep -c "cópia" <anexo>/execucao-estado.txt` → ≥2 (os dois caminhos gravados).

**Runtime:** n/a (only static) — leitura, cópia e conferência; nenhum caminho do produto é exercitado.

---

## ETAPA 1 — Inventário conferido na cópia (Complexidade: Baixa)

**Arquivos:** `<anexo>/inventario.txt`; §2 do PLAN só se um número divergir.

Para cada arquivo da §2 do PLAN — cada arquivo de cada grupo das duas tabelas, fragmentos um a um —, rodar na cópia congelada, no repositório do arquivo, e gravar uma linha:

```bash
f=<arquivo>; printf '%s\t%s\t%s\t%s\t%s\n' "$f" "$(wc -l < "$f")" "$(git status --porcelain -- "$f" | cut -c1-2)" "$(git log -1 --format='%h %ad' --date=short -- "$f")" "$(git diff --numstat -- "$f" | cut -f1,2)"
```

- [ ] Cada número de linhas e cada commit da §2 conferido contra a linha do arquivo. A ETAPA 0 provou delta zero, então divergência aqui é erro de transcrição do PLAN: registrar finding e corrigir o número na §2.

### Validação da ETAPA 1

**Estática:**

- [ ] Para cada item 1–9l e 10–18, `grep -c "<caminho de cada arquivo do item>" <anexo>/inventario.txt` → ≥1; nenhuma linha com campo vazio na coluna 2 (`awk -F'\t' '$2==""' <anexo>/inventario.txt` → vazio).

**Runtime:** n/a (only static) — inventário por `wc`/`git`; nenhum caminho do produto.

---

## ETAPA 2 — Onda A: catálogo classe a classe, itens 1–9l (Complexidade: Alta)

**Arquivos:** `<anexo>/onda-a-classes.txt`.

- Rodar, na cópia congelada, o detector de cada classe D1–D16 da §3 do PLAN **só** sobre os arquivos dos itens 1–9l (PLAN P1). Ponto de partida: H1–H17 e os "Sinais das varreduras sem proposta" da §1.5.
- Detector mecânico primeiro, leitura por agente só sobre o que ele apontou (PLAN R6). Tabela parcial gravada no anexo ao fim de cada classe (PLAN P7).
- Cada candidato a achado ganha uma linha `C<n> | D<k> | arquivo:linha | achado | comando e saída | observado/inferido | origem | severidade sugerida`. Checagem que depende de mutação vai para a lista da ETAPA 3 com a especificação exata (arquivo, alteração, caso que TEM de falhar) e não roda aqui.
- Por classe, uma linha `D<k> | <n> candidato(s)` ou `D<k> | limpo` ou `D<k> | pulada — <motivo>`.
- Por hipótese, uma linha `H<n> | C<m>` ou `H<n> | refutada — <evidência>` ou `H<n> | a medir na ETAPA 3 (M-A-<m>)`.

### Validação da ETAPA 2

**Estática:**

- [ ] `grep -cE "^D([1-9]|1[0-6]) \|" <anexo>/onda-a-classes.txt` → 16
- [ ] `grep -cE "^H([1-9]|1[0-7]) \|" <anexo>/onda-a-classes.txt` → 17
- [ ] `grep -E "^C[0-9]+ \|" <anexo>/onda-a-classes.txt | awk -F' \\| ' 'NF < 8'` → vazio (nenhum candidato sem os oito campos)

**Runtime:** n/a (only static) — detectores mecânicos e leitura; as suítes rodam na ETAPA 3.

---

## ETAPA 3 — Onda A: bateria de mutações na cópia de mutação (Complexidade: Alta)

**Arquivos:** cópia de mutação (plantio e revert); `<anexo>/onda-a-mutacoes.txt`.

Roda só na cópia de mutação (Diretiva 10); resultado anômalo com a concorrente buildando ou rodando suíte é repetido isolado antes de registrar.

### 3.1 Linha de base na cópia de mutação (PLAN P4 e D12(e))

- [ ] Na raiz backend da cópia de mutação: `npm test` → anotar a linha de sumário do runner e o nome da suíte em SKIP. Esperado: `66 suítes / 65 pass / 0 fail / 1 skip` (o último registro, antes da entrega concorrente).
- [ ] Suíte vermelha na base não serve de discriminadora: finding da execução e as mutações dela saem da bateria com o motivo.

### 3.2 Mutações

Uma por vez; `sha256sum` antes e depois do revert. Todas as âncoras são do PLAN (§1.5 e §3), medidas em 2026-09-11.

| # | Origem no PLAN | Mutação | O que a medida registra |
|---|---|---|---|
| M-A-1 | H1, D12(g) | `throw new Error('plantado')` como 1ª instrução do corpo de `cds.service.impl` de `srv/service.js` (`grep -n "cds.service.impl" srv/service.js`) | exit e última linha de `node test/integration/test-cud-guardrails.js`, `node test/integration/test-rule-motor.js`, `node test/lib/test-authz.js` e `node test/integration/test-systems.js` — o correto é 1 em cada; 0 ou 42 confirma H1 |
| M-A-2 | H13, D5 | `test/lib/test-lob-predicate-guard.js:91`: trocar `\\s*:` por `\\s*=` | exit e casos de `node test/lib/test-lob-predicate-guard.js` — o correto é TC-GRD-15 e TC-GRD-15b falharem |
| M-A-3 | D5 | lease do classificador (`srv/lib/classifier.js:128`) sem o predicado | resultado de TC-EXA-8 (sobrevivente declarado no PLAN: confirmar) |
| M-A-4 | D5 | `nullify` de `srv/lib/retention.js:175` removido | TC-RET-14 falha? |
| M-A-5 | D5 | aresta `ANULA` de `branchOf` (`srv/lib/referential-integrity.js:179`) trocada por `LIMPA` | TC-BRC-8 falha? |
| M-A-6 | D5 | `catch` do JSON do classificador (`srv/lib/classifier.js:697`) re-lançando | TC-F5-1d falha? |
| M-A-7 | D5 | CAS de distintos sem o token (`srv/lib/classifier.js:797`) | TC-AGG-20 falha? |
| M-A-8 | D5 | abort do multipart (`srv/lib/extract/exporter.js:265`) removido | TC-E5 falha (por timeout do runner)? |
| M-A-9 | D5 | dupla guarda de credencial da porta push (`srv/connectors/push.js:87` **e** `:198`) removida junta | `grep -rn "pushCredentialHash" test/` decide se existe caso de fonte push sem hash; sem caso, a mutação sobrevive por construção — candidato D12 |
| M-A-10 | D12(d) | cada mutação de backend M1–M14 de `done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md`, como especificada lá | o caso nomeado lá falha? |
| M-A-11 | D12(d) | M-BRC-1..5 de `done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md`, como especificadas lá | o caso nomeado lá falha? |
| M-A-12 | H14, D5 | um defeito plantado por guarda de `scripts/` sem self-test: link relativo quebrado num `.md` de `docs/` (`node scripts/lint-doc-links.js`); `arquivo:linha` no corpo de uma ADR aceita (`node scripts/lint-adr-principle.js`); um `.md` novo em `docs/` sem regenerar o índice (`node scripts/gen-index.js --check`); um elemento novo numa entidade de `srv/*.cds` sem regenerar o OpenAPI (`node scripts/gen-openapi.js --check`); `gen/` sem o `resources.tgz` (`node scripts/check-build-resources.js`) | exit ≠ 0 nomeando o defeito, guarda a guarda; exit 0 = candidato D5 |
| M-A-13 | H16, D12 | `node test/integration/zz-skeptic-cachelag.js` como está e com M-A-7 aplicada | a saída distingue os dois estados? Sem asserção que falhe → candidato D12/D14 |

### 3.3 Registro

- [ ] Uma linha por mutação em `onda-a-mutacoes.txt`: `M-A-<n> | arquivo | sha256 antes | comando | exit | caso acusado ou "sobreviveu" | sha256 depois do revert`.

### Validação da ETAPA 3

**Estática:**

- [ ] `grep -cE "^M-A-[0-9]+ \|" <anexo>/onda-a-mutacoes.txt` → ≥13; em cada linha, o sha256 antes igual ao sha256 depois.
- [ ] Manifesto (0.3) da cópia de mutação igual ao da congelada → `diff` vazio.

**Runtime:**

- [ ] Comando: `npm test` na cópia de mutação (3.1). Output esperado: linha de sumário `66 suítes / 65 pass / 0 fail / 1 skip` e o nome da suíte em SKIP gravados.
- [ ] Comando: cada linha da 3.2 com o exit real. Output esperado: exit (0, 1 ou 42) e o caso acusado ou `sobreviveu`, gravados — nenhuma linha sem exit.

---

## ETAPA 4 — Onda A: tabela de achados e passada cética (Complexidade: Média)

**Arquivos:** `docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (§3 coluna Resultado, §4, §4.1).

### 4.1 Tabela

- Consolidar ETAPAs 2 e 3 em achados `A1..An` na §4, ordem de severidade. Mutação que sobreviveu é evidência do achado da guarda (D5 ou D12). Hipótese derrubada entra com `refutado — <razão>` em Severidade.
- Origem: exatamente uma das quatro (REVIEW_GUIDE §5.5). Destino: em branco até a ETAPA 10.
- §3, coluna Resultado: `Onda A: <n> achado(s)`, `Onda A: limpo` ou `Onda A: pulada — <motivo>`.

### 4.2 Passada cética

- Para cada achado ≥ Média: outro contexto (agente ou sessão que não escreveu a linha) recebe só a linha e as âncoras, com a pergunta "o que tornaria isto falso?" — guarda a montante, default, caminho que o torna inofensivo — e devolve `sustenta`, `refutado — <evidência>` ou `ajustar — <texto>`.
- Resultado na §4.1. Refutado muda a Severidade da linha na §4 para `refutado — <razão>`; ajustado reescreve a linha.

### Validação da ETAPA 4

**Estática:**

- [ ] `grep -cE "^\| A[0-9]+ \|" docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → número de achados da onda A (≥1 linha na §4 e ≥1 na §4.1 por achado ≥ Média)
- [ ] `grep -c "Onda A:" docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 16
- [ ] `node scripts/lint-doc-links.js 2>&1 | grep -c "PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO"` → 0 (nenhum link quebrado neste arquivo; o resto da saída pode acusar arquivos da entrega concorrente em edição)

**Runtime:** n/a (only static) — consolidação de evidências já medidas.

---

## ETAPA 5 — Onda B: catálogo classe a classe, itens 10–18 (Complexidade: Alta)

**Arquivos:** `<anexo>/onda-b-classes.txt`.

Precondição: ETAPA 4 validada (PLAN P7).

- Mesmo método da ETAPA 2, na cópia congelada, **só** sobre os itens 10–18; o item 15 só nas classes D3, D5, D6, D12 e D16 (PLAN §2 item 15 e R9). Ponto de partida: H18–H31.
- Linhas `C<n>`, `D<k>` e `H<n>` no formato da ETAPA 2; checagem que depende de mutação vai para a ETAPA 6 (`M-B-<m>`).

### Validação da ETAPA 5

**Estática:**

- [ ] `grep -cE "^D([1-9]|1[0-6]) \|" <anexo>/onda-b-classes.txt` → 16
- [ ] `grep -cE "^H(1[89]|2[0-9]|3[01]) \|" <anexo>/onda-b-classes.txt` → 14
- [ ] `grep -E "^C[0-9]+ \|" <anexo>/onda-b-classes.txt | awk -F' \\| ' 'NF < 8'` → vazio

**Runtime:** n/a (only static) — detectores mecânicos e leitura; as suítes rodam na ETAPA 6.

---

## ETAPA 6 — Onda B: bateria de mutações na cópia de mutação (Complexidade: Alta)

**Arquivos:** cópia de mutação (plantio e revert); `<anexo>/onda-b-mutacoes.txt`.

Precondição: ETAPA 5 validada (PLAN P7). Roda só na cópia de mutação (Diretiva 10).

### 6.1 Linha de base na cópia de mutação

- [ ] Na raiz shell da cópia de mutação, cada guarda e suíte de `check:front` (`package.json`) uma a uma, **sem** `check-dist` (a mutação não reconstrói `dist/`): exit 0 cada; `node tools/test-verbos-runtime.js` → sumário com 159 casos e 0 falhas.

### 6.2 Mutações

| # | Origem no PLAN | Mutação | O que a medida registra |
|---|---|---|---|
| M-B-1 | D5 | guarda `hasTurns` do Bifurcar em `apps/ctx-copilot/webapp/controller/Copilot.controller.js` (`grep -n "hasTurns"`) invertida | o caso da bifurcação que a cobre falha? |
| M-B-2 | H31, D5 | ramo `forceSelection` de `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:202-220` removido | algum caso falha? (H31 prevê que não) |
| M-B-3 | D5 | um defeito por regra R1–R4 de `tools/check-view-integrity.js`, na forma que o `selfTest()` (`:297`) descreve, numa view de app | cada regra sai ≠ 0 nomeando o defeito? |
| M-B-4 | H29, D5 | `loadFragment("<Nome>")` de nome curto apontando para fragmento inexistente num controller | `node tools/check-deps.js` sai ≠ 0? (H29 prevê que não) |
| M-B-5 | H29, D5 | binding `{i18n>chaveQueNaoExiste}` numa view, ausente dos dois bundles | `node tools/check-i18n.js` sai ≠ 0? |
| M-B-6 | H29, D5 | `onNavBack` do core redeclarado sem `OVERRIDE-INTENCIONAL` num controller fora de `BaseController.js` | `node tools/check-shared.js` sai ≠ 0? |
| M-B-7 | H28, D12 | handler do `press` de `onConnectSystem` (`apps/ctx-sources/webapp/manifest.json:237`) e de `onRequestExtraction` (`apps/ctx-runs/webapp/manifest.json:445`) renomeados | alguma guarda de 6.1 ou `node tools/test-verbos-runtime.js` falha? (H28 prevê que não) |
| M-B-8 | H27, D12 | `throw new Error('plantado')` no início do handler que cada chamada `await clicarChat(` de `tools/test-verbos-runtime.js:3351`, `:3505`, `:3812` e `:3903` aciona em `Copilot.controller.js` | o caso de cada linha continua verde? (H27 prevê que sim) |
| M-B-9 | H30, D4 | `.catch(function () { return null; })` de `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:168` removido | `node tools/test-verbos-runtime.js` continua verde? (H30 prevê que sim) |
| M-B-10 | D12(d) | M-UI-BRC-1..3 de `done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md` e as mutações de UI de `done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md`, como especificadas lá | o caso nomeado lá falha? |
| M-B-11 | H20, D12 | memoização do fail-closed de `apps/shared/user-scopes.js:81-87` removida | `node tools/test-user-scopes.js` falha? |

### 6.3 Registro

- [ ] Uma linha por mutação em `onda-b-mutacoes.txt`, no formato da 3.3.

### Validação da ETAPA 6

**Estática:**

- [ ] `grep -cE "^M-B-[0-9]+ \|" <anexo>/onda-b-mutacoes.txt` → ≥11; sha256 antes = depois em cada linha; manifesto da cópia de mutação igual ao da congelada.

**Runtime:**

- [ ] Comando: `node tools/test-verbos-runtime.js` na cópia de mutação (6.1). Output esperado: sumário com 159 casos e 0 falhas, exit 0, gravado.
- [ ] Comando: cada linha da 6.2. Output esperado: exit real e o caso acusado ou `sobreviveu`, gravados.

---

## ETAPA 7 — Onda B: tabela de achados e passada cética (Complexidade: Média)

**Arquivos:** `docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (§3, §4, §4.1).

- Mesmo método da ETAPA 4, com achados `B1..Bn` na §4 (depois das linhas `A`) e `Onda B: …` na coluna Resultado da §3.

### Validação da ETAPA 7

**Estática:**

- [ ] `grep -cE "^\| B[0-9]+ \|" docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → número de achados da onda B (§4 e §4.1)
- [ ] `grep -c "Onda B:" docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 16
- [ ] `node scripts/lint-doc-links.js 2>&1 | grep -c "PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO"` → 0

**Runtime:** n/a (only static) — consolidação de evidências já medidas.

---

## ETAPA 8 — Delta contra o estado final da entrega concorrente (Complexidade: Média)

**Arquivos:** `docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (§4); `<anexo>/delta-final.txt`.

Precondição: a entrega concorrente concluiu a ETAPA 10 dela (código final); conferir pela tabela de findings dela e pelo `git status`. Até lá, esperar.

- [ ] `git status --porcelain | sort` dos dois repositórios vivos × `execucao-estado.txt` → lista de arquivos alterados desde a ETAPA 0, gravada em `delta-final.txt`.
- [ ] Para cada arquivo alterado que está na §2: re-rodar no repositório vivo a evidência de cada achado `A`/`B` daquele arquivo e anotar na coluna Achado da linha: `estado final (AAAA-MM-DD): persiste em arquivo:linha`, `estado final: corrigido por PROMPT_CTX_PACKS_AUDITLOG_POR_AREA ETAPA <n> — <comando e saída>` ou `estado final: alterado, re-ancorado em arquivo:linha`.
- [ ] Arquivo do perímetro alterado que a entrega concorrente não declara (nem na lista **Arquivos** das ETAPAs dela nem na tabela de findings dela) → achado D16 novo, com o `git diff --stat` do arquivo.
- [ ] Re-rodar os dois comandos da §1.3 do PLAN no repositório vivo e gravar em `delta-final.txt` o `diff` contra a linha de base (seções A a E).

### Validação da ETAPA 8

**Estática:**

- [ ] Todo achado cujo arquivo aparece em `delta-final.txt` tem `estado final` na linha: para cada um, `grep -c "estado final" <linha>` → 1.

**Runtime:** n/a (only static) — releitura de evidências e `diff` do instrumento.

---

## ETAPA 9 — O que se sustenta e o que não pôde ser medido (Complexidade: Baixa)

**Arquivos:** `docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (§4.2, §4.3).

- §4.2: cada candidato listado lá confirmado ou derrubado, mais o que as duas ondas encontraram casando com a referência ou provado pela suíte (mutação que morde), com `arquivo:linha` dos dois lados.
- §4.3: a lista já conhecida mais o que as ETAPAs 2–8 não conseguiram medir, cada item com o que seria preciso (tela, dado real, instância).

### Validação da ETAPA 9

**Estática:**

- [ ] `awk '/^### 4.2/,/^### 4.3/' docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md | grep -cE "\.(js|cds|xml|md):[0-9]+"` → ≥1; idem para a §4.3.

**Runtime:** n/a (only static) — documentação da tabela fechada.

---

## ETAPA 10 — Destinos: DTs e PLAN sucessor (Complexidade: Média)

**Arquivos:** `docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (§5); `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`; `docs/debt/DIVIDAS_PENDENTES.md`; `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada); `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (**novo**).

Precondição (Diretiva 11): a ETAPA 11 da entrega concorrente concluída ou declarada parcial. Até lá, esperar.

### 10.1 Distribuição (§5)

- [ ] Cada achado não refutado em exatamente uma linha da §5 (os marcadores `A<n>` viram os ids reais); os refutados numa linha própria `— (refutado na passada cética)`.
- [ ] Achado corrigido pela entrega concorrente → "Correção num PROMPT", com a referência da Diretiva 13.

### 10.2 DTs

- [ ] Ler o [DT_GUIDE](../../process/DT_GUIDE.md) §4.1 e os dois registries (Read e Edit no mesmo turno). DT nova: seção dedicada a esta revisão na CONSOLIDADA (próximo número livre, com a linha do índice e o total atualizados) e a linha na PENDENTES na faixa certa, no mesmo ato — cada uma com a origem (`PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO` + id do achado), `arquivo:linha` do estado final, gatilho conferível e prioridade.
- [ ] DT existente que a revisão redimensiona (`DT-CTX-BANCADA-RETORNO-DESCARTADO-01`, `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`, `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01` se ainda aberta, e as que a D6 medir) → texto reescrito no lugar, nunca duplicado.

### 10.3 PLAN sucessor

- [ ] Copiar `docs/process/templates/TEMPLATE_PLAN.md` para `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` pelo procedimento da skill `/new-plan`, com `Status: Planejamento`.
- [ ] Um item por achado com destino "Correção num PROMPT" (não entregue pela concorrente), "Guarda executável", "Endurecimento de norma" ou "Aceito e declarado" que exija comentário em código — cada um com `arquivo:linha` do estado final (ETAPA 8), o id do achado com link para a §4 desta revisão, o teste discriminador e a mutação que TEM de falhar ([PROMPT_GUIDE §6.7](../../process/PROMPT_GUIDE.md)).
- [ ] Nenhum PROMPT sucessor: ele só nasce do PLAN aprovado ([PLAN_GUIDE §7](../../process/PLAN_GUIDE.md)).

### Validação da ETAPA 10

**Estática:**

- [ ] Cada id `A<n>`/`B<n>` da §4 aparece exatamente uma vez na §5: `for id in $(grep -oE "^\| [AB][0-9]+ " PLAN | tr -d '| '); do awk '/^## 5\./,/^## 6\./' PLAN | grep -cw "$id"; done | sort -u` → `1`
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1
- [ ] `grep -n "Status:" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → `Planejamento`; `grep -c "TEMPLATE — PLAN" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 0; `grep -niE "\b(commit|push|merge|pull request)\b" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → só menções descritivas

**Runtime:** n/a (only static) — registries e documentação.

---

## ETAPA 11 — Sincronização de registries de dívida, nota de fecho e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado, `<anexo>/`, `docs/INDEX.md` (gerado).

### 11.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] Nenhuma DT é fechada por esta execução: a revisão não corrige. DT cuja premissa a revisão derrubou foi reescrita na 10.2. `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` ganha só a seção dedicada com o marco de execução (achados por onda, refutados, DTs criadas e reescritas, mutações executadas e as que sobreviveram).

### 11.2 Dívidas novas residuais criadas por este PROMPT

- [ ] As da 10.2 conferidas nos dois registries; DT da execução registrada na tabela deste PROMPT também nasce nos dois registries.

### 11.3 Nota de fecho e anexo

- [ ] Nota de fecho no PLAN ([PLAN_GUIDE §7](../../process/PLAN_GUIDE.md)): classe nova para o catálogo, detector que não mordeu, referência que faltou, taxa de refutação (refutados ÷ total) e o que a execução concorrente ensinou; `Status: Executado`.
- [ ] Publicar em `.md` os arquivos de trabalho que ficam como registro (`onda-a-classes`, `onda-a-mutacoes`, `onda-b-classes`, `onda-b-mutacoes`, `delta-final`), cada um com título; atualizar o `README.txt` do anexo.
- [ ] Remover as duas cópias: antes, `Get-ChildItem -LiteralPath <cópia> -Recurse -Force -Attributes ReparsePoint | Where-Object { $_.LinkType }` → nenhum link apontando para fora da cópia; depois, `rm -rf` das duas.

### 11.4 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md docs/work/done/
  mv docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md   docs/work/done/
  ```

- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO\|work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO" docs/ srv/ test/ | grep -v "/done/"` → trocar por `done/…` (inclui o PLAN sucessor); dentro do par movido, os links para `anexos/` passam a `../anexos/`.
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 11

- [ ] `grep -c "REVISAO_MODULOS_DE_MAIOR_RISCO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1
- [ ] `ls docs/work/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → não existe; `ls docs/work/done/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → presentes
- [ ] `grep -rln "work/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO\|work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO" docs/ | grep -v "/done/"` → vazio
- [ ] `npm run lint:docs` → exit 0
- [ ] `git status --porcelain` dos dois repositórios × `execucao-estado.txt`: toda linha nova em `srv/ db/ mtx/ test/ scripts/ tools/ app/ _i18n/ apps/ approuter/` é arquivo declarado pela entrega concorrente

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Estado registrado, delta zero, cópia congelada e cópia de mutação (bloqueador) | Baixa | somente leitura + cópias + `<anexo>/execucao-estado.txt` |
| 1 | Inventário da §2 conferido na cópia | Baixa | `<anexo>/inventario.txt` |
| 2 | Onda A: catálogo D1–D16 sobre os itens 1–9l, a partir de H1–H17 | Alta | `<anexo>/onda-a-classes.txt` |
| 3 | Onda A: linha de base e mutações M-A-1..13 na cópia de mutação | Alta | cópia de mutação + `<anexo>/onda-a-mutacoes.txt` |
| 4 | Onda A: tabela de achados e passada cética | Média | PLAN §3, §4, §4.1 |
| 5 | Onda B: catálogo sobre os itens 10–18, a partir de H18–H31 | Alta | `<anexo>/onda-b-classes.txt` |
| 6 | Onda B: linha de base e mutações M-B-1..11 na cópia de mutação | Alta | cópia de mutação + `<anexo>/onda-b-mutacoes.txt` |
| 7 | Onda B: tabela de achados e passada cética | Média | PLAN §3, §4, §4.1 |
| 8 | Delta contra o estado final da entrega concorrente | Média | PLAN §4 + `<anexo>/delta-final.txt` |
| 9 | O que se sustenta e o que não pôde ser medido | Baixa | PLAN §4.2, §4.3 |
| 10 | Destinos: DTs e PLAN sucessor | Média | PLAN §5, registries, `PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` |
| 11 | Sync de registries, nota de fecho, anexo publicado, cópias removidas, arquivamento | Trivial | registries + este par + anexo |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. A ETAPA 0 termina antes de a entrega concorrente editar o primeiro arquivo. As ETAPAs 2 e 3 são independentes entre si (a 3 usa a especificação de mutação da 2 quando ela já existe; as linhas M-A-1..13 são fixas); o mesmo vale para 5 e 6. A 8 espera a ETAPA 10 da concorrente; a 10 espera a ETAPA 11 dela (Diretiva 11).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Estado inicial (2026-09-11): backend `aa93281` com 71 entradas no working tree; shell `146810e` com ` M apps/shared/css/base.css`. Delta zero contra a linha de base nos dois repositórios. Cópia congelada e cópia de mutação no scratchpad da sessão, por `robocopy /E /XD mta_archives` com as 9 junções `node_modules/ctx-*` do shell excluídas por caminho (o `/XJ` pula os placeholders do OneDrive); manifesto sha256 cópia × vivo vazio (177 arquivos de código no backend, 6.196 no shell) e nenhum link real nas cópias. A entrega concorrente só começou a editar depois da validação desta etapa | — | registrado em `execucao-estado.txt` |
| F2 | 1 | Baixa | Inventário conferido na cópia: 101 arquivos, número de linhas e último commit conferem um a um, assim como os numstat de working tree e os churns. Divergiram rótulo e atribuição: o método da coluna de origem não vale para o shell (sem PROMPT; 22 dos 48 arquivos com último commit na importação inicial `cde3938`) nem para o `aa93281`; origem dos itens 11, 14, 16 e 17 é frente do próprio shell, não o PROMPT citado; `watchdog.js` (item 9g) tem working tree não declarada (+10/−2); e o boot `cds.test` é de 24 suítes, 23 com `cds.test(ROOT)` e uma com `cds.test(SIDECAR)` | a §2 atribuía a última alteração a quem não a fez | corrigido na §2 (cabeçalho do método, itens 9g, 9i, 11, 14, 16 e 17) e nas menções ao bloco de boot |
| F3 | 3 | Info | Linha de base na cópia de mutação: `66 suíte(s): 65 pass, 0 fail, 1 skip`, SKIP em `test-ai-e2e`. Das mutações M-A-1..13: M-A-8 estourou o timeout externo sem o caso rodar (exit 124); M-A-11.M-BRC-5 não se reproduz pela especificação registrada; as 7 mutações de UI do título (M1–M7) ficam para a ETAPA 6; o orquestrador parou a bateria depois do 1º lote porque tratou `parada: "nenhuma"` como parada, e os 4 lotes restantes rodaram numa continuação. Manifesto da cópia de mutação × congelada vazio ao fim de cada lote (387 arquivos com `docs/` no último) | — | resultados em `onda-a-mutacoes.txt` |
| F4 | 4 | Info | Onda A consolidada: 173 candidatos (C e N) em 146 achados; a reconciliação com a 2ª bateria acrescentou A147–A149, e a §4 fica com 149 linhas — 4 Alta, 35 Média, 109 Baixa, 1 refutado (A146). Passada cética sobre os 45 achados ≥ Média, em lotes de outro contexto: 17 sustentam, 28 ajustados (6 rebaixados a Baixa: A9, A22, A23, A24, A25, A37), nenhum refutado. H1–H17 viraram achado, com a disposição em `onda-a-classes.txt` | — | PLAN §3 (16 × `Onda A:`), §4 e §4.1; íntegra do cético em `onda-a-cetico.txt` |
| F5 | 3–4 | Baixa | A consolidação rodou em paralelo à 2ª bateria (20 mutações triadas MP e 16 das lacunas ML, com ML1 e ML8 desdobradas: 39 linhas — 19 mordem, 18 sobrevivem, 2 não reproduzíveis), então os achados saíram sem essa evidência. Reconciliado depois, mutação → candidato → achado: 30 achados ganharam a evidência; 10 passaram de Inferido a Observado (A4 só na bancada); entraram A147 (mapa M-EXA-2 do cabeçalho de `test-aggregate-flow.js`), A148 (grep de PROMPT com piso agregado, ML3) e A149 (instrumento que regrava `.git/index`); ML11 reforça a refutação de A146. ML4 e ML6 não rodaram: são caso-sonda novo, vetado pela regra da bateria | a tabela sairia sem a evidência de mutação e com rótulos defasados | reconciliado na §4; mapa mutação → achado em `onda-a-mutacoes.txt`; ML4 e ML6 vão para a §4.3 na ETAPA 9 |
| F6 | 3 | Info | Execução da 2ª bateria: manifesto cópia de mutação × congelada vazio no início e no fim de cada lote (387 × 387), sha256 depois = antes em toda mutação, nenhum exit 42 nem falha em bloco; MP29 deu exit 124 duas vezes, e isso é o resultado (o caso trava com a tx de produção). Âncoras deslocadas de 1 linha, sem ambiguidade, em MP8a, MP46, MP2, MP1, MP48 e ML9. MP38 diverge da especificação: a probe não muda de valor, e o controle morde em TC-EXA-2b, não em TC-EXA-3 (A147). Os instrumentos de rascunho `l2-csn-cmp.js` e os detectores (a)/(b) da ML1 saem 0 com e sem divergência, e o sinal é só textual. O TC-S4P-9 roda `git diff` na cópia de mutação | — | notas por lote em `onda-a-mutacoes.txt` |
| F7 | 5 | Info | Onda B catalogada na cópia congelada do shell em 2 rodadas. Rodada 1: 9 grupos de classe e o crítico; 161 candidatos (31 Média, 130 Baixa), com H18–H31 todas como candidato. O crítico deixou 23 lacunas, 28 duplicados, 3 classes erradas, 7 itens fora das regras e 9 mutações que repetem M-B. Rodada 2: 7 agentes de lacuna, 6 lotes de âncora e a triagem. As 22 lacunas de medida foram fechadas pelos agentes, e a L23 (uma linha por classe e por hipótese) pela consolidação. Âncoras: 157 conferem, 3 reancoradas e 1 fato que não se reproduz (C103). Alterações: 28 fundir, 11 confirmar, 6 reancorar, 5 fora do perímetro, 3 reclassificar e 1 rerotular. Entraram 29 candidatos novos (N1 Média, D7). Triagem: 10 mutações a executar, 34 descartadas, 5 extensões de M-B e 28 mutações das lacunas. Vivos para a ETAPA 7: 156 (26 Média, 130 Baixa). A 1ª tentativa do crítico ficou ~50 min sem atividade e foi relançada; a 1ª gravação da rodada 2 usava prefixos que colidiam com as linhas C/D/H da validação e foi refeita a partir do backup da rodada 1 | a validação da ETAPA 5 contaria linhas da rodada 2 como classes, hipóteses e candidatos | `onda-b-classes.txt`: 917 linhas; 16 D e 14 H com a revisão da rodada 2 acrescentada; 0 C com menos de 8 campos; seção da rodada 2 com prefixo `R2-*` |
| F8 | 6 | Info | Bateria da onda B na cópia de mutação do shell, em 5 lotes sequenciais: 89 mutações (35 linhas M-B-1..11 com as extensões, 10 triadas e 44 das lacunas) — 27 mordem, 60 sobrevivem e 2 não são reproduzíveis (M-B-10c, sem análogo da M3 do PROMPT do título; ML4, caso-sonda em prosa sobre um harness síncrono). Linha de base 6.1 verde: as 22 guardas de `check:front` sem `check-dist`, uma a uma com exit 0, e a bancada com 159 de 159 casos, como o PROMPT previa. `sha256` antes = depois em toda mutação e manifesto cópia × congelada vazio no início e no fim de cada lote (6.198 arquivos de cada lado; o lote da ML26 também no backend). Controles positivos: ML20, ML21f, ML23, ML27b, MP23 (a) e M-B-3b. Divergências medidas: a previsão da ML6 cai (a bancada cobre quem popula o `raw` do usuário, TC-BRC-UI-4); o `check-view-integrity` informa a linha contada no texto já sem comentários; e o dublê de `fetch` de `tools/test-write.js` não tem teto de chamadas, então sem a guarda de retentativa o Node aborta por heap OOM antes de imprimir o caso | — | resultados e notas por lote em `onda-b-mutacoes.txt` |
| F9 | 7 | Info | Onda B consolidada: 190 candidatos (C1–C161 e N1–N29) viraram 154 achados e 15 itens fora do perímetro, sem órfão. Passada cética sobre os 25 achados ≥ Média, em 5 lotes de outro contexto: 10 sustentam, 15 ajustados (B4 rebaixado a Baixa), nenhum refutado. A bateria da ETAPA 6 rodou em paralelo à consolidação e foi reconciliada depois: 30 achados ganharam a evidência da mutação, 4 rótulos foram reescritos e entrou B155 (13 guardas locais dos itens 10, 11, 16 e 17 sem caso, com os três controles positivos do mesmo lote). A §4 fica com 155 linhas B (24 Média, 130 Baixa, 1 refutado) e a §4.1 com 25. D10 não tem achado próprio na onda B: entra como faceta em B9, e a forma "binding TwoWay" do detector da §3 não se reproduz | — | PLAN §3 (16 × `Onda B:`), §4 e §4.1; íntegra do cético em `onda-b-cetico.txt`; disposição de H18–H31 e fora do perímetro no fim de `onda-b-classes.txt` |
| F10 | 8 | Info | Delta contra o estado final da entrega concorrente: 48 arquivos alterados desde a ETAPA 0 (44 no backend, 5 no shell), 13 deles no perímetro da §2 — `srv/service.js`, `srv/lib/errors.js`, `db/schema.cds`, `srv/worker/index.js`, os dois registries, `Wizard.controller.js`, `tools/test-verbos-runtime.js` e 5 suítes com bloco de boot `cds.test`. **Nenhum** arquivo do perímetro mudou sem a entrega concorrente o declarar (lista **Arquivos** de uma ETAPA dela ou tabela de findings dela), então não nasceu candidato D16 novo por essa via. Tudo em `delta-final.md`. | Sem impacto no perímetro | — |
| F11 | 8 | Baixa | 184 achados foram re-medidos no repositório vivo: 158 persistem, 23 ficaram alterados e re-ancorados (só deslocamento de linha; o maior vem das 9 linhas que a ETAPA 3 da concorrente somou a `srv/service.js`), 2 foram corrigidos por ela (B9 na ETAPA 7, B15 na ETAPA 11) e 1 é o refutado A146. A cobertura exigida pela validação fecha: dos achados ancorados em arquivo alterado, 140 de 140 têm `estado final`. | O par sucessor nasce com âncora viva, não com âncora da cópia congelada | — |
| F12 | 8 | Baixa | Duas imprecisões do próprio instrumento apareceram na re-medição e ficaram registradas em `delta-final.md`: a evidência do A49 declara "8 linhas" e tanto o vivo quanto a cópia congelada devolvem **9** (erro de contagem na evidência original, não mudança do código), e a âncora `digest.js:82` do B27 resolve para `srv/lib/notify/digest.js:82` — `srv/lib/digest.js` não existe. | Número de evidência que não reproduz | Corrigido no texto da §4 pela anotação de estado final |
| F13 | 9 | Info | O que se sustenta e o que não pôde ser medido: 549 linhas publicadas em `sustenta-e-nao-medido.md` — 393 afirmações que se sustentam (com `arquivo:linha` dos dois lados) e 156 pontos sem medida, consolidados na §4.3 em 28 itens, do mais decisivo ao menos. Três candidatos que a validação de 2026-09-10 listava **não tinham âncora no material** e o texto diz isso em vez de inventá-la. | A §4.2 diz onde não gastar a próxima revisão | — |
| F14 | 10 | Info | Destinos: 304 achados distribuídos em uma linha cada da §5 — 94 "Correção num PROMPT", 72 "Aceito e declarado", 62 "Guarda executável", 54 "DT", 20 "Endurecimento de norma" e 2 refutados em linha própria. O crítico de coerência pediu 28 trocas e todas foram aplicadas; a maior parte delas ("prosa errada, código certo") migrou de correção para declaração. As DTs viraram 15 registros novos (CONSOLIDADA §26) e 23 reescritas no lugar, e o par sucessor `PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO` nasceu com `Status: Planejamento`. | Cada achado tem destino executável | — |
| F15 | 10 | Baixa | Uma marca de entrega foi corrigida contra o que os agentes propuseram: B76 tinha sido dado como entregue pela concorrente, mas o estado final mostra que `_restoreInstalledContent` **persiste** fora do `_run`, sem busy, com o passo 2 interativo — a entrega concorrente fechou apenas as duas consequências inferidas. Só B9 e B15 ficaram marcados como entregues. | Evita a §5 afirmar correção inexistente | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01 | 10 | A prosa promete o aviso "(conversa de origem excluída)", e o caminho descrito reabre a bifurcada sem cartão e sem aviso; decidir entre expor sinal próprio na projeção ou parar de prometer | Média | Duas saídas legítimas, e a escolha é do operador |
| DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01 | 10 | `AiConsumptionCounters.operationGroup` é gravada e nunca lida; o extrato lê só `ConsumptionCounters` | Média | Dar leitor é entrega de produto; remover a coluna é mudança de schema |
| DT-CTX-CREDENCIAL-ESCOPO-DE-ESCRITA-01 | 10 | A recusa de credencial com escopo de escrita (ADR-0010 r.2) não existe no código | Média | Depende de o Destination Service expor os escopos — só se observa na subaccount do assinante |
| DT-CTX-DEGRADACAO-IA-SEM-CREDITO-01 | 10 | Com crédito `EXHAUSTED` a IA continua gastando; só a cadência do SCAN degrada | Média | Ligar o gate de IA ao saldo tem efeito comercial direto |
| DT-CTX-LIMITE-POR-TENANT-SEM-CODIGO-01 | 10 | O "ajustável por tenant via TenantSettings" que justifica os tetos não tem código | Média | Implementar o override ou mudar a justificativa é decisão comercial |
| DT-CTX-SCAN-JOB-UNICO-SEM-UNIQUE-01 | 10 | "Um único job vivo" depende da tx do request; `Jobs` não tem UNIQUE | Baixa | Restrição de banco com efeito em migração e no caminho de recuperação |
| DT-CTX-EXPORT-PAGINACAO-OFFSET-01 | 10 | O cabeçalho do exporter lista um gatilho para o offset falhar; há outros três | Baixa | Trocar offset por cursor estável é mudança de desenho da exportação |
| DT-CTX-HANDLERS-SEM-APPLY-01 | 10 | Dois serviços com toda a lógica nos `*-service.js`, contra `cap-backend.md` §2.1-2.2, sem exceção declarada | Baixa | Partir 4.600 linhas em módulos de handlers é refactor de porte próprio |
| DT-CTX-RULEVERSIONS-GARANTIA-TRIGGER-01 | 10 | O schema atribui à IA-F4 um trigger HDI para `RuleVersions` que ela não trata, e que não existe | Baixa | Ou alguém assume o trigger, ou o comentário para de prometê-lo |
| DT-CTX-PLANNER-NAO-RECUSA-ADR0012-01 | 10 | O ADR-0012 r.5 manda recusar; o planner degrada para FALLBACK e clampa | Baixa | Recusar muda o que o usuário vê no copiloto |
| DT-CTX-PROVISIONAMENTO-SEM-SEED-01 | 10 | ADR-0007 r.2 inclui seed e content pack nos hooks; o sidecar não tem nenhum dos dois | Baixa | Instalar pack no subscribe toca a decisão de ativação (ADR-0022/0024) |
| DT-CTX-KNOBS-SEM-SCRIPT-VERSIONADO-01 | 10 | Nenhum script versionado edita `TenantSettings`; o runbook manda usar um `diag.js` local inexistente | Baixa | Exige decidir quem executa e com que credencial |
| DT-CTX-LINT-DIVERGE-TEMPLATE-01 | 10 | Duas guardas do `lint:docs` divergem do `mav-cap-template` 1.5.0 sem registro | Baixa | Retropropagar é trabalho em outro repositório, fora do perímetro |
| DT-CTX-NAV-USHELL-SEM-GARANTIA-01 | 10 | `toApp` conta com rejeições que o `d.ts` do ushell não garante | Baixa | Só se mede com sessão no Work Zone — ato do operador |
| DT-CTX-NOTIFY-BINDINGS-SEM-DESTROY-01 | 10 | Seis chamadores criam bindings sem `destroy`, e o contexto abandonado segue em uso quando a releitura falha | Baixa | A permanência no `ODataModel` não foi medida: sem ela não se sabe se é vazamento ou ruído |

As 15 nasceram nos dois registries no mesmo ato ([CONSOLIDADA §26](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md), seção 1 da [PENDENTES](../../debt/DIVIDAS_PENDENTES.md)). Outras 23 DTs já abertas foram **reescritas no lugar**, reduzidas ao que a revisão mediu, e 54 achados no total têm destino DT.
