'use strict';

/**
 * retention.js — expurgo por janela das tabelas do tenant.
 *
 * ══ POR QUE ISTO EXISTE ═══════════════════════════════════════════════════
 * Até aqui NENHUMA tabela do tenant tinha housekeeping: só os bytes do Object
 * Store expiravam (`extract/janitor.js`). `Events`, `Findings`, `Jobs`,
 * `Notifications` e `ConsumptionCounters` cresciam para sempre no container
 * HANA de cada assinante — custo, full scans cada vez mais lentos no worker e
 * dado pessoal guardado além do necessário.
 *
 * ══ AS DUAS REGRAS QUE GOVERNAM ESTE ARQUIVO ══════════════════════════════
 * 1. **Declarar é ligar.** O executor ITERA `RETENTION_OWNED`. Não existe uma
 *    segunda lista de "fios" a esquecer: entrar no mapa é entrar no expurgo.
 *    Entidade nova no CSN sem entrada em UM dos dois mapas quebra
 *    `test/lib/test-retention-coverage.js` nomeando-a.
 * 2. **Expurgo é JOB da fila única** (ADR-0016), nunca `setInterval`: assim
 *    ganha claim atômico, lease, teto de runtime, backoff e linha em `JobRuns`.
 *    A política aqui só ENFILEIRA (barata, idempotente); quem apaga é o
 *    executor, sob posse.
 *
 * ══ A ORDEM DE DECLARAÇÃO É A ORDEM DE EXPURGO (não reordenar sem ler) ═════
 * `AiMessages` → `AiTraces` → `AiConversations` → `Findings` → `Notifications`
 * → `Events` → `Jobs` → contadores.
 *   • A cadeia da IA sai de fora para dentro: a mensagem referencia o trace e a
 *     conversa; o trace referencia o achado e a conversa. Assim cada DELETE
 *     encontra vazio o conjunto que o referenciava, e a conversa — que é o que
 *     dá sentido às outras duas — é a última a sair.
 *     Esta ordem é também o que dá SENTIDO ao anti-join de `AiConversations`:
 *     quando ele roda, as mensagens vencidas já saíram no passe anterior — então
 *     "a conversa ainda tem mensagem" significa "ainda tem mensagem VIVA". Com a
 *     ordem invertida o anti-join reteria toda conversa que um dia teve mensagem,
 *     e o expurgo da entidade viraria código morto.
 *   • `Notifications.findings` é **Composition**: apagar uma notification faz
 *     deep-delete dos findings dela. Como todo finding é mais VELHO que sua
 *     notification, varrer Findings ANTES (com janela `Wn >= Wf`, garantida no
 *     resolve) faz esse deep-delete atingir conjunto já vazio.
 *   • `Events` depois de `Findings` porque evento só sai se NENHUM finding
 *     sobrevivente o referencia (`Findings.event` é not null — apagar o evento
 *     antes deixaria o achado sem o "porquê", que é a explicabilidade do produto).
 *
 * SQL: 100% CQN. O único SQL cru autorizado nesta frente vive no
 * `platform-reader` (leitura de TenantSettings, modelo da plataforma).
 */

const { affectedRows } = require('./job-queue');
const queue = require('./job-queue');
const { REGISTRY, clampSetting } = require('./tenant-settings-registry');

const JOBS = 'mav.context.Jobs';

/** Lote padrão do expurgo — teto de linhas por SELECT/DELETE. */
const DEFAULT_BATCH = 500;
/** Cadência mínima entre sweeps do MESMO tenant. */
const DEFAULT_EVERY_HOURS = 24;
/** Janela de `ConsumptionCounters` — knob de PLATAFORMA (insumo de billing). */
const DEFAULT_COUNTERS_MONTHS = 24;

// Leitor ESTRITO, numa sede só (`srv/lib/env-num.js`): `'12e5'`, `'1.5'` e
// `'0x10'` caem no default declarado em vez de virarem 1.200.000, fração e 16.
// `RETENTION_BATCH_SIZE` chega a `.limit(batch)`, então a permissividade do
// `Number()` viajava direto para o driver (A116).
const { inteiroPositivo: num } = require('./env-num.js');

const cds = require('@sap/cds');
const LOG = cds.log('retention');

/**
 * Meses da janela de counters — aceita QUALQUER inteiro, inclusive 0 e
 * negativo, e é de propósito: um valor adulterado (`0`, `-3`) precisa CHEGAR ao
 * cálculo para que a guarda do período corrente tenha o que impedir. Silenciar
 * aqui, caindo no default, transformaria essa guarda em código morto — e um
 * teste que a exercitasse passaria por vácuo.
 */
const monthsEnv = (v, d) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.trunc(Number(v)) : d);

// ═══════════════════════════════════════════════════════════════════════════
// Mapas canônicos
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Entidade → política de expurgo.
 *   `key`         chave temporal do cutoff
 *   `fallbackKey` usada quando `key` é NULA na linha
 *   `knob`        knob por tenant (REGISTRY) que dimensiona a janela
 *   `where`       guarda: o que NUNCA entra no lote (estados vivos)
 *   `antiJoin`    linha sobrevive se referenciada por outra entidade (olha as
 *                 FILHAS: `{ entity, fk }` onde `fk` aponta para esta entidade)
 *   `paiVivo`     linha sobrevive enquanto o PAI que ela explica existir — o
 *                 sentido inverso do `antiJoin`: `{ entity, fk }` onde `fk` é a
 *                 coluna DESTA entidade que aponta para `entity`
 *   `nullify`     arestas ANULA do mapa de integridade: `[{ entity, fk }]` cujo
 *                 `fk` é zerado para as linhas do lote antes do DELETE
 *   `cursor`      pagina por (key, ID) — obrigatório quando o anti-join pode
 *                 reter o lote INTEIRO (senão o laço gira no mesmo lote)
 *   `unit`/`env`  janela em meses, vinda de env de plataforma (não do tenant)
 */
