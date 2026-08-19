'use strict';

/**
 * tenant-storage.js — PONTO ÚNICO do Object Store (ADR-0008).
 *
 * ══ A fronteira de isolamento é ESTE arquivo ══
 * O bucket é ÚNICO do provider e fica FORA do alcance do container HDI
 * (ADR-0014): aqui o isolamento não é físico, é código com prova. Daí as duas
 * regras que governam tudo abaixo:
 *   1. **nenhum outro arquivo fala com o SDK do bucket** — checklist da F6:
 *      `grep -rn "putObject\|getSignedUrl\|S3Client\|@aws-sdk" srv/ | grep -v
 *      tenant-storage` → 0;
 *   2. **objectKey NUNCA chega pronto de fora** — service/executor/janitor
 *      passam SEGMENTOS e `keyFor` monta com o prefixo do tenant como PRIMEIRO
 *      segmento. Chave montada em call site é exatamente onde o prefixo se
 *      perde (o contraexemplo que o ADR-0008 registrou), e é o defeito que
 *      TC-CTX-16 (proibitivo no CI) existe para pegar.
 * Toda operação que recebe chave revalida o prefixo antes de tocar o SDK: a
 * guarda no montador sozinha não cobre chave lida de linha corrompida do
 * `ObjectRegistry`, e é a partir dela que o janitor APAGA.
 *
 * `tenantPrefix` delega a `tenant-identifiers.js` — derivação de localizador de
 * tenant é função ÚNICA no produto (L8/R15). Re-hashear aqui daria dois
 * prefixos para o mesmo tenant e tornaria a evidência antiga inalcançável sem
 * que nada falhasse.
 *
 * ── CONTRATO MEDIDO (probe da ETAPA 0/F6, us10-001, 2026-08-09) ────────────
 * Binding: `VCAP_SERVICES.objectstore[0].credentials` =
 *   { access_key_id, secret_access_key, bucket, host: 's3.amazonaws.com',
 *     region: 'us-east-1', uri, username }
 *   (`host` vem SEM esquema — daí `normalizeEndpoint`.)
 * SDK: @aws-sdk/client-s3 3.1106.0 + lib-storage (Upload) + s3-request-presigner.
 *   - `new S3Client({ region, endpoint: 'https://'+host, credentials: {...} })`
 *     — **sem `forcePathStyle`**: a probe assinou e baixou (200, bytes idênticos)
 *     com host virtual-hosted `<bucket>.s3.amazonaws.com`; ligar path-style
 *     mudaria a URL assinada sem que nenhum teste local percebesse.
 *   - `Upload(...).done()` → `{ ETag }`.
 *   - `HeadObjectCommand` → `{ ContentLength, ContentType, ServerSideEncryption:
 *     'AES256' }`; objeto ausente lança `e.name === 'NotFound'` com
 *     `e.$metadata.httpStatusCode === 404`.
 *   - `getSignedUrl(client, GetObjectCommand, { expiresIn })` → URL; presigned de
 *     objeto inexistente devolve 404 DO BUCKET (o produto nunca vê o erro).
 *   - `ListObjectsV2Command({ Bucket, Prefix })` → `{ KeyCount, Contents[] }`;
 *     prefixo de outro tenant → `KeyCount: 0`.
 *   - `DeleteObjectCommand` → HEAD posterior lança `NotFound`/404.
 */

const {
  S3Client, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand, ListObjectsV2Command,
} = require('@aws-sdk/client-s3');
const { Upload } = require('@aws-sdk/lib-storage');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const { deriveTenantIdentifiers, assertStoragePrefix } = require('./tenant-identifiers');
const { fieldInvalidValue, asError } = require('./errors');

/**
 * Alfabeto de segmento. Nada fora dele entra numa chave: `/` quebraria a
 * hierarquia (segmento vira dois), `..` é traversal de verdade — a chave é
 * opaca no S3, mas o PATH da URL assinada é normalizado por proxies e clientes
 * HTTP, e `t_<hash>/../alheio` colapsa para `alheio`, ou seja, FORA do prefixo.
 */
const SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

/** Chave completa: prefixo do tenant + >= 1 segmento. Espelha `keyFor`. */
const KEY_RE = /^t_[0-9a-f]{16}(?:\/[A-Za-z0-9._-]+)+$/;

/**
 * Teto de `ObjectRegistry.objectKey` (String(500) — db/schema.cds). O S3 aceita
 * 1024: sem esta guarda, a chave longa só falharia no INSERT do registry, com
 * mensagem de banco em vez do call site que a montou.
 */
const OBJECT_KEY_MAX = 500;

// Multipart do harvest ③ (mesmos valores provados na referência). `leavePartsOnError:
// false` é invariante, não estilo: parte de multipart abortado NÃO aparece em
// ListObjectsV2, então o janitor não teria como varrê-la — deixar o SDK abortar
// é a única limpeza possível para esse resíduo.
const UPLOAD_PART_SIZE = 5 * 1024 * 1024;
const UPLOAD_QUEUE_SIZE = 4;

const DEFAULT_CONTENT_TYPE = 'application/octet-stream';

// ── Credenciais e client ────────────────────────────────────────────────────

/** `host` do binding vem sem esquema; endpoint do SDK exige URL absoluta. */
function normalizeEndpoint(host) {
  if (!host) return undefined;
  return /^https?:\/\//.test(host) ? host : `https://${host}`;
}

function bindingMissing(detail) {
  // errors.js não tem código para ausência de BINDING (é falha de topologia, não
  // de request) e o arquivo está fechado nesta onda — ver findings da ETAPA 2.
  const e = new Error(`Binding do Object Store ausente ou incompleto: ${detail}. `
    + 'Esperado VCAP_SERVICES.objectstore[0].credentials com bucket/host/access_key_id/secret_access_key '
    + '(recurso mav-ctx-object-store do mta.yaml).');
  e.code = 'objectstore_binding_missing';
  e.status = 500;
  return e;
}

/**
 * Credenciais do binding, no shape MEDIDO. Ausência/incompletude falha ALTA e
 * tipada: sem bucket não existe "meio funcionar" — seria evidência gravada em
 * lugar nenhum, ou pior, no bucket errado.
 *
 * @returns {{bucket: string, host: string, region?: string, access_key_id: string, secret_access_key: string}}
 */
function credentials() {
  let vcap;
  try {
    vcap = JSON.parse(process.env.VCAP_SERVICES || '{}');
  } catch (e) {
    throw bindingMissing(`VCAP_SERVICES ilegível (${e.message})`);
  }
  // `objectstore` é o LABEL do serviço (nome da oferta), não o da instância:
  // renomear a instância (`mav-ctx-object-store`) não muda esta chave.
  const cred = (vcap.objectstore || [])[0]?.credentials;
  if (!cred) throw bindingMissing('VCAP_SERVICES.objectstore[0].credentials ausente');

  const missing = ['bucket', 'host', 'access_key_id', 'secret_access_key'].filter((k) => !cred[k]);
  if (missing.length) throw bindingMissing(`campos ausentes: ${missing.join(', ')}`);
  return cred;
}

// Memo do client real + override do hook de teste. Duas variáveis porque
// `_resetClient` precisa derrubar as DUAS: um teste que só limpasse o override
// deixaria o memo de outro caso servindo o seguinte.
let cached = null;      // { client, bucket } derivado do binding
let override = null;    // { client, bucket } de _setClient

function s3() {
  if (override) return override;
  if (!cached) {
    const c = credentials();
    cached = {
      client: new S3Client({
        region: c.region || 'us-east-1',
        endpoint: normalizeEndpoint(c.host),
        credentials: { accessKeyId: c.access_key_id, secretAccessKey: c.secret_access_key },
      }),
      bucket: c.bucket,
    };
  }
  return cached;
}

