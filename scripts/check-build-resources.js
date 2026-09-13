#!/usr/bin/env node
'use strict';

/**
 * check-build-resources.js — pós-condição do `npm run build`.
 *
 * POR QUE ISTO EXISTE (medido em 2026-08-19, custou um dia de diagnóstico):
 * o `cds build` gera `gen/mtx/sidecar/_main/resources.tgz` — o pacote com os
 * artefatos HDI que o sidecar usa para migrar o schema de CADA assinante. Em
 * Windows o empacotamento pode falhar **em silêncio** (o próprio builder do
 * cds-dk avisa: "resources.tgz was not created - tar may have silently failed.
 * Run 'npm add -D tar' as a workaround"), e o efeito só aparece muito depois:
 *
 *   build verde → deploy verde → `cds-mtx upgrade` verde ("successfully
 *   deployed to tenant …") → e a coluna nova simplesmente NÃO existe no
 *   container do assinante, com o runtime falhando por
 *   `invalid column name` numa mensagem que não menciona deploy nenhum.
 *
 * Sem resources.tgz o sidecar não tem de onde tirar DDL: em produção o
 * `getResources` procura SÓ esse arquivo, e o caminho alternativo (compilar do
 * CSN) só roda com extensibilidade ligada, que este produto não usa.
 *
 * A regra, portanto: **artefato de migração ausente é falha de build**, não
 * aviso. Quem quebra aqui perde minutos; quem não quebra aqui perde a
 * migração de todos os tenants sem nenhum sinal.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OBRIGATORIOS = [
  {
    caminho: 'gen/mtx/sidecar/_main/resources.tgz',
    porque: 'artefatos HDI que o sidecar deploya em cada assinante (migração de schema por tenant)',
    remediacao: "npm add -D tar   # o empacotador do cds-dk falha em silêncio sem ele no Windows",
  },
  {
    caminho: 'gen/db/src/gen/.hdiconfig',
    porque: 'modelo de TENANT compilado para HANA — fonte dos artefatos acima',
    remediacao: 'npm run build   # a task `db` do cds.build não rodou',
  },
];

/** Piso anti-vacuidade: lista de obrigatórios vazia é guarda sem corpus. */
const PISO_ARTEFATOS = 1;

/**
 * A guarda prova que MORDE antes de julgar (contrato de guarda §4.3).
 *
 * Positivo: artefato inexistente é acusado. Negativo: artefato presente e
 * NÃO vazio passa — sem esse controle, endurecer a checagem de tamanho
 * reprovaria um build correto.
 */
function selfTest() {
  let falhas = 0;
  const existe = (p) => fs.existsSync(p) && fs.statSync(p).size > 0;
  if (existe(path.join(ROOT, 'arquivo-que-nao-existe-' + Date.now() + '.tgz'))) {
    falhas += 1;
    process.stderr.write('FAIL  self-test: um caminho inexistente passou como artefato presente\n');
  }
  if (!existe(path.join(ROOT, 'package.json'))) {
    falhas += 1;
    process.stderr.write('FAIL  self-test: um arquivo que EXISTE e não é vazio foi dado como ausente\n');
  }
  if (OBRIGATORIOS.length < PISO_ARTEFATOS) {
    falhas += 1;
    process.stderr.write('FAIL  self-test: a lista de artefatos obrigatórios está vazia — a guarda mediria o vácuo\n');
  }
  if (falhas) {
    process.stderr.write('[check-build] self-test FALHOU — ' + falhas + ' caso(s).\n');
    process.exit(1);
  }
  console.log('[check-build] self-test OK — 1 mutação detectada, 2 controles negativos limpos');
}

selfTest();

const faltando = [];
for (const item of OBRIGATORIOS) {
  const abs = path.join(ROOT, item.caminho);
  if (!fs.existsSync(abs) || fs.statSync(abs).size === 0) faltando.push(item);
}

if (!faltando.length) {
  const tgz = path.join(ROOT, OBRIGATORIOS[0].caminho);
  console.log(`[check-build] OK — ${OBRIGATORIOS.length} artefato(s) de migração presentes (resources.tgz: ${fs.statSync(tgz).size} bytes)`);
  process.exit(0);
}

console.error('[check-build] FALHA — artefato de migração ausente ou vazio:');
for (const item of faltando) {
  console.error(`  • ${item.caminho}`);
  console.error(`      para que serve: ${item.porque}`);
  console.error(`      como resolver:  ${item.remediacao}`);
}
console.error('\nDeployar assim sobe um sidecar que reporta "successfully deployed" e NÃO migra o schema dos assinantes.');
process.exit(1);