const RETENTION_OWNED = Object.freeze({
  // ── Camada de IA: mensagem → trace → conversa, TODAS antes de `Findings` ────
  // A ordem é a cadeia de referências lida de fora para dentro. `AiMessages`
  // aponta para o trace e para a conversa; `AiTraces` aponta para o achado e
  // para a conversa; `AiConversations` não aponta para nenhuma delas. Sair nesta
  // ordem faz cada DELETE encontrar o conjunto que o referencia já vazio — o
  // inverso deixaria mensagem citando trace inexistente e trace citando conversa
  // inexistente, que é uma trilha de auditoria pior do que trilha nenhuma
  // (parece completa e mente). A conversa é a ÚLTIMA porque é ela que dá sentido
  // às outras duas na leitura.
  // Janela: a MESMA do achado (`RETENTION_FINDINGS_DAYS`) nas três. A conversa é
  // derivada da evidência — sobreviver ao dado que explicou não a torna
  // auditável, torna-a órfã.
  // A CHAVE TEMPORAL, porém, NÃO é a mesma nas três: `createdAt` nas filhas
  // (mensagem e trace são imutáveis — nascem no turno e o carimbo de criação É a
  // idade delas) e `lastAt` na conversa, pelo motivo denso na entrada dela.

  // Mensagem sai primeiro: nenhuma mensagem pode sobreviver ao próprio trace.
  'mav.context.AiMessages': {
    key: 'createdAt',
    knob: 'RETENTION_FINDINGS_DAYS',
  },

  // ANTES de `Findings` DE PROPÓSITO (a ordem de declaração é a ordem de
  // expurgo): o trace é acessório do achado e sai primeiro. Mesma janela —
  // trace de achado expurgado não explica nada a ninguém, e o efeito de perder
  // um trace é um cache miss, nunca um dado errado. `createdAt` é o carimbo da
  // geração (o trace é sempre mais novo que o achado que ele explica).
  // O `paiVivo` é o que faz a ordem declarada acima valer de fato (A63). As duas
  // entradas usam o MESMO knob com chaves temporais DIFERENTES — `createdAt` no
  // trace, `detectedAt` no achado — e o trace é sempre mais novo que o achado
  // que ele explica (é o próprio comentário acima que diz isso). Sem o
  // anti-join, o achado vence primeiro, sai, e o trace fica apontando para um id
  // que não existe mais: a trilha some justamente do lado que ela deveria
  // explicar. Com ele, o trace só sai quando o achado já saiu — ou quando nunca
  // houve achado (trace de chat, com `finding` nulo por desenho do ADR-0038).
  // `cursor` é obrigatório com anti-join: um lote inteiro pode ser retido.
  'mav.context.AiTraces': {
    key: 'createdAt',
    knob: 'RETENTION_FINDINGS_DAYS',
    paiVivo: { entity: 'mav.context.Findings', fk: 'finding_ID' },
    cursor: true,
  },

  // A conversa é o último elo da cadeia da IA: sai depois das mensagens e dos
  // traces que a referenciam, e ainda assim antes de `Findings`.
  //
  // ── POR QUE A CHAVE TEMPORAL DESTA ENTIDADE NÃO PODE SER `createdAt` ───────
  // É a única das três em que o carimbo de nascimento não mede a idade. Mensagem
  // e trace são IMUTÁVEIS: nascem no turno e nunca mais mudam, então `createdAt`
  // é literalmente há quanto tempo aquele dado existe. A conversa é o oposto —
  // um CONTINENTE que envelhece pelo USO, não pelo nascimento.
  // Cortar por `createdAt` apagaria uma conversa aberta há 91 dias e usada
  // ONTEM, enquanto as mensagens e os traces do turno de ontem SOBREVIVERIAM por
  // direito próprio (cada uma dessas entidades tem o seu próprio corte, aplicado
  // nos passes anteriores). O estrago é duplo e nenhum dos lados é reparável:
  //   • a conversa some da lista do usuário NO MEIO DO USO — o dono abre o
  //     copiloto e o diálogo que ele estava tendo não existe mais;
  //   • a trilha de auditoria fica PENDURADA: mensagens e traces apontando um
  //     `conversation_ID` que não existe. Isso é pior do que trilha nenhuma,
  //     porque parece completa e mente sobre o recorte da resposta — o ESCOPO da
  //     geração (system/source/matrix) mora na conversa (ADR-0038 r.1) e some com
  //     ela; sem a conversa ninguém reconstrói sob que teto aquele texto foi
  //     produzido, que é exatamente o que este produto existe para não perder.
  //
  // `lastAt` é o carimbo certo, e não por conveniência: ele é escrito na MESMA
  // transação atômica (`cds.tx`, srv/ai-service.js) que insere as duas mensagens
  // e o trace do turno, com o MESMO instante. Logo `lastAt >= max(createdAt das
  // filhas)` por construção, e "conversa vencida por lastAt" é sempre "conversa
  // cujas filhas já saíram no passe anterior deste mesmo sweep" — a ordem de
  // expurgo continua fechando exatamente como fechava.
  // `not null` no CSN; e se um dia chegar nula, o predicado `<` não casa e a
  // linha FICA — a falha é fechada, do lado de NÃO apagar.
  //
  // O anti-join é o SEGUNDO cadeado, redundante hoje DE PROPÓSITO: enquanto
  // sobrar uma mensagem viva da conversa, a conversa não sai, diga `lastAt` o que
  // disser. `lastAt` é um número que alguém precisa lembrar de escrever; o
  // anti-join é um fato do banco. O dia em que um caminho novo gravar mensagem
  // sem tocar `lastAt`, o carimbo mente e só o anti-join impede a órfã — a guarda
  // tem de viver no MOTOR, não na disciplina de quem escreve.
  // O trace do turno sai com a mensagem `assistant` dele (mesmo `createdAt`, mesma
  // janela). Mas há trace de conversa SEM mensagem e que não toca `lastAt`: a
  // linha de falha de uma continuação e a do preparo de bifurcação. Elas podem
  // nascer depois do último turno e vencer depois da conversa — por isso o
  // `cascade`: saem no mesmo ato que a conversa, como no `deleteConversation` e
  // na aresta LIMPA do mapa de integridade (`srv/lib/referential-integrity.js`).
  // `cursor` é OBRIGATÓRIO junto com anti-join (ver o cabeçalho do mapa): um lote
  // inteiro pode ser de conversas ativas e retido por completo, e sem cursor o
  // laço releria eternamente o mesmo lote sem apagar nada.
  'mav.context.AiConversations': {
    key: 'lastAt',
    knob: 'RETENTION_FINDINGS_DAYS',
    antiJoin: { entity: 'mav.context.AiMessages', fk: 'conversation_ID' },
    cursor: true,
    cascade: [{ entity: 'mav.context.AiTraces', fk: 'conversation_ID' }],
    // A conversa BIFURCADA aponta para a origem (`branchOf`), e a origem pode
    // vencer antes dela — a bifurcada é mais nova por construção. A aresta é
    // ANULA no mapa de integridade (`srv/lib/referential-integrity.js`): o
    // expurgo zera o ponteiro de quem apontava para o lote ANTES de apagá-lo,
    // e a bifurcada segue viva com o texto herdado. Sem isto o housekeeper
    // fabricaria ponteiro pendurado a cada janela — a órfã que o mapa existe
    // para impedir, produzida pelo próprio processo que limpa órfãs.
    nullify: [{ entity: 'mav.context.AiConversations', fk: 'branchOf_ID' }],
  },

  // `NEW` fica: é trabalho pendente que o digest ainda vai entregar.
  // `cascade` é o outro lado do `paiVivo` do trace, e os dois juntos são o
  // conserto do A63. Sozinho, o `paiVivo` só INVERTE o defeito: o trace espera o
  // achado, o achado sai depois dele no mesmo sweep, e o trace fica órfão até o
  // sweep seguinte. Com o cascade, o acessório sai NO MESMO ATO que o principal
  // — que é o que a ordem declarada no cabeçalho promete ("cada DELETE encontra
  // vazio o conjunto que o referenciava") e o que nenhuma das duas janelas
  // conseguia garantir sozinha, porque as chaves temporais são diferentes.
  'mav.context.Findings': {
    key: 'detectedAt',
    knob: 'RETENTION_FINDINGS_DAYS',
    where: { status: { in: ['NOTIFIED', 'SUPPRESSED'] } },
    cascade: [{ entity: 'mav.context.AiTraces', fk: 'finding_ID' }],
  },

  // `PENDING` fica: notificação em voo. `sentAt` é NULO em PENDING e também no
  // FAILED de falha de canal (digest.js grava o motivo sem sentAt) — por isso o
  // fallback para `createdAt`, que é o campo criado por esta entrega.
  'mav.context.Notifications': {
    key: 'sentAt',
    fallbackKey: 'createdAt',
    knob: 'RETENTION_NOTIFICATIONS_DAYS',
    where: { status: { in: ['SENT', 'ACCEPTED_NO_ID', 'FAILED'] } },
  },

  // `classifiedAt IS NULL` fica: evento ainda não avaliado. Além disso, evento
  // com Finding sobrevivente fica (anti-join) — o achado precisa do evento.
  // DEFAULT 0 = DESLIGADO (gate F6b): `normalized` é hoje a única cópia do dado
  // ingerido; quem liga é o arquivamento contínuo.
  'mav.context.Events': {
    key: 'occurredAt',
    knob: 'RETENTION_EVENTS_DAYS',
    where: { classifiedAt: { '!=': null } },
    antiJoin: { entity: 'mav.context.Findings', fk: 'event_ID' },
    cursor: true,
    // F6b — ARCHIVE-BEFORE-PURGE (master §4.6b): o corte respeita
    // `Sources.archiveWatermarkTo` por fonte; sem arquivo confirmado a fonte
    // não perde linha nenhuma (fail-closed + alerta nominal no executor).
    archiveGuard: true,
  },

  // Não-terminais (`QUEUED`/`RUNNING`) ficam: job em voo não se apaga.
  'mav.context.Jobs': {
    key: 'modifiedAt',
    knob: 'RETENTION_JOBS_DAYS',
    where: { status: { in: queue.TERMINAL } },
  },

  // `period` é String(7) 'YYYY-MM': cutoff LEXICOGRÁFICO, nunca Timestamp.
  // `bulk: true` porque esta entidade NÃO tem chave surrogate — a PK é composta
  // (period, metric), então o padrão "seleciona IDs, apaga por ID" não se
  // aplica. Sem lote: a cardinalidade é limitada por (meses × métricas), da
  // ordem de dezenas de linhas, e paginar isso seria complexidade sem ganho.
  'mav.context.ConsumptionCounters': {
    key: 'period',
    unit: 'months',
    env: 'RETENTION_COUNTERS_MONTHS',
    bulk: true,
  },

  // IA-F0 — mesma classe da ConsumptionCounters: histórico de consumo (insumo
  // de billing), não evidência. Compartilha deliberadamente a MESMA janela
  // (RETENTION_COUNTERS_MONTHS): os dois contadores envelhecem juntos. PK
  // composta (period, operation, model) ⇒ `bulk`, como acima.
  'mav.context.AiConsumptionCounters': {
    key: 'period',
    unit: 'months',
    env: 'RETENTION_COUNTERS_MONTHS',
    bulk: true,
  },

  // ADR-0040 r.3 — o árbitro da amostra diária de ocupação. `day` é String(10)
  // 'YYYY-MM-DD': o cutoff 'YYYY-MM' compara LEXICOGRAFICAMENTE na mesma direção
  // de `period` ('2026-08-15' < '2026-09'; '2026-09-01' > '2026-09'), então a
  // mesma janela dos contadores (RETENTION_COUNTERS_MONTHS) vale sem conversão.
  // PK simples sem surrogate ⇒ `bulk`, como os dois contadores acima. Entidade
  // que entra aqui entra na AMOSTRA (occupancy.js itera este mapa) — sem lista
  // paralela.
  'mav.context.UsageSamples': {
    key: 'day',
    unit: 'months',
    env: 'RETENTION_COUNTERS_MONTHS',
    bulk: true,
  },

  // ── Estado de supressão por atributos (master E2) ─────────────────────────
  // A linha carrega o PRÓPRIO vencimento (`suppressUntil`): vencida, é
  // indistinguível de ausente para o único leitor (o classificador só carrega
  // `suppressUntil > agora`), então o corte é AGORA, sem knob — não há decisão
  // de negócio a parametrizar, e um knob em dias só adiaria espaço morto.
  //
  // `bulk` porque a PK é composta (sem `ID`) e porque UM statement com o
  // predicado no próprio DELETE é o que fecha a corrida com o rearme por UPSERT
  // do classificador (PLAN E2 §3.2): rearmada antes, `suppressUntil` é futuro e
  // o predicado não a alcança; rearmada depois, o UPSERT insere de novo. A
  // cardinalidade do lote é a dos armes vencidos desde a última passada (a
  // linha é REUTILIZADA por UPSERT enquanto a chave se repete) — limitada, e
  // por isso o DELETE único é aceitável (ver `purgeEntity`).
  //
  // O legado `CooldownStates` continua EXEMPT: sem atributo, a chave é
  // |rules × sources × matrices| e nunca acumula.
  'mav.context.SuppressionStates': {
    key: 'suppressUntil',
    unit: 'expiry',
    bulk: true,
  },
});

