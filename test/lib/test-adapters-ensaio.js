#!/usr/bin/env node
'use strict';

// TC-ADP-7/8 — o ENSAIO DE CONFORMIDADE da ADR-0039 r.5 (TC-MRA-13 do master).
//
// O que ele prova, e por que nenhuma outra suíte prova:
//
//   Acrescentar uma origem que cumpre o contrato exige APENAS os artefatos
//   dela. Toda suíte de paridade compara nomes de registries — e nome bate
//   com consumidor quebrado. Aqui uma origem que não existe em `srv/` é
//   acrescentada a uma CÓPIA do produto, o índice é regerado lá, e os
//   consumidores REAIS (normalizador, catálogo de atributos, redação de dado
//   pessoal, planejador de análise, validador de conteúdo, catálogo de tipos,
//   verificação de destination, executor de varredura, porta push) são
//   executados contra ela, num processo limpo.
//
//   A prova só vale com a segunda metade: TODO arquivo da cópia que não seja
//   do adaptador novo tem `sha256` idêntico ao original. Sem isso, "funcionou"
//   poderia significar "o ensaio remendou o produto".
//
//   E a terceira: o pack que casa o atributo novo é RECUSADO pelo produto de
//   hoje, com `content_pack_invalid`. Uma evidência que passasse dos dois
//   lados não discriminaria nada.
//
// TC-ADP-8 fecha o movimento inverso: a guarda acusa quem volta a escrever a
// identidade de uma origem dentro de um consumidor.
//
// Mutação que a bateria discrimina (reverter depois):
//   M-ADP-4  `rule-attributes.js` itera uma lista literal de identidades em vez
//            do registry → TC-ADP-7 (evidência 3) e `check-tipo-fora-do-adaptador`
//
// Node puro: sem banco, sem CAP no processo da suíte, sem rede. A cópia é
// explícita (`copiarArvore`) — `fs.cpSync` aborta o processo nesta árvore
// (pitfalls §7.7).

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const golden = require('../_harness/adapters-golden.js');
const gerador = require('../../scripts/gen-adapters-index.js');
const packs = require('../../srv/lib/content-packs.js');
// Importado para conferir o ponto de entrada e para resolver o caminho do
// arquivo; a EXECUÇÃO é por processo filho, senão o cache de módulos do
// produto se misturaria com o da cópia e a evidência não valeria nada.
const filho = require('../_harness/adapters-ensaio-filho.js');
const CAMINHO_DO_FILHO = require.resolve('../_harness/adapters-ensaio-filho.js');

const FIXTURE = path.join(ROOT, 'test/fixtures/adapters/SYNTHETIC_BENCH');
const ID = 'SYNTHETIC_BENCH';

let failures = 0;
let passed = 0;
function it(name, fn) {
  const p = (async () => fn())();
  return p.then(
    () => { passed++; console.log(`  ok  ${name}`); },
    (e) => { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
  );
}

const sha = (abs) => crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');

/** Todo arquivo sob um diretório, em caminho relativo a ele. */
function arquivosDe(dir, prefixo = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = prefixo ? `${prefixo}/${e.name}` : e.name;
    if (e.isDirectory()) return arquivosDe(path.join(dir, e.name), rel);
    return e.isFile() ? [rel] : [];
  });
}

