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