/**
 * Entidade → por que ela NÃO tem expurgo. Justificativa é obrigatória e o teste
 * de cobertura exige ≥ 20 caracteres: "n/a" não é decisão.
 */
const RETENTION_EXEMPT = Object.freeze({
  'mav.context.Systems':                   'cadastro; cardinalidade dirigida por ato administrativo, não por volume',
  'mav.context.Sources':                   'cadastro; uma linha por conexão configurada pelo cliente',
  'mav.context.Rules':                     'cadastro de regras; sai por ação do cliente ou do content pack',
  'mav.context.RuleMatrices':              'cadastro de matrizes; desativa-se, não se expurga (ADR-0024)',
  'mav.context.MatrixRules':               'vínculo N:N regra-matriz; cardinalidade dirigida por cadastro',
  'mav.context.MatrixSources':             'vínculo matriz-fonte (escopo); cardinalidade dirigida por cadastro',
  'mav.context.MatrixNotificationTargets': 'lista de destinatários da matriz; configuração, não histórico',
  'mav.context.ContentPacks':              'catálogo instalado no tenant; uma linha por pack, sai na desinstalação',
  'mav.context.NotificationTemplates':     'template do e-mail (ADR-0025); duas linhas por tenant, no máximo',
  'mav.context.NotificationSettings':      'configuração de notificação do tenant; uma linha por escopo',
  'mav.context.RuleVersions':              'append-only IMUTÁVEL por contrato; Findings.versionNo aponta para elas — expurgar mata a explicabilidade',
  'mav.context.MatrixVersions':            'append-only IMUTÁVEL: é o snapshot que o classificador leu ao detectar',
  'mav.context.CooldownStates':            'cardinalidade limitada por |rules × sources × matrices|; a linha vencida é REUTILIZADA por UPSERT no rearme, nunca acumula',
  'mav.context.AggregateStates':           'estado de janela de agregação (ADR-0035) — janela encerrada é estado MORTO, não histórico, e quem a apaga é o fecho do próprio estágio de classificação (DELETE lastEventAt < agora − janela máxima − folga, em srv/lib/classifier.js, SEM filtrar por matriz e SEM depender de a execução ter regra de agregação — senão estado de matriz desativada não seria alcançado por ninguém; o sinal de morte é a INATIVIDADE do estado, não a idade da janela: evento atrasado de replay cria janela antiga que está viva): TTL cego aqui apagaria janela VIVA e zeraria o contador no meio da contagem, transformando rajada em falso negativo silencioso. O mesmo fecho apaga, na MESMA passada, o livro de AggregateContributions das chaves que morreram',
  'mav.context.AggregateContributions':    'livro exactly-once da contagem de agregação (ADR-0036) — memória de "este evento já contou" enquanto a janela vive, e evidência de quais eventos compuseram o total. Quem a apaga é o fecho do próprio estágio de classificação, na mesma passada que mata a linha de AggregateStates (3 fases: estado por lastEventAt < cutoff, livro das chaves mortas com recordedAt anterior ao início do fecho, e varredura de órfãos sem estado — autocura de crash entre fases). TTL cego aqui é PIOR que em qualquer outra tabela: apagar o livro de uma janela VIVA faria a contagem recomeçar do zero (falso negativo), e deixá-lo sobreviver ao estado faria a janela que recomeça responder "já contou" e emudecer para sempre. Vida máxima ≈ janela + inatividade (até ~49 h), muito abaixo de qualquer horizonte de retenção — a evidência só vira best-effort se RETENTION_EVENTS_DAYS for ligado abaixo de 3 dias, quando o Events apontado pode sair antes',
  'mav.context.ClassifyLeases':            'lease de exclusão mútua por fonte do estágio de classificação (ADR-0036 r.3) — uma linha por fonte, REUTILIZADA por quem adquire (nunca acumula), auto-vencida por leaseUntil: lease expirado é adquirível, então crash não tranca a fonte nem deixa lixo. É otimização, não correção: apagar a tabela inteira não afeta a exatidão da contagem',
  'mav.context.Extractions':               'trilha de auditoria de evidência (ADR-0008); crescimento limitado por EXPORT_MAX_RUNS_PER_DAY',
  'mav.context.RawStaging':                'fila de MATERIAL do arquivamento (F6b) — quem a apaga é o fecho do job ARCHIVE, nunca TTL cego: linha velha sem arquivo é ALERTA de fail-closed (ARCHIVE_MAX_STAGING_AGE_HOURS), porque descartá-la perderia o RAW que Events não guarda',
  'mav.context.ArchiveSettings':           'configuração de arquivamento do tenant (F6b); uma linha singleton, mudada só pela action com sonda verde',
  'mav.context.ObjectRegistry':            'índice de qual artefato existiu e quando — a trilha que o ADR-0008 exige; EXEMPT pelo CONTEÚDO, independente da forma do vínculo',
  'mav.context.ObjectAccessLog':           'append-only: única resposta para "quem baixou a evidência" (o download não passa pelo CAP)',
});

