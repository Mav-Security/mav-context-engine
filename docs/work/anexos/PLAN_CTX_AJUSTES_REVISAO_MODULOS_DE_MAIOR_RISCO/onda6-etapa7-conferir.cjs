'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../..');
const alvos = {
  A46: [['srv/lib/errors.js', 'Ler e CONTINUAR são portas diferentes'], ['srv/ai-service.cds', 'VISIBILIDADE (PLAN §3.6): todo papel'], ['srv/ai-service.cds', 'VISIBILIDADE: **do dono, sem exceção.**'], ['srv/ai-service.js', 'VISIBILIDADE POR DONO — SEM EXCEÇÃO']],
  A47: [['srv/ai-service.cds', 'Manutenção da conversa — duas actions públicas'], ['srv/ai-service.js', 'O handler escreve `AiTraces`'], ['srv/lib/retention.js', 'AiConversations']],
  A49: [['srv/ai-service.js', 'Até QUATRO gerações no 1º turno'], ['srv/lib/ai/analysis-planner.js', 'recebe `{promptTokens, completionTokens}` do planner'], ['srv/lib/errors.js', 'até quatro chamadas no primeiro turno'], ['srv/lib/errors.js', 'até quatro gerações no primeiro']],
  A50: [['srv/ai-service.js', 'FILTERED zera somente o uso da resposta'], ['srv/lib/ai/orchestration.js', 'const gasto = usageDeErro(err)']],
  A51: [['srv/ai-service.js', '`em_voo` — defesa para pergunta persistida'], ['srv/ai-service.js', "if (!resposta) return { estado: 'em_voo' }"]],
  A52: [['srv/lib/errors.js', 'escopo inválido e conversa ausente/alheia'], ['srv/lib/errors.js', '`tx0` recusa a chave alheia'], ['srv/ai-service.js', 'tx0 · FAST-PATH DE IDEMPOTÊNCIA']],
  A53: [['srv/lib/errors.js', 'fallback sai em inglês daqui']],
  A54: [['srv/lib/ai/metering.js', 'Duas escritas síncronas no FECHO'], ['srv/lib/ai/orchestration.js', 'await emTxCurta(cds, tenant, (tx) => metering.record']],
  A56: [['srv/ai-service.cds', 'escopo próprio herdado pelos três role templates'], ['xs-security.json', '"role-templates"']],
  A57: [['srv/lib/ai/analysis-planner.js', 'REGISTRAR entradas e implementar as duas pontas'], ['srv/lib/ai/analysis-planner.js', 'function validarInventario'], ['srv/lib/ai/context-builder-scoped.js', 'if (spec.view === INVENTORY_VIEW) return inventario']],
  A72: [['srv/lib/tenant-plan.js', '@returns {Promise<string|null>}'], ['srv/lib/tenant-plan.js', 'async function limitsFor']],
  A141: [['srv/lib/platform-reader.js', 'plano do tenant desconhecido (sem limite comercial aplicado)'], ['srv/lib/tenant-plan.js', 'plano DESCONHECIDO']],
  A59: [['srv/service.js', '`revertRule` republica o snapshot'], ['srv/service.js', '`checkSourceDestination` usa `srv/connectors/check.js`'], ['srv/service.js', '`ensureManagedMatrix` é a sede do pack-sync']],
  A78: [['srv/service.js', '`req.reject` lança no CAP 10'], ['srv/service.js', 'o `return true` após a recusa é defesa']],
  A143: [['srv/service.js', 'Evento fora da janela de `occurredAt`'], ['srv/service.js', "if (windowFrom) query = query.where"]],
  A23: [['srv/lib/referential-integrity.js', 'pai gravável sem action própria'], ['srv/lib/referential-integrity.js', '`AiConversations`, o mapa classifica'], ['srv/lib/referential-integrity.js', "parent: 'mav.context.AiConversations'"]],
  A64: [['srv/lib/referential-integrity.js', 'Pais e arestas vêm de `CHILD_EDGES`'], ['srv/lib/referential-integrity.js', 'Escopo de conversa (IA-F1c): ANULA a FK']],
  A65: [['srv/lib/extract/janitor.js', 'sede da exclusão por expiração'], ['db/schema.cds', 'o janitor é a sede da exclusão por expiração'], ['srv/connectors/archive.js', 'await deps.storage.deleteObject(probeKey, target)']],
  A66: [['srv/lib/classifier.js', 'TAMANHO DO CONJUNTO lido de'], ['srv/lib/classifier.js', 'valorAtual = tamanhoConjunto']],
  A43: [['db/schema.cds', '`title` é gerado por IA no primeiro turno'], ['db/schema.cds', 'IA no 1º turno se AI_CHAT_TITLE_GENERATED'], ['srv/ai-service.js', "readBoolEnv('AI_CHAT_TITLE_GENERATED', true)"]],
  A126: [['db/schema.cds', 'todo papel, inclusive Admin/TenantAdmin, só lê'], ['srv/ai-service.js', "this.before('READ', 'AiConversations'"]],
  A128: [['db/schema.cds', 'Consumo por período (P8): alimentado pelo executor'], ['srv/lib/extract/exporter.js', "const COUNTERS = 'mav.context.ConsumptionCounters'"], ['srv/lib/credit.js', 'Débitos mensais a partir das linhas de `ConsumptionCounters`'], ['srv/service.js', '429: teto DIÁRIO, contado nas execuções do dia']],
  A129: [['db/schema.cds', 'Lease detido por outra execução pula esta fonte'], ['srv/lib/classifier.js', 'stats.skippedByLease = true']],
  A77: [['docs/architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md', 'A comparação de fotografias nunca vive na regra'], ['docs/architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md', 'Estado persistido']],
  A90: [['test/lib/test-service-unit.js', '`srv/service.js` concentra handlers']],
  A91: [['test/integration/test-ai-e2e.js', 'SKIP e exit 42'], ['test/integration/test-ai-e2e.js', 'process.exit(42)']],
  A92: [['test/lib/test-ia-conversa.js', 'TC-IAC2-43 e TC-IAC2-44 capturam'], ['test/lib/test-ia-conversa.js', 'async function comLogDeErro']],
  A93: [['test/lib/test-ia-conversa.js', 'TETOS_DA_BANCADA'], ['test/lib/test-ia-conversa.js', 'model_name deve ser igual em todas as operações de porTeto']],
  A32: [['docs/api/07_IA_Copiloto.md', 'Leitura aqui é do dono, sem exceção de papel'], ['docs/api/requests/ia.http', 'A leitura de conversa e trace é só do dono']],
  A99: [['docs/api/07_IA_Copiloto.md', 'planner (incluindo uma retentativa']],
  A100: [['docs/api/07_IA_Copiloto.md', 'Toda operação de geração do registry declara'], ['srv/lib/ai/model-policy.js', 'CONTENT_SAFETY_ESTRITO']],
  A101: [['docs/api/07_IA_Copiloto.md', '`RETENTION_FINDINGS_DAYS` (default 180 dias)'], ['docs/api/requests/ia.http', 'default 180 dias'], ['srv/ai-service.js', 'adiando o expurgo por `RETENTION_FINDINGS_DAYS`']],
  A109: [['docs/api/requests/ia.http', 'AI_CHAT_TITLE_GENERATED (default true)'], ['srv/ai-service.js', "readBoolEnv('AI_CHAT_TITLE_GENERATED', true)"]],
  A125: [['docs/api/07_IA_Copiloto.md', '`ai_chat_content_filtered` + texto pronto'], ['docs/api/requests/ia.http', 'preenchidos (ai_chat_content_filtered)'], ['srv/ai-service.js', "'ai_chat_content_filtered'"]],
  A103: [['docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md', '| F25 | Info — inventário re-medido'], ['srv/connectors/ingest.js', 'await deps.classify(db'], ['srv/connectors/archive.js', 'await deps.classify(db'], ['srv/connectors/watchdog.js', 'await classify(db']]
};
const rosterPath = path.join(__dirname, 'onda6-declaracoes-roster.json');
const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
const esperado = roster.slice(0, 35).map(x => x.id);
if (esperado.length !== 35 || esperado.some(id => !alvos[id]) || Object.keys(alvos).length !== 35) throw Error('inventário backend diverge de 35 IDs');
const prova = [];
for (const id of esperado) {
  const encontrados = alvos[id].map(([rel, needle]) => {
    const linhas = fs.readFileSync(path.join(root, rel), 'utf8').split(/\r?\n/);
    const pos = linhas.findIndex(linha => linha.includes(needle));
    if (pos < 0) throw Error(id + ': âncora ausente ' + rel + ' :: ' + needle);
    return { arquivo: rel, linha: pos + 1, trecho: linhas[pos].trim(), comando: 'rg -n -F ' + JSON.stringify(needle) + ' ' + rel };
  });
  prova.push({ id, alvos: encontrados });
}
const norma = JSON.parse(fs.readFileSync(path.join(__dirname, 'onda6-normas-roster.json'), 'utf8'));
const concluido = norma.find(x => x.id === 'N1').estado;
for (const item of prova) {
  const r = roster.find(x => x.id === item.id);
  r.estado = concluido;
  r.sede = item.alvos[0].arquivo + ':' + item.alvos[0].linha;
  r.trecho = item.alvos[0].trecho;
  r.prova = 'onda6-etapa7-declaracoes.json';
  r.alvos = item.alvos.map(x => x.arquivo + ':' + x.linha);
  r.comando = 'node docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa7-conferir.cjs';
}
fs.writeFileSync(path.join(__dirname, 'onda6-etapa7-declaracoes.json'), JSON.stringify(prova, null, 2) + '\n', 'utf8');
fs.writeFileSync(rosterPath, JSON.stringify(roster, null, 2) + '\n', 'utf8');
console.log('ETAPA 7: ' + prova.length + ' IDs, ' + prova.reduce((n, x) => n + x.alvos.length, 0) + ' âncoras conferidas');