(async () => {
  // ── TC-ADP-7 — a origem nova entra só com os artefatos dela (TC-MRA-13) ───
  await it('TC-ADP-7: adaptador sintético é reconhecido por nove consumidores reais, sem editar o produto (TC-MRA-13)', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mav-adapters-ensaio-'));
    let limpar = true;
    try {
      // 1. cópia fiel do produto
      golden.copiarArvore(path.join(ROOT, 'srv'), path.join(tmp, 'srv'));
      // 2. SÓ arquivos novos: o diretório do adaptador e o pack que o exercita
      golden.copiarArvore(FIXTURE, path.join(tmp, 'srv/connectors/adapters', ID));
      fs.copyFileSync(path.join(FIXTURE, 'pack-sintetico.json'), path.join(tmp, 'pack-sintetico.json'));
      fs.rmSync(path.join(tmp, 'srv/connectors/adapters', ID, 'pack-sintetico.json'), { force: true });
      // 2b. a OFERTA é dado do catálogo, não código: a origem nova é citada
      //     sob o tipo aberto, com a entrada reduzida que o catálogo v3 usa.
      //     Nenhuma linha de `srv/` muda por causa disso.
      const arquivoCatalogo = path.join(tmp, 'srv/catalog/system-types.v1.json');
      const catalogoDaCopia = JSON.parse(fs.readFileSync(arquivoCatalogo, 'utf8'));
      catalogoDaCopia.types.find((t) => t.type === 'OTHER').sources.push({ connectorType: ID });
      fs.writeFileSync(arquivoCatalogo, JSON.stringify(catalogoDaCopia, null, 2) + '\n', 'utf8');
      // 3. o índice é regerado NA CÓPIA, pelo COMANDO que uma origem nova roda
      //    (`npm run gen:adapters`), e num processo com `NODE_PATH`: a cópia
      //    vive fora da árvore e os leitores precisam do SDK para carregar.
      const gen = spawnSync(process.execPath, [path.join(ROOT, 'scripts/gen-adapters-index.js'), tmp], {
        cwd: ROOT,
        env: { ...process.env, NODE_PATH: path.join(ROOT, 'node_modules') },
        encoding: 'utf8',
      });
      assert.strictEqual(gen.status, 0, `a geração do índice na cópia falhou: ${String(gen.stderr || gen.stdout).slice(0, 400)}`);
      assert.match(gen.stdout, new RegExp(`4 adaptador\\(es\\).*${ID}`), `o índice gerado não lista a origem nova: ${gen.stdout}`);

      // 4. os consumidores reais, num processo limpo
      assert.strictEqual(typeof filho.colher, 'function', 'o harness do ensaio perdeu o ponto de entrada `colher`');
      const r = spawnSync(process.execPath, [CAMINHO_DO_FILHO, tmp], {
        cwd: ROOT,
        env: { ...process.env, NODE_PATH: path.join(ROOT, 'node_modules') },
        encoding: 'utf8',
      });
      assert.strictEqual(r.status, 0, `o filho falhou: ${String(r.stderr).slice(0, 600)}`);
      // Entre as cercas: o stdout carrega o log do cds junto (e muito mais com
      // `DEBUG` no ambiente), então ler do primeiro `{` quebraria por variável
      // de ambiente.
      const bruto = String(r.stdout);
      const i = bruto.indexOf(filho.ABRE);
      const j = bruto.indexOf(filho.FECHA);
      assert.ok(i >= 0 && j > i, `o filho não devolveu o bloco de evidências: ${bruto.slice(0, 300)}`);
      const ev = JSON.parse(bruto.slice(i + filho.ABRE.length, j));

      // (1) composição
      assert.deepStrictEqual(ev.e1.identities, ['AUDITLOG', 'S4_EVENTS', 'CF_EVENTS', ID],
        'a origem nova não entrou por último na composição');
      assert.ok(ev.e1.implementados.includes(ID), 'a lista de tipos implementados não a inclui');
      // (2) normalização
      assert.strictEqual(ev.e2.eventType, 'synthetic.created');
      assert.ok(ev.e2.soDeclaradas, `o normalized saiu com chave fora da lista do adaptador: ${ev.e2.chaves}`);
      assert.deepStrictEqual(ev.e2.chaves, ['actorId', 'category', 'eventType', 'synthEmail', 'synthField']);
      assert.ok(ev.e2.hashEstavel, 'o payloadHash não é estável para o mesmo registro');
      // (3) catálogo de atributos
      assert.ok(ev.e3.temSynthField, 'o catálogo de atributos não publicou a chave da origem nova');
      assert.ok(ev.e3.synthEmailPessoal, 'a chave de dado pessoal da origem nova não chegou marcada');
      assert.strictEqual(ev.e3.eventTypeUmaVez, 1, 'a chave compartilhada foi publicada duas vezes');
      assert.strictEqual(ev.e3.total, 42, 'o catálogo deveria ter as 40 chaves de hoje + as 2 da origem nova');
      // Os metadados da E4b chegam pela origem nova sem ninguém os cadastrar.
      assert.strictEqual(ev.e3.synthFieldType, 'text', 'a chave nova chegou sem a natureza do valor');
      assert.deepStrictEqual(ev.e3.synthFieldProducers, [{ connectorType: ID, presence: 'always', categories: [] }],
        'o catálogo não publicou quem produz a chave nova, ou publicou errado');
      assert.strictEqual(ev.e3.eventTypeProdutores, 4, 'a chave compartilhada devia ganhar um quarto produtor');
      // (4) dado pessoal
      assert.ok(ev.e4.declarada, 'a redação não conhece a chave pessoal da origem nova');
      assert.ok(ev.e4.mascarou, 'o valor pessoal da origem nova saiu em claro');
      // (5) planejador de análise
      assert.ok(ev.e5.noCatalogo, 'o planejador de análise não enxerga a chave nova');
      // (6) validador de conteúdo
      assert.ok(ev.e6.aceito, `o validador de conteúdo recusou o pack na cópia: ${ev.e6.erro}`);
      // (7) ofertada por DADO, com o texto vindo do descritor
      assert.strictEqual(ev.e7.conhecido, true, 'o catálogo não reconheceu a origem citada');
      assert.strictEqual(ev.e7.disponivel, true, 'a origem citada e composta não saiu disponível');
      assert.ok(ev.e7.semViolacao, 'a consistência do catálogo quebrou com a origem nova ofertada');
      assert.ok(ev.e7.entrada, 'a entrada da origem nova não apareceu no catálogo servido');
      assert.strictEqual(ev.e7.entrada.connectorType, ID);
      assert.strictEqual(ev.e7.entrada.availability, 'available', 'a disponibilidade não foi derivada do descritor');
      assert.strictEqual(ev.e7.entrada.name, 'Synthetic bench', 'o nome não veio do descritor');
      assert.strictEqual(ev.e7.entrada.captures, 'Conformance bench events.', 'o que a origem captura não veio do descritor');
      assert.match(String(ev.e7.entrada.destinationRecipe), /"MAV\.connectorType":"SYNTHETIC_BENCH"/,
        'a receita servida não é a do descritor da origem nova');
      // (8) verificação de destination — as três camadas, com a prova nova
      assert.strictEqual(ev.e8.ok, true, `a verificação não passou: stage ${ev.e8.stage} code ${ev.e8.code}`);
      assert.strictEqual(ev.e8.stage, 'CREDENTIAL');
      assert.strictEqual(ev.e8.connectorType, ID);
      assert.strictEqual(ev.e8.depois, ev.e8.antes + 1, 'a camada 3 não chegou a chamar a prova do adaptador novo');
      // (9) varredura e porta push
      assert.ok(ev.e9.temLeitor, 'o executor de varredura não despacha para o leitor novo');
      assert.strictEqual(ev.e9.naPortaPush, false, 'uma origem de leitura apareceu na porta que recebe');

      // 5. o que executou é o produto, byte a byte
      const originais = arquivosDe(path.join(ROOT, 'srv'));
      let conferidos = 0;
      for (const rel of originais) {
        const naCopia = path.join(tmp, 'srv', rel);
        assert.ok(fs.existsSync(naCopia), `a cópia perdeu ${rel}`);
        // Duas exceções, e só duas: o índice, regerado pelo comando real, e o
        // catálogo de tipos, onde a suíte acrescentou a OFERTA da origem nova.
        // As duas são dado; o que se está provando é que nenhum CÓDIGO mudou.
        if (rel === 'connectors/adapters/index.json') continue;
        if (rel === 'catalog/system-types.v1.json') continue;
        assert.strictEqual(sha(naCopia), sha(path.join(ROOT, 'srv', rel)), `a cópia de ${rel} foi alterada — o ensaio remendou o produto`);
        conferidos += 1;
      }
      assert.ok(conferidos >= 90, `conferência fraca: só ${conferidos} arquivo(s)`);
      const novos = arquivosDe(path.join(tmp, 'srv')).filter((rel) => !originais.includes(rel));
      assert.deepStrictEqual(novos.sort(), [
        `connectors/adapters/${ID}/adapter.js`,
        `connectors/adapters/${ID}/normalize.js`,
        `connectors/adapters/${ID}/probe.js`,
        `connectors/adapters/${ID}/reader.js`,
      ], 'a cópia ganhou arquivo além dos do adaptador novo');

      // 6. e o produto de HOJE recusa o mesmo pack — é o que torna (6) discriminante
      const pack = JSON.parse(fs.readFileSync(path.join(FIXTURE, 'pack-sintetico.json'), 'utf8'));
      assert.throws(() => packs.assertValid(pack), /vocabul/i,
        'o pack passou no produto de hoje: a evidência do validador não discrimina nada');

      // 7. a identidade sintética não vazou para o produto
      for (const dir of ['srv', 'scripts']) {
        for (const rel of arquivosDe(path.join(ROOT, dir))) {
          const abs = path.join(ROOT, dir, rel);
          if (!/\.(js|json|cds)$/.test(rel)) continue;
          assert.ok(!fs.readFileSync(abs, 'utf8').includes(ID), `${dir}/${rel} cita a identidade da bancada`);
        }
      }
    } catch (e) {
      limpar = false;
      e.message = `${e.message}\n  (a cópia ficou em ${tmp} para inspeção)`;
      throw e;
    } finally {
      if (limpar) fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  // ── TC-ADP-8 — a guarda acusa o movimento inverso ────────────────────────
  await it('TC-ADP-8: a guarda acusa a identidade de origem escrita dentro de um consumidor', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mav-adapters-guarda-'));
    try {
      golden.copiarArvore(path.join(ROOT, 'srv'), path.join(tmp, 'srv'));
      const alvo = path.join(tmp, 'srv/lib/x.js');
      const rodar = () => spawnSync(process.execPath, [path.join(ROOT, 'scripts/check-tipo-fora-do-adaptador.js'), tmp], { cwd: ROOT, encoding: 'utf8' });

      fs.writeFileSync(alvo, "'use strict';\nconst tipo = 'AUDITLOG';\nmodule.exports = { tipo };\n", 'utf8');
      const acusa = rodar();
      assert.strictEqual(acusa.status, 1, 'a guarda aceitou a identidade escrita num consumidor');
      assert.match(`${acusa.stdout}${acusa.stderr}`, /srv\/lib\/x\.js:2/, 'a acusação não aponta arquivo e linha');

      fs.writeFileSync(alvo, "'use strict';\n// tipo-literal-ok -- ensaio da guarda\nconst tipo = 'AUDITLOG';\nmodule.exports = { tipo };\n", 'utf8');
      const limpo = rodar();
      assert.strictEqual(limpo.status, 0, `a isenção declarada não foi respeitada: ${limpo.stdout}`);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