// ═══════════════════════════════════════════════════════════════════════════
// Resolução de janelas
// ═══════════════════════════════════════════════════════════════════════════

/** Nomes dos knobs de retenção declarados no registry fechado. */
function retentionKnobs() {
  return Object.keys(REGISTRY).filter((k) => k.startsWith('RETENTION_'));
}

/**
 * Janelas efetivas do tenant: default do tier + overrides + clamp em CADA
 * leitura (o clamp é o que impede um valor gravado por fora de desligar a
 * retenção de fato).
 *
 * Aplica também o invariante estrutural `Wn >= Wf` (§3.2 do PLAN): a janela de
 * Notifications nunca pode ser menor que a de Findings, senão o deep-delete da
 * Composition alcançaria findings que ainda deveriam viver.
 *
 * @param {string} plan  tier do tenant (desconhecido → FREE, dentro do clamp)
 * @param {Array<{paramName: string, paramValue: string}>} [overridesRows]
 * @param {{warn?: Function}} [logger]
 * @returns {Record<string, number>}
 */
function resolveWindows(plan, overridesRows = [], logger) {
  const overrides = {};
  for (const row of overridesRows || []) {
    if (row?.paramName) overrides[row.paramName] = row.paramValue;
  }

  const out = {};
  for (const knob of retentionKnobs()) {
    out[knob] = clampSetting(knob, overrides[knob], plan, logger);
  }

  const wf = out.RETENTION_FINDINGS_DAYS;
  const wn = out.RETENTION_NOTIFICATIONS_DAYS;
  if (Number.isFinite(wf) && Number.isFinite(wn) && wn < wf) {
    logger?.warn?.(
      `[retention] RETENTION_NOTIFICATIONS_DAYS=${wn} < RETENTION_FINDINGS_DAYS=${wf} — ajustado para ${wf} ` +
      '(a Composition Notifications.findings faria deep-delete de achados ainda dentro da janela)'
    );
    out.RETENTION_NOTIFICATIONS_DAYS = wf;
  }
  return out;
}