/**
 * Hook de teste (padrão `_setLookup` do destinations.js): substitui o client S3.
 *
 * O fake precisa emular o contrato MEDIDO:
 *   - `send(command)` — para Head/Delete/ListObjectsV2 e para o PutObject que o
 *     `Upload` emite;
 *   - `config.endpoint()` devolvendo `{ protocol, hostname }` — o `Upload` do
 *     lib-storage monta `Location` a partir do endpoint e, sem isso, falha com
 *     "config.endpointProvider is not set" ANTES de chamar `send` (medido);
 *   - `getSignedUrl(command, { expiresIn })` — OPCIONAL: o presigner real precisa
 *     de um S3Client de verdade (resolve middleware/credenciais). O S3Client real
 *     NÃO tem esse método (protótipo medido: constructor/destroy/send), então o
 *     duck-typing discrimina stub de produção sem ambiguidade.
 *
 * @param {object} fake
 * @param {string} [bucket] nome de bucket visível ao stub (default 'test-bucket')
 */
function _setClient(fake, bucket = 'test-bucket') {
  override = fake ? { client: fake, bucket } : null;
}

/** Volta ao client do binding (derruba override E memo). */
function _resetClient() {
  override = null;
  cached = null;
}

// ── Montagem e validação de chave (o coração do ADR-0008) ───────────────────

/**
 * Prefixo do tenant — `t_` + sha256(tenantId) truncado em 16 hex.
 * Determinístico e sem lookup: o executor e o janitor calculam o MESMO prefixo
 * sem consultar banco algum.
 *
 * @param {string} tenantId  zid/tenant do contexto
 * @returns {string} `t_<16 hex>`
 */
function tenantPrefix(tenantId) {
  return deriveTenantIdentifiers(tenantId).storagePrefix;
}

/**
 * Sanitiza UM segmento. **Rejeita, não reescreve**: trocar caractere proibido
 * por `_` colapsaria segmentos distintos na MESMA chave (`a/b` e `a_b`), e duas
 * extrações passariam a sobrescrever uma à outra — perda silenciosa de
 * evidência no lugar de um erro visível.
 */
function sanitizeSegment(segment) {
  // Número é aceito por conveniência do call site — mas só INTEIRO não-negativo
  // (`part` do ObjectRegistry): `0.5` viraria o segmento '0.5', que passa no
  // alfabeto e produziria uma chave que ninguém consegue explicar. Qualquer
  // outro não-string é defeito de programação.
  const s = (typeof segment === 'number' && Number.isInteger(segment) && segment >= 0) ? String(segment) : segment;
  if (typeof s !== 'string' || s === '' || s === '.' || s === '..' || !SEGMENT_RE.test(s)) {
    throw asError(fieldInvalidValue(
      'objectKeySegment', s === undefined ? 'undefined' : String(s),
      'segmento não-vazio em [A-Za-z0-9._-], sem "/" e diferente de "." ou ".."'
    ));
  }
  return s;
}

/**
 * Monta a chave do objeto. O PREFIXO É SEMPRE O PRIMEIRO SEGMENTO — é a única
 * razão de esta função existir.
 *
 * @param {string} prefix  saída de `tenantPrefix` (formato validado)
 * @param {...(string|number)} segments  ao menos um
 * @returns {string} `t_<hash>/<seg>/<seg>…`
 */
function keyFor(prefix, ...segments) {
  assertStoragePrefix(prefix);   // guarda única do formato (tenant-identifiers.js)
  if (segments.length === 0) {
    throw asError(fieldInvalidValue('objectKeySegments', '(vazio)', 'ao menos um segmento além do prefixo'));
  }
  const key = [prefix, ...segments.map(sanitizeSegment)].join('/');
  if (key.length > OBJECT_KEY_MAX) {
    throw asError(fieldInvalidValue('objectKey', `${key.length} caracteres`, `no máximo ${OBJECT_KEY_MAX} (ObjectRegistry.objectKey)`));
  }
  return key;
}

