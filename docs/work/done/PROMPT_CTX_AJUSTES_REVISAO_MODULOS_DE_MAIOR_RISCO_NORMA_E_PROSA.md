# PROMPT — Ajustes da revisão, ONDA 6: norma e prosa

Execute os 20 endurecimentos de norma e as 72 declarações do PLAN aprovado, com consolidações discriminadas, documentação alinhada ao código e evidência de encerramento das ondas.

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — §4.4 (N1–N20), §4.5 (todas as linhas), §7 (ONDA 6 e fecho das ondas) e §8 (etapas 29–32); este PROMPT executa, não re-decide. [Revisão de origem](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência dos ids. [PROMPT_GUIDE](../../process/PROMPT_GUIDE.md) — estrutura e DoD; [DT_GUIDE](../../process/DT_GUIDE.md) — registries e histórico.
**Pré-requisito:** ondas 0–5 concluídas no estado de trabalho autorizado; [GUARDAS](PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_GUARDAS.md) arquivado e Status do PLAN contendo a onda 5 de 2026-09-14.
**Resultado:** cada regra tem sede normativa e referências coerentes; cada declaração tem evidência no arquivo vivo ou registro explícito; as consolidações previstas passam nos testes e recusam as mutações prescritas; CSN permanece igual à partida e o fecho de todos os destinos tem evidência verificável.
**Status (2026-09-16):** concluído — ETAPAs 0–12 executadas; 20 normas e 72 declarações conferidas; três portas verdes; registries sincronizados; PROMPT e PLAN arquivados.

Categoria: **NORMA_E_PROSA** — documentação e consolidação localizada de helpers internos; nenhuma mudança de entidade, fronteira transacional, máquina de estados ou contrato entre serviços. A validação runtime usa helpers e bancadas locais; não exige implantação no DEV.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/destinations.js:64` (`readPositiveIntEnv`), `srv/lib/ai/analysis-planner.js:319` (`extrairJson`) e as sedes normativas da §4.4 do PLAN.
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados como fallback; nenhum kill-switch novo; preservar nomes de serviços, actions, exports consumidos, defaults e vereditos.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-14; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega; as consolidações reutilizam helpers internos e preservam as chamadas de framework já provadas.

8. **Uma sede normativa** — pesquise o acervo antes de cada regra; complete a sede existente e use referência nos espelhos/checklists. Sedes: [cap-backend](../../standards/cap-backend.md), [testing](../../standards/testing.md) e `docs/qualidade-ui.md` na raiz do shell indicada abaixo. Alinhe `docs/plano-padronizacao-ui.md` do shell por referência quando alcançado.
9. **Prosa afirma o código vivo** — use nomes de símbolos e parâmetros; remeça números que o PLAN manda declarar. Preserve os defaults e desfechos; não altere comportamento para tornar verdadeira uma frase antiga.
10. **Histórico e ADRs** — não reescreva evidência arquivada em done/. Em ADR aceita, preserve o corpo e use somente Observações conforme o [README de ADRs](../../architecture/adr/README.md); A77 já alcançado por onda anterior recebe conferência e referência ao resultado existente.
11. **Prova sem autoaprovação** — execute uma bateria por vez; mutações em cópia isolada, baseline verde, caso nomeado, diagnóstico específico e restauração byte a byte. Preserve a árvore de trabalho e os artefatos das ondas anteriores.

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


### Aplicação da autorização do operador nesta entrega

Esta seção incorpora a instrução expressa do operador e prevalece sobre interpretações mais amplas de criticidade do protocolo acima.

- **Pare em finding crítico:** quando continuar depende de decisão do operador, reavaliação do PLAN/PROMPT ou criação de dívida técnica. **Pare em contrato divergente:** quando shape, retorno, interface ou comportamento real contraria o contrato assumido. Registre evidência, impacto e a decisão necessária antes de continuar o trecho dependente.
- Finding corrigível no escopo, sem mudança de contrato, sem redecisão e sem dívida nova: corrija, reprove, registre e prossiga. Número de linha deslocado com o mesmo símbolo/contrato e contagem editorial desatualizada recebem atualização documentada; não são, por si, finding crítico.
- A árvore de trabalho atual foi autorizada como base pelo operador. Inspecione HEAD, diff e blame para distinguir integração e alterações locais; não exija operações Git nem abra DT automaticamente por entregas anteriores ainda não incorporadas ao HEAD. Falta real da entrega ou conflito de contrato mantém a parada.
- Quando faltar ferramenta de tarefas, mantenha uma lista de progresso equivalente. Faça revisão adversarial no agente atual, identificando a limitação; delegação depende de autorização específica.

## Contexto e inventários fechados

Execute os comandos de backend na raiz de `mav-context-engine`. A raiz do repositório shell é `C:/Users/Vinicius/OneDrive - MAV Soluções/Projetos GIT - MAV/mav-context-engine-shell`; os caminhos `apps/`, `tools/`, `docs/qualidade-ui.md` e `docs/plano-padronizacao-ui.md` identificados como shell são relativos a essa raiz. Use `npm.cmd`/`npx.cmd` no PowerShell, sem alterar a política de execução.

A §3.2/F4 e a tabela de ondas citavam 71 declarações; a enumeração efetiva da §4.5 tem **72 ids únicos: 66 com edição/conferência de arquivo e 6 somente de registro**. O PLAN foi corrigido na ETAPA 9 sem excluir nem inventar achado. As 20 normas têm os ids abaixo; a instrução integral de cada item está na §4.4 do PLAN.

| Item | id | Norma | Etapa da sede |
|---|---|---|---|
| N1 | A15 | a bancada real do `cds.test` | 5 |
| N2 | A33 | payload de fila numa sede só | 4 |
| N3 | A71 | o que roda antes do `npm install` | 5 |
| N4 | A102 | comentário cita símbolo, não linha | 4 |
| N5 | A114 | leitura de campo serializado com desfecho declarado | 4 |
| N6 | A115 | helper de ambiente com definição única | 4 |
| N7 | A117 | extração de JSON da resposta do modelo com sede única | 4 |
| N8 | A121 | quando o DML direto no handler é legítimo | 4 |
| N9 | A122 | nomenclatura × contrato OData publicado | 4 |
| N10 | A144 | uma forma de rejeitar em handler com `req` | 4 |
| N11 | B18 | um tratador de erro por contrato | 6 |
| N12 | B20 | retorno de verbo nunca descartado | 5 |
| N13 | B106 | mutação nomeia caso, e o caso responde | 5 |
| N14 | B113 | evidência de ambiente vivo | 5 |
| N15 | B116 | helper de app com sede única | 6 |
| N16 | B121 | busy de página | 6 |
| N17 | B122 | canal único de sucesso | 6 |
| N18 | B126 | filtro "contém" em todo ComboBox | 6 |
| N19 | B137 | a moldura tem fonte única, com uma voz só | 6 |
| N20 | B140 | o que é ação crítica | 6 |

| Grupo | Arquivos/família do PLAN | ids de declaração | Etapa |
|---|---|---|---|
| §4.5.1 | Backend — `srv/` (copiloto e IA) | A46, A47, A49, A50, A51, A52, A53, A54, A56, A57, A72, A141 | 7 |
| §4.5.2 | Backend — `srv/` (regras, extração e integridade) | A59, A78, A143, A23, A64, A65, A66 | 7 |
| §4.5.3 | Backend — `db/schema.cds` | A43, A126, A128, A129 | 7 |
| §4.5.4 | Backend — ADR e suítes | A77, A90, A91, A92, A93 | 7 |
| §4.5.5 | Backend — `docs/api/` | A32, A99, A100, A101, A109, A125 | 7 |
| §4.5.6 | Backend — premissa de PROMPT em execução | A103 | 7 |
| §4.5.7 | Shell — `apps/ctx-onboarding` | B26, B32, B35, B37, B38, B61, B96, B111, B118 | 8 |
| §4.5.8 | Shell — `apps/ctx-matrices` | B31, B33, B36, B135 | 8 |
| §4.5.9 | Shell — `apps/ctx-rules` | B43, B44, B45, B46, B47, B49, B65 | 8 |
| §4.5.10 | Shell — `apps/ctx-notify`, `apps/ctx-runs`, `apps/ctx-sources`, `apps/shared` | B51, B119, B59, B56, B57, B55 | 8 |
| §4.5.11 | Shell — `tools/` (guardas e bancada) | B52, B54, B60, B64, B149 | 8 |
| §4.5.12 | Registro nesta revisão (sem edição de arquivo de produto) | A22, A24, A25, A96, B68, B107 | 9 |

Mantenha no [anexo compartilhado](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/) um roster por id: origem, símbolo/arquivo atual, sede ou declaração, etapa, estado, comando e saída de conferência. Para item já entregue, registre arquivo:linha e evidência da entrega; não o conte como pendente nem o reescreva sem necessidade. Um id com várias âncoras só fecha quando todas forem conferidas.

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura; PLAN, §4.4/§4.5, sedes e todos os alvos de suas linhas.

- [x] Confirme PLAN Planejado/aprovado, onda 5 no Status e GUARDAS em done/. Confira o estado de partida dos dois repositórios com git --no-optional-locks status --porcelain, git log e diff/blame somente leitura para os pré-requisitos.
- [x] Leia a §4.4 e §4.5 inteira; enumere N1–N20 e os 72 ids únicos. Reconfira 66 alvos de arquivo e 6 de registro. Confira cada caminho e localize seu símbolo; registre âncoras atuais antes de editar.
- [x] Confirme a existência das três sedes, PROMPT_GUIDE, README de ADRs, registries de dívida, histórico RESOLVIDA, anexo e csn-antes.json/csn-antes.sha256.
- [x] Confira os helpers reais: readPositiveIntEnv em srv/lib/destinations.js; positiveIntEnv nos consumidores srv/service.js e srv/lib/extract/exporter.js; parseRespostaChat em srv/ai-service.js; extrairJson em srv/lib/ai/analysis-planner.js. Confira os imports, exports e testes consumidores antes da consolidação.
- [x] Confira tools/check-shared.js e tools/check-duplicatas.js no shell, helpers irmãos do ctx-sources, retorno de clicarChat, casos TC-CEN-6 ④ e CP11, fragmentos ShellHeader/UserMenu e seus consumidores. Leia package.json dos dois repositórios para confirmar comandos e cadeias.
- [x] Reconfira itens já alcançados pelas ondas anteriores, inclusive A77, B20/B116 e alterações de contrato documentadas; divergência real aplica a parada definida acima.

### Validação da Etapa 0

**Estática:** todos os caminhos/símbolos localizados e contratos confirmados; roster 20 normas, 72 declarações sem duplicidade, 6 de registro. Registre pré-requisitos em HEAD ou na árvore autorizada sem confundi-los.
**Runtime:** n/a (only static) — somente leitura e inventário.

## ETAPA 1 — Linha de base da onda (Complexidade: Baixa)

**Arquivos:** anexo compartilhado; nenhum arquivo de produto.

- [x] Grave HEAD/status dos dois repositórios e saída integral/exit code de npm.cmd test, npm.cmd run lint e npm.cmd run lint:docs no backend; npm.cmd run lint no shell. Execute serialmente.
- [x] Compile o CSN com npx.cmd cds compile db/schema.cds --to csn; grave bytes e SHA-256 e compare com csn-antes.json/csn-antes.sha256, anteriores à onda 0. Evite corrupção por redirecionamento UTF-16 do PowerShell.
- [x] Registre contagens realmente executadas: referência da onda 5 é backend 68 PASS, 0 FAIL, 1 SKIP opt-in IA e shell 236 casos. Mudança legítima de contagem exige explicação; não retire casos para alcançar o piso.

### Validação da Etapa 1

**Estática:** arquivos de saída, exit codes e hash no anexo; CSN igual ao baseline original.
**Runtime:** npm.cmd test → exit 0, 0 FAIL, SKIP explicitamente justificado; npm.cmd run lint do shell → exit 0, bancada com N ≥ 236 e saída OK — nenhum caso falhou. Registre a saída observada, não a prevista.

## ETAPA 2 — Consolidações backend N6/N7 (Complexidade: Média)

**Arquivos:** srv/lib/destinations.js, srv/service.js, srv/lib/extract/exporter.js, srv/ai-service.js, srv/lib/ai/analysis-planner.js; helpers internos/testes consumidores alcançados.

- [x] N6/A115: reutilize readPositiveIntEnv da sede existente; preserve o nome consumido positiveIntEnv por alias de import quando necessário. Elimine corpos locais duplicados e preserve as superfícies de teste consumidas. Não use renomeação de export público como atalho.
- [x] Acrescente ou amplie a suíte consumidora com '12e5', '1.5', '0x10', vazio, ausente e inteiro válido; entradas inválidas retornam o fallback. Verifique definição única e que cada consumidor efetivamente usa a sede.
- [x] N7/A117: consolide a extração de JSON numa sede interna consumida pelos dois caminhos. Preserve a checagem de answer e o resultado degradado em parseRespostaChat. Use a tabela das 9 entradas da evidência original, incluindo answer numérico e cerca seguida de texto; declare o esperado de cada entrada.
- [x] Execute as duas provas por mutação da tabela abaixo; confira tanto comportamento quanto estrutura para a cópia de ambiente. Se a sede já foi entregue, reprove os consumidores e registre em vez de reconstruir.

| Mutação | Caso que tem de cair | Controle |
|---|---|---|
| M-N6-1: reintroduzir cópia local que aceita '1.5' | TC-N6-UNICA e TC-N6-FRACAO-CONSUMIDOR, a criar/ampliar na suíte consumidora | sem cópia, fallback e sede única aprovam |
| M-N7-1: remover recorte por lastIndexOf da extração delegada | TC-N7-CERCA-TEXTO da tabela de 9 entradas, a criar/ampliar | extração restaurada aprova a tabela inteira |

### Validação da Etapa 2

**Estática:** uma definição do leitor numérico compartilhado, imports reais nos consumidores; uma implementação da extração; node --check em cada JS alterado.
**Runtime:** execute com node a suíte consumidora de ambiente e a de extração identificadas/criadas nesta etapa → Resultado: N passed, 0 failed, exit 0. Cada mutação sai 1 apontando os casos prescritos; cópias restauradas pelo hash. Registre caminhos e comandos exatos no roster antes de marcar a etapa concluída.

## ETAPA 3 — Consolidações e provas shell N11/N12/N15/N17/N19 (Complexidade: Média)

**Arquivos:** apps/shared/api-error.js, apps/shared/base-controller-core.js, tools/test-api-error.js, tools/test-verbos-runtime.js, tools/check-shared.js; helpers irmãos de ctx-sources quando a consolidação prevista ainda estiver pendente; verificação de fragmentos.

- [x] N11/B18 (autorizado pelo operador em 2026-09-14): consolide em ApiError.handle as defesas de Core.fail; preserve retorno, tradução do Core por tradutor recebido, bundle próprio quando não recebido, 401/session-guard, 403/409/410, detalhes técnicos, mensagem do servidor e onConflict. Core.fail delega à sede. Prove os dois pontos de entrada com rede, PT/EN, code/details, retorno, sessão e callback único.
- [x] N17/B122 (mesma autorização): mantenha ApiError.ok como sede e faça Core.toast delegar a ele. Prove emissão de um único toast e ausência de dependência inversa.
- [x] N12/B20: confira relatos retornados por clicarChat no mesmo caso; descarte intencional declara o relato substituto na linha. Replante as mutações M-B-8b/M-B-8c medidas na revisão e registre os casos reais correspondentes.
- [x] N15/B116: confira/conclua a sede dos helpers equivalentes do mesmo app; amplie o selfTest da guarda já existente com dois controllers e um helper recarregar equivalente. Use fixture bruta submetida ao leitor real, nunca resultado pré-calculado.
- [x] N19/B137: prepare a verificação que cobra referência aos fragmentos compartilhados e ausência de cópia local, em cada app. Execute também contra uma cópia com fragmento local reintroduzido.

| Mutação | Caso que tem de cair | Controle |
|---|---|---|
| M-B-8b: throw em onOpenStats sem conversa | TC-CEN-6 ④; confirme o nome atual antes de rodar | handler intacto passa |
| M-B-8c: throw em onSend com envio em voo | CP11; confirme o nome atual antes de rodar | handler intacto passa |
| M-N15-1: helper recarregar equivalente em dois controllers da fixture | TC-N15-DUPLICATA no selfTest, a criar/ampliar | remover uma cópia sai 0 |
| M-N11-1: remover fallback traduzido de erro sem status | TC-N11-REDE nos dois pontos de entrada | técnico fica em details com o código restaurado |
| M-N11-2: remover code de details em 403/409/410 | TC-N11-DETAILS | detalhes restaurados aprovam |
| M-N11-3: remover onConflict | TC-N11-CONFLICT | callback executa uma vez |
| M-N17-1: remover delegação de Core.toast | TC-N17-TOAST-DELEGADO | um toast emitido pela sede |
| M-N19-1: criar cópia local de ShellHeader num app isolado | TC-N19-FRAGMENTO-LOCAL na verificação, a criar/ampliar | referência compartilhada sem cópia sai 0 |

### Validação da Etapa 3

**Estática:** referências reais, helpers consolidados, relatos conferidos; node --check dos JS alterados.
**Runtime:** na raiz do shell, node tools/check-shared.js e a guarda de duplicatas/verificação escolhida → exit 0; node tools/test-verbos-runtime.js → N ≥ 236, OK — nenhum caso falhou, exit 0. Mutantes saem 1 pelo motivo específico e controles saem 0. Documente os comandos exatos dos selfTests e da verificação de fragmentos.

## ETAPA 4 — Normas backend (Complexidade: Baixa)

**Arquivos:** docs/standards/cap-backend.md; comentários/JSDoc de N4/N10 nos alvos do PLAN.

- [x] Entregue N2 e N4–N10 conforme §4.4. Pesquise cada assunto primeiro; complete a sede e faça referências no §11/§12 em vez de reenunciar regras.
- [x] Reúna payload de fila e leitura de campo serializado na §5.10, com desfecho tipado e políticas explícitas dos chamadores conforme N2/N5.
- [x] Declare sede única de helpers com a evidência de N6/N7; delimite DML legítimo por dono/domínio, nomenclatura nominal de serviços publicados e rejeição com envelope direto. Preserve API e conversão oportunista dos call sites, conforme N8–N10.
- [x] N4: corrija as citações apontadas por símbolo; N10: alinhe o JSDoc de asError. Não implemente refatorações adicionais que estes itens classificam como norma.

### Validação da Etapa 4

**Estática:** 8 itens com sede arquivo:linha e referência no roster; node scripts/lint-regra-uma-sede.js → exit 0; referências/nomes confirmados no código.
**Runtime:** n/a (only static) — norma e comentários; as consolidações foram provadas na etapa 2.

## ETAPA 5 — Normas de testes e evidência (Complexidade: Baixa)

**Arquivos:** docs/standards/testing.md; referência em docs/process/PROMPT_GUIDE.md §6.7; espelho por referência na bancada do shell.

- [x] Entregue N1/N3/N12/N13/N14: runner Node por suíte, fixture node-test, SKIP 42 e linha de fecho; delimite pré-install, geradores/probes e devDependencies pelo que de fato roda.
- [x] Declare a conferência de relatos retornados, a correspondência mutação/caso e o registro do desfecho por mutação; use referência à sede em PROMPT_GUIDE e no espelho da bancada.
- [x] Escreva a regra de medição em ambiente vivo com comando, data, condição de re-medida e limpeza dos objetos criados. Não fabrique a origem de medições históricas; cite a limitação já registrada quando a evidência não existe.

### Validação da Etapa 5

**Estática:** 5 itens com sede/referências no roster; node scripts/lint-regra-uma-sede.js → exit 0; nenhum procedimento exige runner que o projeto não usa.
**Runtime:** n/a (only static) — documentação de testes; N12 já foi provado na etapa 3.

## ETAPA 6 — Normas UI (Complexidade: Baixa)

**Arquivos:** docs/qualidade-ui.md e docs/plano-padronizacao-ui.md do shell.

- [x] Entregue N11/N15–N20: um tratador por contrato, helpers por app com sede única, busy de página versus controle, canal de sucesso compartilhado, filtro contém, moldura compartilhada e definição de ação crítica.
- [x] Use os exemplos e exceções exatos do PLAN; confira que os exemplos citam os símbolos atuais. Alinhe os checklists e a verificação rápida às referências compartilhadas e aos controles exercitados na etapa 3.
- [x] Atualize plano-padronizacao-ui por referência à sede quando houver texto do mesmo assunto; não crie uma segunda regra nem amplie o comportamento por uma correção editorial.

### Validação da Etapa 6

**Estática:** 7 itens com sede/referências no roster; todas as verificações rápidas executadas com saída registrada; links do shell resolvíveis e sem regra duplicada na revisão manual.
**Runtime:** n/a (only static) — normas e exemplos; provas de helpers/fragmentos executadas na etapa 3.

## ETAPA 7 — Declarações backend (Complexidade: Baixa)

**Arquivos:** todos os alvos de §4.5.1–§4.5.6 do PLAN: srv/, db/schema.cds, suítes, docs/api/ e o PROMPT ativo de afinidade.

- [x] Para cada id do inventário, leia o código de todas as âncoras e escreva/confira a declaração prevista. Corrija comentários/JSDoc/cabeçalhos/logs e requests pelo contrato atual; preserve execução, mensagens contratuais e shape.
- [x] Faça A77 conforme a diretiva de ADR; para A103, registre o finding na tabela do PROMPT de afinidade em curso, respeitando P8. Não execute nem redecida aquela entrega.
- [x] Declare parâmetros e invariantes em vez de contagens temporárias quando prescrito. Para número explicitamente pedido pelo item, remeça e registre a evidência atual.
- [x] Registre por id arquivo:linha, trecho escrito e comando de conferência. Mesmo item já entregue exige evidência atual; não escreva comentário falso se a premissa tiver mudado.

### Validação da Etapa 7

**Estática:** 35 ids conferidos, todas as âncoras cobertas, sem alteração de comportamento; node --check dos JS alcançados e CSN igual à partida para comentários em CDS.
**Runtime:** n/a (only static) — somente declarações e diagnóstico; comportamento validado pela bateria final.

## ETAPA 8 — Declarações shell (Complexidade: Baixa)

**Arquivos:** todos os alvos de §4.5.7–§4.5.11: apps/ctx-onboarding, ctx-matrices, ctx-rules, ctx-notify, ctx-runs, ctx-sources, apps/shared e tools/.

- [x] Confira cada uma das 31 declarações em todas as âncoras listadas, incluindo sedes compartilhadas e dublês; escreva somente o texto fiel ao contrato existente.
- [x] Preserve comportamento dos controles, ênfase de confirmação, fallback de navegação, teto do paginador, carimbo de idioma e propriedades de view. Limitação ligada a DT existente continua com sua DT; esta onda não transforma a declaração em decisão de UX.
- [x] Remova referência temporal desnecessária em prosa viva; onde o item pede a data do fato histórico, mantenha a evidência no registro de execução e confira sua origem.
- [x] Atualize diagnóstico da guarda pelo que o leitor aceita, sem relaxar o leitor. Registre arquivo:linha e conferência por id; execute a sincronização/build prevista pela cadeia do shell para manter o artefato servido em dia com os arquivos alterados.

### Validação da Etapa 8

**Estática:** 31 ids conferidos com todas as âncoras; JS/XML/properties válidos e referências por símbolo resolvidas; nenhum controle teve comportamento alterado por declaração.
**Runtime:** n/a (only static) — comentários e diagnósticos; sincronização/build e bancada serão conferidos na etapa 11.

## ETAPA 9 — Seis declarações de registro (Complexidade: Baixa)

**Arquivos:** este PROMPT, §3/nota de fecho do PLAN; referências à evidência congelada da revisão.

- [x] Registre A22/A24/A25/A96/B68/B107 no lugar de leitura previsto, usando a tabela de findings deste PROMPT e a nota do PLAN. Aponte o finding histórico já existente quando presente, sem reescrever o PROMPT/revisão arquivados.
- [x] Preserve os discriminadores e limitações descritos na §4.5.12; diferencie detector que não mordeu de comportamento aprovado. Não crie edição artificial de produto para os 6 itens.
- [x] Atualize a contagem editorial F4/onda 6 de 71 para 72, com a enumeração verificada, sem alterar destinos ou incluir achado novo.

### Validação da Etapa 9

**Estática:** 6 ids com registro e referência; total de declarações 35 + 31 + 6 = 72, sem duplicidade e sem edição retroativa da evidência arquivada.
**Runtime:** n/a (only static) — registro e contagens editoriais.

## ETAPA 10 — Publicação da evidência das ondas (Complexidade: Baixa)

**Arquivos:** anexo compartilhado, seu README.txt e docs/INDEX.md gerado.

- [x] Publique em Markdown a navegação/evidência das ondas 0–6 conforme etapa 31 do PLAN: título, resumo, links para saídas integrais, comandos, vereditos e hashes. Preserve os arquivos brutos; não transcreva previsão como resultado.
- [x] Publique o roster de execução com 20 normas, 72 declarações e desfecho/caso de cada mutação efetivamente executada. Use nomes de arquivo onda6-... sob o anexo; mantenha README.txt em dia.
- [x] Execute npm.cmd run gen:index e npm.cmd run lint:docs; corrija links pela sede real. Registre armadilha nova comprovada em docs/standards/pitfalls.md quando houver.

### Validação da Etapa 10

**Estática:** documentos .md navegáveis, resultados completos referenciados, índice gerado em dia e lint:docs exit 0.
**Runtime:** n/a (only static) — publicação documental da evidência.

## ETAPA 11 — Revisão adversarial e fecho consolidado (Complexidade: Média)

**Arquivos:** somente leitura/execução e correções justificadas no escopo; anexo para resultados.

- [x] Aplique a skill revisor-adversarial do projeto no agente atual: tente refutar sede única, verdade de cada declaração, uso real dos helpers e discriminação dos testes. Registre a revisão e seus findings; corrija e reprove os não críticos, pare pelos critérios do operador quando aplicável.
- [x] Execute serialmente npm.cmd test, npm.cmd run lint e npm.cmd run lint:docs no backend; npm.cmd run lint e node tools/test-verbos-runtime.js no shell, incluindo check:ws/check:deps/check:apps/check:front, dist e MBT exigidos pela cadeia.
- [x] Execute node scripts/lint-regra-uma-sede.js e compile o CSN novamente. Compare SHA-256/bytes à partida da onda 0; não aceite comparação só contra o começo da onda 6.
- [x] Reexecute os laços de roster do PLAN/revisão para Correção, Guarda, Norma, Declaração e fronteira DT. Compare conjuntos reais, não só números narrativos: todo id deve apontar entrega ou registro; a fronteira deve conferir os 54 ids. Explique divergências editoriais por conjunto e não exclua id para fechar a conta.
- [x] Confirme nenhuma prova faltante ou mutação sobrevivente sem tratamento; não repita as baterias já verdes sem mudança ou preocupação nova que justifique.

### Validação da Etapa 11

**Estática:** lint e lint:docs exit 0, CSN idêntico ao original; diferenças de conjuntos vazias; 20 normas e 72 declarações cobertas; fronteira com fim: 54 ids conferidos; revisão registrada.
**Runtime:** backend npm.cmd test → exit 0 e 0 FAIL; SKIP opt-in explicitado e sem regressão contra a base. Shell node tools/test-verbos-runtime.js → N ≥ 236 caso(s), OK — nenhum caso falhou, exit 0. Todas as provas prescritas têm caso/diagnóstico real de falha e controle verde; registre stdout/exit code efetivos.

## ETAPA 12 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** registries docs/debt/, docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md, este PROMPT, PLAN compartilhado e docs/INDEX.md.

- [x] Faça o inventário de PENDENTE-CONSUMIDOR e símbolos novos nos dois repositórios. Marcador desta frente é consumido ou removido; marcadores de outras frentes ficam listados com dono. Execute node scripts/check-exports-sem-consumidor.js --diff HEAD e trie as alterações anteriores com o baseline de partida para atribuir corretamente a esta onda.
- [x] Acrescente seção dedicada a este PROMPT no histórico RESOLVIDA com marco, origem, contagens, hashes e estado final. Remova dos registries ativos somente DT realmente fechada, nunca por ter sido apenas declarada nesta onda.
- [x] Dívida nova exige a parada previamente definida; após decisão expressa do operador, registre-a nos dois registries com prioridade, gatilho e evidência. Não abra dívida automática por SKIP opt-in esperado ou arquivo de pré-requisito fora do HEAD autorizado.
- [x] Marque checklists somente após evidência verde; atualize Status e nota de fecho do PLAN. Arquive este PROMPT com as três portas atravessadas e registries sincronizados. Como esta é a última onda, arquive também o PLAN se o fecho global e todos os irmãos estiverem concluídos; caso contrário, mantenha-o ativo com pendência explícita.
- [x] Corrija links relativos após mover os documentos, execute npm.cmd run gen:index e npm.cmd run lint:docs. Pendência real de runtime mantém documento ativo; não declare fechamento completo sem a prova.

### Validação da Etapa 12

**Estática:** inventário sem sobra desta frente; registries coerentes; seção dedicada no histórico; arquivos em uma única pasta, links válidos e lint:docs exit 0. PLAN arquivado somente com fecho global demonstrado.
**Runtime:** n/a (only static) — registros e arquivamento; a porta runtime foi atravessada nas etapas 2/3/11.

## Resumo de Etapas

| Etapa | Descrição | Complexidade |
|---|---|---|
| 0 | Premissas, autorização e rosters | Baixa |
| 1 | Linha de base e CSN | Baixa |
| 2 | Consolidações backend e provas N6/N7 | Média |
| 3 | Consolidações e provas shell N11/N12/N15/N17/N19 | Média |
| 4 | Oito normas backend | Baixa |
| 5 | Cinco normas de testes | Baixa |
| 6 | Sete normas UI | Baixa |
| 7 | 35 declarações backend | Baixa |
| 8 | 31 declarações shell | Baixa |
| 9 | Seis declarações de registro | Baixa |
| 10 | Anexos das ondas e índice | Baixa |
| 11 | Revisão e fecho global | Média |
| 12 | Registries e arquivamento | Trivial |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12; validação verde autoriza a etapa seguinte automaticamente.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção/evidência |
|---|---|---|---|---|---|
| F-NP-01 | Redação | Info — corrigido | F4/tabela de ondas citava 71; §4.5 enumera 72 ids únicos | Resumo omitia uma unidade na contagem | [ETAPA 9](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa9-registros.md): roster 72/72, F4 e onda 6 corrigidos para 72, sem mudança de destino |
| F-NP-02 | 0 | Crítico — contrato divergente | N11/B18 determina ApiError.handle como sede e delegação de Core.fail; os módulos reais continuam com corpos e respostas distintos: erro sem status mostra fallback no Core e mensagem técnica em ApiError; 403/409 só levam code a details no Core | A ETAPA 6 autoriza texto de norma, mas falta consolidação executável para satisfazer a regra; delegação direta perderia as defesas do Core | Decisão do operador em 2026-09-14: consolidação e testes autorizados; [prova e proposta](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa0-contrato-divergente.md). Proposta: incluir consolidação em etapa de código anterior às normas, preservando o contrato robusto do Core e cobrindo tradução, retorno, 401/403/409/410, rede e onConflict; implementado e provado na ETAPA 3, mutação correspondente saiu 1 e controle restaurado 0 (`onda6-shell-provas.json`) |
| F-NP-03 | 0 | Crítico — reavaliação do PLAN | N17/B122 ordena ApiError.ok delegando ao helper do Core; Core já importa ApiError e os dois chamam MessageToast.show diretamente | Importar Core em ApiError para cumprir a direção prescrita introduziria ciclo AMD; escrever só a norma deixa sua exigência sem implementação | Decisão do operador em 2026-09-14: direção Core.toast → ApiError.ok e provas autorizadas; mesma [prova e proposta](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa0-contrato-divergente.md). Proposta: ApiError.ok mantém a sede do toast, Core.toast delega a ApiError.ok; ajustar a direção de N17 no PLAN/PROMPT e provar emissão única; implementado e provado na ETAPA 3, mutação correspondente saiu 1 e controle restaurado 0 (`onda6-shell-provas.json`) |
| F-NP-04 | 1 | Baixa — corrigido no escopo | Baseline: 67 PASS, 1 FAIL, 1 SKIP; TC-GRD-P4 exigia GUARDAS na pasta ativa depois de arquivado | A suíte vinculava contagem atual a documento histórico | Fixture isolada com alvo de contagem 1 e controle errado 2; baseline corrigido: 68 PASS, 0 FAIL, 1 SKIP; saídas originais preservadas no anexo |
| F-NP-05 | 6 | Contrato divergente — resolvido por decisão documental | N16 prescrevia Core.setBusy para controle pontual; o método real recebe só bBusy e ocupa this.getView() | Exemplo que o use para alvo pontual afirmaria um contrato inexistente | Operador aprovou em 2026-09-15 a [redação proposta e prova](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-n16-ajuste-proposto.md): setBusy do próprio controle, alcance de Core declarado, sem mudança de código ou DT nova |
| F-NP-06 | 2/3 | Baixa — corrigido no escopo | Bancadas isoladas exigiram limpeza dos temporários; nova suíte precisava também do fecho aceito pela guarda, e a consolidação deslocou oito âncoras do registro de ambiente | Falhas de validação de bancada/documentação | Temporários próprios removidos e limpeza incluída nos runners; fecho compatível mais Resultado; oito âncoras re-medidas. `onda6-parada-n16-helpers.txt`: 19 passed, 0 failed; `onda6-parada-n16-lint-corrigido.txt`: exit 0 |
| F-NP-07 | 6/7 | Baixa — corrigido no escopo | Lint do shell leu snapshots históricos de `docs/work/anexos` como JS ativo; a fixture do link home usava sete argumentos AMD após a remoção de uma dependência; duas âncoras UI e uma âncora de env deslocaram | Validação geral não completava | ESLint passou a ignorar `docs/**`, fixture ajustada aos seis argumentos, âncoras re-medidas; [provas da ETAPA 6](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa6-normas.md) e [ETAPA 7](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa7-declaracoes.md): ambos os lints saíram 0 |
| F-NP-08 | 8 | Baixa — corrigido no escopo | Declarações em XML deslocaram duas referências de linha em `docs/qualidade-ui.md` | `check-ancoras` acusou `Wizard.view.xml:270` e `RuleObjectPage.view.xml:403` | Símbolos re-medidos em 271 (`IllustratedMessage`) e 404 (`noDataText`); [lint shell integral](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-shell-lint-etapa8.log) saiu 0 |
| F-NP-09 | 9 — A22 | Registro — especificação histórica | [M-A-2 da revisão arquivada](PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md) troca a regex NCLOB, mas não planta violação em `srv/`: 0 antes e 0 depois | TC-GRD-15 não discrimina essa mutação | O discriminador é M-A-2 **com violação plantada** (MP33); [TC-GRD-15b](../../../test/lib/test-lob-predicate-guard.js) acusa a regex mutada. Registro aqui, sem editar a revisão arquivada |
| F-NP-10 | 9 — A24 | Registro — ordem do caso | M-A-8 (abort multipart) alcança [TC-E1 abs](../../../test/integration/test-extraction-pipeline.js) antes de TC-E5 abort | Em `npm test`, `PER_SUITE_TIMEOUT_MS` gera FAIL sem nome do caso, embora TC-E5 também dependa do abort | A ordem correta e o timeout ficam registrados; o [F3 histórico](PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md) conserva a saída original |
| F-NP-11 | 9 — A25 | Registro — discriminador da probe | Os três cenários da probe arquivada fixam `metric:'count'`; M-A-13 altera `distinctCount` e não atravessa esse ramo | A probe não discrimina a M-A-13 | Uma mutação no ramo `count` do classifier é o par correto, coberto por [TC-AGG-9](../../../test/integration/test-aggregate-flow.js); a conclusão histórica de probe sem asserção permanece, com motivo preciso |
| F-NP-12 | 9 — A96 | Registro — âncora histórica | [F9 da IA_CONVERSA](PROMPT_CTX_IA_CONVERSA.md) cita `turnoPersistido` em `ai-service.js:511-522/:662/:864` | Em `a9b1e5c` esse símbolo não existe: a função é `arbitrarClientTurnId:602`; nenhuma guarda da cadeia confere a prosa arquivada | A divergência fica neste registro e na §3 do PLAN; documento arquivado preservado |
| F-NP-13 | 9 — B68 | Registro — detector D10 | No assistente, `/selectedPackId` é escrito por handlers; a view lê `wiz>/matrix` sem binding TwoWay | A forma TwoWay do detector D10 não mordeu a escrita dupla observada | Classificada como handler × handler na §3/fecho do PLAN; não atribuir ao binding um efeito que não teve |
| F-NP-14 | 9 — B107 | Registro — detector D12(c) | O instrumento mede `catch` que **engole** pelo corpo (`scripts/medir-risco-revisao.js:catches`); a medida histórica é 11 + 11 de 33 blocos | Nas 12 suítes há 28 `catch` e nenhum engole asserção | A §3 do PLAN conserva os dois denominadores e não interpreta o contador como fuga de asserção |

Preencha novas linhas durante a execução; cada correção informa comando, saída e arquivo:linha. Para finding crítico ou contrato divergente, registre a parada e decisão necessária.


### Dívida Técnica

Nenhuma dívida nova na redação. Durante a execução, criação de DT exige a parada definida pelo operador; registre somente após a decisão, em ambos os registries ativos.

## RELATÓRIO FINAL

Informe ETAPAs 0–12 concluídas ou o bloqueio concreto; findings corrigidos e decisões pendentes; 20 normas e 72 declarações com cobertura; consolidações e desfecho de cada prova; comandos, exit codes e contagens das três portas; CSN preservado; estado dos registries e do par. Operações Git são exclusivas do operador e não integram a execução.