/** `YYYY-MM` de agora deslocado por `months` (negativo = passado). */
function periodOf(nowMs, monthsDelta = 0) {
  const d = new Date(nowMs);
  const base = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monthsDelta, 1));
  return `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, '0')}`;
}

const iso = (ms) => new Date(ms).toISOString();

// ═══════════════════════════════════════════════════════════════════════════
// Política — só ENFILEIRA (idempotente)
// ═══════════════════════════════════════════════════════════════════════════

// Leitor da plataforma resolvido preguiçosamente: `registerAll()` roda no boot
// do worker ANTES de o reader do index existir; criar aqui na primeira chamada
// resolve a ordem sem inverter o wiring.
let _reader = null;
function platformReader() {
  if (!_reader) {
    const { createPlatformReader } = require('./platform-reader');
    _reader = createPlatformReader();
  }
  return _reader;
}

/** Só para teste: injeta um reader (evita tocar a plataforma real). */
function _setPlatformReader(r) { _reader = r; }

/**
 * Política `retention-schedule`: decide QUANDO varrer.
 *
 * Duas guardas de idempotência, na ordem barata→cara: já há job vivo? último
 * sweep foi há menos de `RETENTION_EVERY_HOURS`? Só então resolve janelas (que
 * custa uma ida à plataforma) e enfileira.
 *
 * @param {object} db   conexão JÁ no contexto do tenant
 * @param {{tenant?: string, plan?: string, logger?: object, now?: number}} ctx
 */