/**
 * Revalida a chave na PORTA de cada operação. Redundante com `keyFor` no
 * caminho feliz — e é o ponto: chave lida do `ObjectRegistry` (janitor, presign)
 * não passou por `keyFor` neste processo, e é dela que sai um DELETE.
 */
function assertPrefixedKey(key) {
  const ok = typeof key === 'string'
    && key.length <= OBJECT_KEY_MAX
    && KEY_RE.test(key)
    && !key.split('/').some((s) => s === '.' || s === '..');
  if (!ok) {
    throw asError(fieldInvalidValue(
      'objectKey', key === undefined ? 'undefined' : String(key),
      'chave prefixada por t_<16 hex>/ e montada por keyFor (ADR-0008)'
    ));
  }
  return key;
}

// ── Operações ───────────────────────────────────────────────────────────────

/** Ausência de objeto no shape medido (name 'NotFound' + 404). */
function isNotFound(err) {
  return err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;
}

/**
 * Upload streaming (multipart quando preciso) — nunca materializa o artefato em
 * memória (P5): o XLSX/NDJSON.gz é escrito no stream enquanto sobe.
 *
 * @param {{key: string, body: import('stream').Readable|Buffer|string, contentType?: string}} params
 * @returns {Promise<{etag: string|undefined}>}
 */
async function putStream({ key, body, contentType = DEFAULT_CONTENT_TYPE, s3: s3Override } = {}) {
  // `s3Override` = { client, bucket } EFÊMERO montado de uma Destination do
  // ASSINANTE (F6b, modo avançado). A guarda de prefixo só vale no bucket
  // COMPARTILHADO do provider — no bucket do próprio cliente o prefixo
  // `t_<hash>/` não significa nada (o bucket inteiro é dele) e exigi-lo
  // vazaria o hash interno de tenant para fora do nosso domínio.
  if (!s3Override) assertPrefixedKey(key);
  const { client, bucket } = s3Override || s3();
  const upload = new Upload({
    client,
    params: { Bucket: bucket, Key: key, Body: body, ContentType: contentType },
    queueSize: UPLOAD_QUEUE_SIZE,
    partSize: UPLOAD_PART_SIZE,
    leavePartsOnError: false,
  });
  const res = await upload.done();
  return { etag: res?.ETag };
}

/**
 * Stream de LEITURA do objeto (F6b — replay/backfill lê o NDJSON arquivado).
 * Erro de rede propaga; ausência propaga TAMBÉM (diferente do headObject):
 * quem pede replay de objeto que sumiu precisa ver a falha, não um stream vazio.
 *
 * @param {{key: string, s3?: {client: object, bucket: string}}} params
 * @returns {Promise<import('stream').Readable>}
 */
async function getStream({ key, s3: s3Override } = {}) {
  if (!s3Override) assertPrefixedKey(key);
  const { client, bucket } = s3Override || s3();
  const r = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  return r.Body;
}

/**
 * Cliente S3 EFÊMERO a partir das propriedades de uma Destination do assinante
 * (`MAV.connectorType=ARCHIVE` — F6b, master §4.6c). SEM cache de propósito:
 * a credencial é do CLIENTE, rotacionável/revogável por ele, e o produto a usa
 * transitoriamente por chamada — nunca a persiste, loga ou retém.
 *
 * Receita medida (ETAPA 0.3 do PROMPT da F6b): `MAV.bucket` + `MAV.host`
 * (endpoint) + `MAV.region` (opcional) nas Additional Properties; access key e
 * secret nos campos User/Password da própria destination (credential store da
 * BTP, cifrado em repouso do lado da plataforma do cliente).
 */
function clientFromDestination(properties, destination) {
  const bucket = properties?.['MAV.bucket'];
  const host = properties?.['MAV.host'] || destination?.url;
  const accessKeyId = destination?.username ?? destination?.user;
  const secretAccessKey = destination?.password;
  const faltando = [
    ['MAV.bucket', bucket], ['MAV.host/URL', host],
    ['User (access key)', accessKeyId], ['Password (secret)', secretAccessKey],
  ].filter(([, v]) => !v).map(([k]) => k);
  if (faltando.length) {
    throw asError(fieldInvalidValue('archiveDestination', faltando.join(', '), 'destination ARCHIVE completa (receita da doc de evidência)'));
  }
  return {
    client: new S3Client({
      region: properties?.['MAV.region'] || 'us-east-1',
      endpoint: normalizeEndpoint(host),
      credentials: { accessKeyId, secretAccessKey },
    }),
    bucket,
  };
}

