# Estado da execução — PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO
registrado em: 2026-09-11T01:47:30-0300

## 0.1 git
backend HEAD aa93281
 D docs/work/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md
 D docs/work/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md
 M _i18n/messages.properties
 M _i18n/messages_en.properties
 M _i18n/messages_pt.properties
 M db/schema.cds
 M docs/INDEX.md
 M docs/api/00_Contrato_de_Erro.md
 M docs/api/01_Motor_de_Regras.md
 M docs/api/07_IA_Copiloto.md
 M docs/api/openapi/ai-assist.v1.json
 M docs/api/requests/01_motor_de_regras.http
 M docs/api/requests/ia.http
 M docs/debt/DIVIDAS_PENDENTES.md
 M docs/debt/DIVIDAS_REPRESADAS.md
 M docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md
 M docs/features/01_Regras_Versoes_Matrizes.md
 M docs/process/REVIEW_GUIDE.md
 M docs/runtime/ENVIRONMENT_PARAMS.md
 M docs/standards/pitfalls.md
 M docs/work/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md
 M docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md
 M docs/work/done/PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md
 M docs/work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md
 M docs/work/done/PROMPT_CTX_COPILOT_REFINO.md
 M srv/ai-service.cds
 M srv/ai-service.js
 M srv/connectors/scan.js
 M srv/connectors/watchdog.js
 M srv/lib/ai/context-builder-scoped.js
 M srv/lib/ai/model-policy.js
 M srv/lib/classifier.js
 M srv/lib/content-packs.js
 M srv/lib/destinations.js
 M srv/lib/errors.js
 M srv/lib/matrices.js
 M srv/lib/pack-sync.js
 M srv/lib/referential-integrity.js
 M srv/lib/retention.js
 M srv/lib/rule-definition.js
 M srv/packs/btp-auditlog-corpus.v1.json
 M srv/service.cds
 M srv/service.js
 M test/integration/test-ai-chat-surface.js
 M test/lib/test-env-registry.js
 M test/lib/test-ia-conversa.js
 M test/lib/test-matrices.js
 M test/lib/test-pack-sync.js
 M test/lib/test-retention-coverage.js
 M test/lib/test-retention.js
 M test/lib/test-rule-dsl.js
?? docs/work/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md
?? docs/work/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md
?? docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md
?? docs/work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md
?? docs/work/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md
?? docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/
?? docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/
?? docs/work/done/PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md
?? docs/work/done/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md
?? docs/work/done/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md
?? docs/work/done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md
?? docs/work/done/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md
?? docs/work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md
?? scripts/medir-risco-revisao.js
?? scripts/probe-afinidade-runtime.js
?? scripts/probe-copilot-titulo-runtime.js
?? srv/ai/prompts/chat-branch.v1.md
?? srv/ai/prompts/chat-scoped.v2.md
?? srv/ai/prompts/chat-title.v1.md
?? test/integration/test-rule-affinity.js

shell HEAD 146810e
 M apps/shared/css/base.css

## 0.1 hashes (docs/INDEX.md e docs/work/*.md, fora os arquivos do próprio par)
ef82f4e68a0343ef617c4ee9f46864dad5be661627036c8bba64ad1b6a79797b *docs/INDEX.md
153972cb153fe765f1a173034090629c2f0eb10f3ef55244545807a22a17b6fe *docs/work/PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md
027c670be59b7fe1d68f7fef705a0531e838673a693b3d8cedf6d2b8924d1cea *docs/work/PLAN_CTX_INGESTAO_S4_PUSH.md
372fdfc45a77838726ca20e3ade8821bb65d8f207eba4630588f0780650a4495 *docs/work/PLAN_CTX_MASTER.md
13cf6872f2197a590b74bf8b84592ad744ed09699db406877fc64b55ad65c0c8 *docs/work/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md
803d90d7f9a9f1a422ad565f5a71de269216f2e1191f8bf4ba22ecfd75b0822c *docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md
dedb949142fe27eb75b4e745f1f9dcceaae365bda0478ce0ab669db4a47ca183 *docs/work/PROMPT_CTX_INGESTAO_S4_PUSH.md
b85160a8d7922a3dd7cfbb9f431bd7ca22a42de88453def35750e0b26ffe3ce0 *docs/work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md
c2dcb92bdde807980a6300de33fcd97f121d1bea5aacfc900cd9f233bd6a8d5f *docs/work/README.md

## 0.2 delta zero
backend: diff vazio de 'sed 1,3d' contra medicao-backend-2026-09-11.md
shell: diff vazio de 'sed 1,3d' contra medicao-shell-2026-09-11.md

## 0.3 cópia congelada
cópia congelada: C:\Users\Vinicius\AppData\Local\Temp\claude\c--Users-Vinicius-OneDrive---MAV-Solu--es-Projetos-GIT---MAV\f8165c02-1d6e-4026-9b00-73f7fe016509\scratchpad\snap
robocopy /E /XD mta_archives (+ as 9 junções node_modules/ctx-* do shell excluídas por caminho); backend 32441 arquivos, shell 19060, 0 falhas; links reais na cópia: 0
manifesto sha256 (backend: srv db mtx test scripts tools _i18n app = 177 arquivos; shell: apps tools approuter = 6196 arquivos): diff vivo × cópia vazio
git status --porcelain | sort: cópia = vivo nos dois repositórios

## 0.4 cópia de mutação
cópia de mutação: C:\Users\Vinicius\AppData\Local\Temp\claude\c--Users-Vinicius-OneDrive---MAV-Solu--es-Projetos-GIT---MAV\f8165c02-1d6e-4026-9b00-73f7fe016509\scratchpad\mut
manifesto mut × congelada: backend diff=0, shell diff=0; links reais: 0

## 0.5 instrumento e referências
medir-risco-revisao na cópia congelada = no vivo (diff vazio de 'sed 1,3d', backend e shell)
referências presentes: ../sentinel-shell/apps/admin_matrix ../sentinel/srv ../mav-cap-template/TEMPLATE_VERSION

ETAPA 0 validada em 2026-09-11T01:53:59-0300