async function schedule(db, ctx = {}) {
  const cds = require('@sap/cds');
  const { SELECT } = cds.ql;
  const logger = ctx.logger || LOG;
  const now = ctx.now ?? Date.now();

  const vivo = await db.run(
    SELECT.one.from(JOBS).columns('ID').where({ kind: 'RETENTION', status: { in: ['QUEUED', 'RUNNING'] } })
  );
  if (vivo) return { skipped: 'já há sweep de retenção na fila' };

  const everyHours = num(process.env.RETENTION_EVERY_HOURS, DEFAULT_EVERY_HOURS);
  const ultimo = await db.run(
    SELECT.one.from(JOBS).columns('modifiedAt')
      .where({ kind: 'RETENTION', status: 'COMPLETED' })
      .orderBy('modifiedAt desc')
  );
  if (ultimo?.modifiedAt) {
    const horas = (now - new Date(ultimo.modifiedAt).getTime()) / 3_600_000;
    if (horas < everyHours) return { skipped: `último sweep há ${horas.toFixed(1)}h (< ${everyHours}h)` };
  }

  let overrides = [];
  try {
    overrides = await platformReader().listTenantSettings(ctx.tenant);
  } catch (e) {
    // Falha de plataforma NÃO cancela o sweep: sem overrides valem os defaults
    // do tier, que é janela PADRÃO — o oposto de "sem retenção".
    logger.warn?.(`[retention] overrides do tenant indisponíveis (${e.message}) — usando defaults do tier`);
  }

  const windows = resolveWindows(ctx.plan, overrides, logger);
  const { ID } = await queue.enqueue(db, {
    kind: 'RETENTION',
    payload: windows,
    scheduledAt: now,
    runtimeCapSeconds: 600,
  });
  logger.info?.(`[retention] job ${ID} enfileirado (janelas: ${JSON.stringify(windows)})`);
  return { enqueued: ID, windows };
}

// ═══════════════════════════════════════════════════════════════════════════
// Executor — quem apaga
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Predicados de corte de uma entidade — SEMPRE uma lista, e sempre objetos com
 * chaves ANDadas.
 *
 * Por que uma LISTA em vez de um `or`: o `{ or: [...] }` do CQN, encadeado
 * depois de outro `.where()`, gera SQL inválido (medido no sqlite durante esta
 * entrega: `... and (or ? sentAt < ? and ...)`). Duas passagens com predicados
 * simples expressam a mesma coisa, são triviais de ler e usam só a forma de
 * objeto — que é AND por construção.
 */
function cutoffPredicates(spec, { cutoffIso, cutoffPeriod, now }) {
  if (spec.unit === 'months') {
    // Comparação LEXICOGRÁFICA de 'YYYY-MM' — nunca Timestamp.
    // Guarda absoluta do mês corrente: o corte é truncado ao período atual, e
    // como a comparação é `<` estrito, o mês em curso jamais entra no lote —
    // nem com a env adulterada. Insumo de billing do período aberto não se apaga.
    const corrente = periodOf(now);
    const limite = cutoffPeriod < corrente ? cutoffPeriod : corrente;
    // A coluna é a `key` da entrada: `period` ('YYYY-MM') nos contadores, `day`
    // ('YYYY-MM-DD') em `UsageSamples` — a comparação lexicográfica vale nas
    // duas ('2026-08-15' < '2026-09'; '2026-09-01' > '2026-09', então o dia do
    // mês corrente também nunca entra no lote).
    return [{ [spec.key]: { '<': limite } }];
  }
  if (spec.fallbackKey) {
    return [
      { [spec.key]: { '<': cutoffIso } },                                    // enviada e vencida
      { [spec.key]: null, [spec.fallbackKey]: { '<': cutoffIso } },          // nunca enviada, criada antes
    ];
  }
  return [{ [spec.key]: { '<': cutoffIso } }];
}

/**
 * Um passe de expurgo sobre UMA entidade, em lotes, para UM predicado de corte.
 *
 * Devolve o total removido. Cada DELETE tem o retorno conferido por
 * `affectedRows`: shape desconhecido vira 0 e o laço para — nunca se reporta
 * expurgo que talvez não tenha acontecido.
 */