/**
 * Metadados do objeto, ou **null** quando não existe. `null` em vez de throw
 * porque "não está lá" é resposta ESPERADA para o janitor (reconciliação) e
 * para o fecho do executor — erro de rede continua propagando.
 *
 * @returns {Promise<{sizeBytes: number, contentType: string|undefined}|null>}
 */
async function headObject(key, { s3: s3Override } = {}) {
  if (!s3Override) assertPrefixedKey(key);
  const { client, bucket } = s3Override || s3();
  try {
    const r = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { sizeBytes: Number(r?.ContentLength ?? 0), contentType: r?.ContentType };
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

/**
 * URL assinada de GET. O download NUNCA passa pelo CAP (P6) — quem chama já
 * resolveu a chave a partir do `ObjectRegistry` e registrou o `ObjectAccessLog`.
 *
 * @param {string} key
 * @param {number} ttlSeconds  `PRESIGNED_TTL_SECONDS` do service (default 300)
 * @returns {Promise<string>}
 */
async function presignGet(key, ttlSeconds) {
  assertPrefixedKey(key);
  const ttl = Number(ttlSeconds);
  if (!Number.isInteger(ttl) || ttl <= 0) {
    throw asError(fieldInvalidValue('ttlSeconds', String(ttlSeconds), 'inteiro de segundos > 0'));
  }
  const { client, bucket } = s3();
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  // Ver _setClient: só o stub tem `getSignedUrl`; o client real vai pelo presigner.
  if (typeof client.getSignedUrl === 'function') return client.getSignedUrl(command, { expiresIn: ttl });
  return getSignedUrl(client, command, { expiresIn: ttl });
}

/**
 * Remove o objeto. **Idempotente**: objeto já ausente não é erro — o janitor é
 * o único apagador (P7) e re-executa sobre a mesma lista quando um sweep morre
 * no meio; um throw ali travaria a expiração dos demais.
 */
async function deleteObject(key, { s3: s3Override } = {}) {
  if (!s3Override) assertPrefixedKey(key);
  const { client, bucket } = s3Override || s3();
  try {
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
}

/**
 * Listagem ESCOPADA — a única que existe na superfície do produto (ADR-0008
 * decisão 4). Não há variante sem prefixo, e prefixo fora do formato é recusado
 * pela guarda única: uma listagem "só para diagnóstico" sem prefixo enxergaria
 * o bucket inteiro, de todos os tenants.
 *
 * @param {string} prefix  saída de `tenantPrefix`
 * @returns {Promise<Array<{key: string, sizeBytes: number}>>}
 */
async function listByTenantPrefix(prefix) {
  assertStoragePrefix(prefix);
  const { client, bucket } = s3();
  const out = [];
  let token;
  do {
    const r = await client.send(new ListObjectsV2Command({
      Bucket: bucket,
      // Barra explícita: o prefixo é o 1º SEGMENTO, não um começo de string
      // qualquer (o formato de 16 hex já impede sobreposição entre tenants,
      // mas a intenção fica legível na chamada).
      Prefix: `${prefix}/`,
      ContinuationToken: token,
    }));
    for (const o of r?.Contents || []) out.push({ key: o.Key, sizeBytes: Number(o.Size ?? 0) });
    token = r?.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return out;
}

module.exports = {
  OBJECT_KEY_MAX,
  tenantPrefix,
  keyFor,
  putStream,
  getStream,
  clientFromDestination,
  headObject,
  presignGet,
  deleteObject,
  listByTenantPrefix,
  credentials,
  _setClient,
  _resetClient,
};
