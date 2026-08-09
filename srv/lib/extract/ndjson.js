'use strict';

/**
 * ndjson.js — gerador STREAMING do artefato de corpus (`CORPUS_NDJSON`).
 *
 * O corpus é o par bruto da evidência (ADR-0009): uma linha JSON por evento,
 * comprimida em gzip, para reprocessamento e treino. Quem monta a linha é o
 * exporter (envelope mínimo `eventId`/`occurredAt`/`sourceId` + o `normalized`
 * cru); aqui só existe a mecânica de escrever sem acumular.
 *
 * Duas restrições explicam o formato:
 *
 *  1. **Backpressure é obrigatório, não otimização.** `gzip.write()` devolvendo
 *     `false` significa que o buffer do gzip encheu porque o destino (upload
 *     multipart para o Object Store) não vazou ainda. Ignorar isso mantém o
 *     enfileiramento em memória do processo — exatamente o que o streaming
 *     ponta a ponta (P5) existe para evitar num export de milhões de eventos.
 *     Por isso `addLine` é `async`: o chamador PRECISA dar `await`.
 *  2. **Uma linha = um `JSON.stringify`.** Quebra de linha dentro de um valor
 *     sai escapada (`\n`), então o `\n` separador nunca é ambíguo — é o que
 *     torna o arquivo lido linha a linha sem parser de estado.
 *
 * O gzip é de `node:zlib` (core) — nenhuma dependência nova.
 */

const zlib = require('node:zlib');
const { once } = require('node:events');

/**
 * Abre um escritor NDJSON gzipado sobre `outStream`.
 *
 * @param {import('node:stream').Writable} outStream destino (o exporter liga ao upload)
 * @param {{ gzip?: import('node:zlib').ZlibOptions }} [options]
 * @returns {{ addLine(obj: object): Promise<void>, commit(): Promise<void>, _stats(): { lines: number, drains: number } }}
 */
function createNdjsonWriter(outStream, options = {}) {
  if (!outStream || typeof outStream.write !== 'function') {
    throw new TypeError('createNdjsonWriter: outStream precisa ser um stream gravável');
  }

  const gzip = zlib.createGzip(options.gzip || {});

  // Promessa que SÓ rejeita. Serve a dois usos: o `commit()` a corre contra o
  // fecho e o `addLine` a corre contra o dreno — destino morto nunca emite
  // 'drain', e sem essa corrida o export ficaria pendurado até o teto de
  // runtime do job em vez de falhar com o erro real do upload.
  const failed = new Promise((_resolve, reject) => {
    gzip.once('error', reject);
    outStream.once('error', reject);
  });
  // A falha real sai pelo `addLine`/`commit()`; este catch existe só para uma
  // falha precoce não virar unhandledRejection antes de alguém esperá-la.
  failed.catch(() => {});

  // O fecho só é verdade quando o DESTINO terminou de escrever: resolver no
  // 'end' do gzip diria "comprimi tudo" enquanto bytes ainda estariam no ar.
  const finished = new Promise((resolve) => { outStream.once('finish', resolve); });

  gzip.pipe(outStream);

  let lines = 0;
  let drains = 0;
  let commitPromise = null;

  return {
    async addLine(obj) {
      if (commitPromise) throw new Error('createNdjsonWriter: addLine após commit');
      // `JSON.stringify(undefined)` devolve `undefined` e escreveria a palavra
      // "undefined" como se fosse um registro — linha inválida no corpus.
      const payload = JSON.stringify(obj);
      if (payload === undefined) {
        throw new TypeError('createNdjsonWriter: addLine exige um valor serializável em JSON');
      }
      lines += 1;
      if (!gzip.write(payload + '\n')) {
        drains += 1;
        await Promise.race([once(gzip, 'drain'), failed]);
      }
    },

    /** Fecha o gzip. Resolve quando o `outStream` termina de escrever. */
    commit() {
      if (!commitPromise) {
        gzip.end();
        commitPromise = Promise.race([finished, failed]).then(() => undefined);
      }
      return commitPromise;
    },

    /** Diagnóstico de teste (padrão dos hooks `_` do repo) — não é contrato de produção. */
    _stats() { return { lines, drains }; },
  };
}

module.exports = { createNdjsonWriter };