async function purgeEntity(db, cds, entity, spec, { predicado, batch, signal, logger }) {
  const { SELECT, DELETE, UPDATE } = cds.ql;

  // Entidade sem chave surrogate (PK composta): DELETE direto pelo predicado.
  // Só é aceitável para as DUAS classes que o mapa declara com `bulk` — ver o
  // comentário de cada entrada em RETENTION_OWNED:
  //   • cardinalidade limitada por construção (contadores: meses × métricas);
  //   • linha que carrega o próprio vencimento e é REUTILIZADA por UPSERT
  //     (`SuppressionStates`), onde o lote é só o que venceu desde a última
  //     passada — e onde o predicado PRECISA viajar no statement, porque é ele
  //     que fecha a corrida com o rearme concorrente.
  if (spec.bulk) {
    const where = { ...(spec.where || {}), ...predicado };
    const res = await db.run(DELETE.from(entity).where(where));
    return affectedRows(res, logger);
  }

  let total = 0;
  let cursor = null;          // { key } da última linha vista (spec.cursor)
  let guard = 0;              // trava anti-loop: nº máximo de iterações

  for (;;) {
    if (signal?.aborted) {
      logger.warn?.(`[retention] ${entity}: interrompido pelo teto de runtime após ${total} linha(s)`);
      break;
    }
    if (++guard > 10_000) {
      logger.warn?.(`[retention] ${entity}: limite de iterações atingido — abortando por segurança`);
      break;
    }

    const colunas = ['ID', spec.key];
    if (spec.paiVivo) colunas.push(spec.paiVivo.fk);
    let q = SELECT.from(entity).columns(...colunas).limit(batch);
    if (spec.where) q = q.where(spec.where);
    if (predicado) q = q.where(predicado);

    if (spec.cursor && cursor) {
      // Cursor SIMPLES (só a chave temporal), e é isso que permite não usar
      // `or`: `occurredAt > último` pode reprocessar as linhas que empatam no
      // mesmo timestamp, mas nunca PULA nenhuma — e reprocessar é inofensivo
      // (o DELETE é idempotente por predicado). A trava `guard` fecha o risco
      // de laço, e o teste TC-RET-6 mede que o cursor alcança o fim.
      q = q.where({ [spec.key]: { '>': cursor.key } });
    }
    if (spec.cursor) q = q.orderBy(`${spec.key} asc`, 'ID asc');

    const rows = (await db.run(q)) || [];
    if (!rows.length) break;

    if (spec.cursor) {
      const ultima = rows[rows.length - 1];
      cursor = { key: ultima[spec.key], ID: ultima.ID };
    }

    let ids = rows.map((r) => r.ID);

    if (spec.antiJoin) {
      // Linha referenciada por outra entidade sobrevive. 2 passos CQN (nunca
      // SQL cru): quem tem referência sai da lista de candidatos.
      const refs = (await db.run(
        SELECT.from(spec.antiJoin.entity).columns(spec.antiJoin.fk)
          .where({ [spec.antiJoin.fk]: { in: ids } })
      )) || [];
      const retidos = new Set(refs.map((r) => r[spec.antiJoin.fk]));
      ids = ids.filter((id) => !retidos.has(id));
    }

    if (spec.paiVivo) {
      // Sentido inverso do `antiJoin`: a linha sobrevive enquanto o PAI que ela
      // explica existir. 2 passos CQN, como o irmão acima — nunca SQL cru.
      const paiDe = new Map(rows.map((r) => [r.ID, r[spec.paiVivo.fk] ?? null]));
      const pais = [...new Set([...paiDe.values()].filter(Boolean))];
      const vivos = pais.length
        ? new Set(((await db.run(
          SELECT.from(spec.paiVivo.entity).columns('ID').where({ ID: { in: pais } })
        )) || []).map((r) => r.ID))
        : new Set();
      // Pai nulo é linha sem pai (trace de chat, ADR-0038): não retém nada.
      ids = ids.filter((id) => { const p = paiDe.get(id); return !p || !vivos.has(p); });
    }

    if (ids.length) {
      // Arestas ANULA (`spec.nullify`): quem aponta para o que vai sumir perde
      // o ponteiro ANTES do DELETE — a árvore nunca tem um instante com órfã.
      for (const ref of spec.nullify || []) {
        await db.run(UPDATE(ref.entity).set({ [ref.fk]: null }).where({ [ref.fk]: { in: ids } }));
      }
      // Arestas CASCADE: o acessório sai no MESMO ato que o principal. Vem
      // antes do DELETE pela mesma razão do `nullify` — a árvore nunca tem um
      // instante com órfã, nem sequer entre dois statements.
      for (const ref of spec.cascade || []) {
        const resC = await db.run(DELETE.from(ref.entity).where({ [ref.fk]: { in: ids } }));
        const nC = affectedRows(resC, logger);
        if (nC) logger.info?.(`[retention] ${ref.entity}: ${nC} linha(s) removida(s) junto com ${entity}`);
      }
      const res = await db.run(DELETE.from(entity).where({ ID: { in: ids } }));
      const n = affectedRows(res, logger);
      if (n !== ids.length) {
        // Corrida benigna (outro caminho já removeu) — contar o real, nunca
        // reportar o pretendido.
        logger.warn?.(`[retention] ${entity}: pedidos ${ids.length}, removidos ${n}`);
      }
      total += n;
      if (n === 0 && !spec.cursor) break;   // sem cursor, lote que não some = laço parado
    }

    if (rows.length < batch) break;
  }

  return total;
}

/**
 * Executor do kind `RETENTION` — contrato do registry (`srv/worker/executors.js`).
 *
 * Itera `RETENTION_OWNED` NA ORDEM DE DECLARAÇÃO (ver cabeçalho: a ordem é
 * invariante, não estilo).
 */
async function executor(job, ctx = {}) {
  const cds = require('@sap/cds');
  const { db, logger = LOG, signal } = ctx;
  const now = ctx.now ?? Date.now();

  // Buffer/NCLOB é `object` mas NÃO é payload parseado (contrato do driver
  // medido em `job-queue.js`): tratá-lo como objeto zeraria todas as janelas em
  // silêncio. A fila já normaliza para string; aqui fica a defesa em
  // profundidade para quem chamar o executor por fora dela.
  let payload;
  try {
    const cru = job?.payload;
    if (!cru) payload = {};
    else if (typeof cru === 'string') payload = JSON.parse(cru);
    else if (Buffer.isBuffer(cru)) payload = JSON.parse(cru.toString('utf8'));
    else payload = cru;
  } catch { payload = {}; }

  // Re-clamp do payload: defesa contra linha de fila adulterada. O clamp vive
  // num lugar só e é chamado dos DOIS lados (política e executor).
  const windows = {};
  for (const knob of retentionKnobs()) {
    windows[knob] = clampSetting(knob, payload[knob], ctx.plan, logger);
  }

  const batch = num(process.env.RETENTION_BATCH_SIZE, DEFAULT_BATCH);
  const months = monthsEnv(process.env.RETENTION_COUNTERS_MONTHS, DEFAULT_COUNTERS_MONTHS);
  const removed = {};

  for (const [entity, spec] of Object.entries(RETENTION_OWNED)) {
    if (signal?.aborted) break;

    let cutoffIso = null;
    let cutoffPeriod = null;

    if (spec.unit === 'months') {
      cutoffPeriod = periodOf(now, -months);
    } else if (spec.unit === 'expiry') {
      // A linha carrega o próprio vencimento: vencida = elegível, sem folga e
      // sem knob (PLAN E2 §3.3). Não há janela a dimensionar aqui — o que
      // define a vida da linha é a política que a armou, não a retenção.
      cutoffIso = iso(now);
    } else {
      const dias = windows[spec.knob];
      if (!dias) {                       // 0 = desligado (Events, por default)
        logger.info?.(`[retention] ${entity}: janela desligada (${spec.knob}=0) — nada a fazer`);
        continue;
      }
      cutoffIso = iso(now - dias * 86_400_000);
    }

    // ── ARCHIVE-BEFORE-PURGE (F6b, master §4.6b — fail-closed) ────────────
    // Entidade com `archiveGuard` só perde linha coberta por arquivo
    // CONFIRMADO: o corte efetivo POR FONTE é `min(cutoff, archiveWatermarkTo)`.
    // Fonte sem watermark ⇒ zero expurgo dela + alerta NOMINAL — a operação
    // destrutiva é a deleção, nunca o atraso. O knob continua mandando (o `0`
    // desligado já saiu acima); o guard só REDUZ o alcance, nunca amplia.
    if (spec.archiveGuard) {
      const { SELECT } = cds.ql;
      const fontes = await db.run(
        SELECT.from('mav.context.Sources').columns('ID', 'archiveWatermarkTo')
      ) || [];
      let removidas = 0;
      for (const fonte of fontes) {
        if (signal?.aborted) break;
        const marca = fonte.archiveWatermarkTo;
        const cutoffEfetivo = marca && marca < cutoffIso ? marca : (marca ? cutoffIso : null);
        if (!cutoffEfetivo) {
          const retidas = await db.run(
            SELECT.one.from(entity).columns('count(*) as n')
              .where({ ...(spec.where || {}), source_ID: fonte.ID, [spec.key]: { '<': cutoffIso } })
          );
          const n = Number(retidas?.n ?? 0);
          if (n > 0) {
            logger.warn?.(`[retention] archive-before-purge: fonte ${fonte.ID} SEM arquivo confirmado — ${n} linha(s) de ${entity} retida(s) até o arquivamento sair`);
          }
          continue;
        }
        const predicado = { source_ID: fonte.ID, [spec.key]: { '<': cutoffEfetivo } };
        removidas += await purgeEntity(db, cds, entity, spec, { predicado, batch, signal, logger, now });
        if (cutoffEfetivo !== cutoffIso) {
          logger.info?.(`[retention] archive-before-purge: fonte ${fonte.ID} cortada em ${cutoffEfetivo} (watermark) em vez de ${cutoffIso} (knob)`);
        }
      }
      removed[entity] = removidas;
      continue;
    }

    // Uma passagem por predicado de corte (Notifications tem dois: enviada e
    // vencida; nunca enviada e criada antes do corte).
    let removidas = 0;
    for (const predicado of cutoffPredicates(spec, { cutoffIso, cutoffPeriod, now })) {
      if (signal?.aborted) break;
      removidas += await purgeEntity(db, cds, entity, spec, { predicado, batch, signal, logger, now });
    }
    removed[entity] = removidas;
  }

  const total = Object.values(removed).reduce((a, b) => a + b, 0);
  logger.info?.(`[retention] tenant=${ctx.tenant ?? '?'} removidas ${total} linha(s): ${JSON.stringify(removed)}`);
  return { removed, total };
}

module.exports = {
  RETENTION_OWNED,
  RETENTION_EXEMPT,
  resolveWindows,
  periodOf,
  schedule,
  executor,
  _setPlatformReader,
};
