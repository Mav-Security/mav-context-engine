#!/usr/bin/env node
'use strict';

// TC-F7-15 (parte unitária) — resolução de idioma do TEXTO DE CONTEÚDO.
//
// Este módulo é a allowlist do §4 do contrato de erro virando código: locale
// suportado responde no idioma pedido; locale desconhecido cai no padrão do
// projeto por DECISÃO, nunca por `default_language` do framework. Sem o
// guard, um upgrade de configuração do CAP mudaria o idioma de todos os
// clientes de locale exótico em silêncio.
//
// O outro eixo é a FORMA do campo. Duas formas existem de propósito:
//   { pt, en }       -> texto que o cliente LÊ, os dois idiomas obrigatórios
//   string crua      -> valor LITERAL a copiar (`HTTP`, `AUDITLOG`, uma URL)
// O que decide não é "esta frase se traduz?" — é "o cliente lê ou copia?".
// A primeira pergunta depende de julgamento ("Audit Log API é nome próprio?")
// e o julgamento erra; a segunda é uma propriedade do campo. Por isso
// `name`/`description`/`captures` exigem a forma de objeto por ESTRUTURA, e
// a rede heurística de acentos só sobra para os valores de receita.
//
// Mutação que prova o caso (M0): trocar o fallback de `resolveLocale` por
// `return tag` (devolver o locale cru) → o caso 'ja' tem de falhar.
// Mutação (M1): fazer `pickText` devolver a chave/`fieldPath` quando falta o
// idioma → o caso do fallback de texto tem de falhar.

const assert = require('node:assert');
const i18n = require('../../srv/lib/i18n-content.js');

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

console.log('\n── TC-F7-15u: resolução de idioma do conteúdo (srv/lib/i18n-content.js) ──');

// ── Allowlist e fallback ─────────────────────────────────────────────────────

check('locale suportado passa como está', () => {
  assert.strictEqual(i18n.resolveLocale('pt'), 'pt');
  assert.strictEqual(i18n.resolveLocale('en'), 'en');
});

check('variante regional é normalizada (contrato medido do req.locale e além dele)', () => {
  // O CAP já entrega 'pt' para `Accept-Language: pt-BR`, mas o helper não
  // depende disso: ele é chamado também por caminhos sem request.
  assert.strictEqual(i18n.resolveLocale('pt-BR'), 'pt');
  assert.strictEqual(i18n.resolveLocale('en-US'), 'en');
  assert.strictEqual(i18n.resolveLocale('EN_us'), 'en');
  assert.strictEqual(i18n.resolveLocale('  En  '), 'en');
});

check('locale NÃO suportado cai no padrão do projeto — nunca no do framework', () => {
  // Padrão é INGLÊS ([ADR-0032]): idioma universal do produto. Um locale que
  // o produto não fala recebe en, nunca o `default_language` do framework e
  // nunca a chave crua.
  assert.strictEqual(i18n.resolveLocale('ja'), 'en');
  assert.strictEqual(i18n.resolveLocale('ja-JP'), 'en');
  assert.strictEqual(i18n.resolveLocale('de'), 'en');
  assert.strictEqual(i18n.resolveLocale('zz'), 'en');
  // E o português continua sendo idioma suportado de primeira classe — é por
  // ele que a resolução é exercitada (decisão 5 do ADR).
  assert.strictEqual(i18n.resolveLocale('pt-BR'), 'pt');
});

check('locale ausente/lixo cai no padrão do projeto', () => {
  for (const v of [undefined, null, '', '   ', 0, {}, []]) {
    assert.strictEqual(i18n.resolveLocale(v), i18n.DEFAULT_LOCALE, `falhou para ${JSON.stringify(v)}`);
  }
});

check('o padrão do projeto está DENTRO da allowlist (senão o fallback não resolveria)', () => {
  assert.ok(i18n.SUPPORTED_LOCALES.includes(i18n.DEFAULT_LOCALE));
  assert.strictEqual(i18n.DEFAULT_LOCALE, 'en',
    'o idioma padrão do produto é inglês ([ADR-0032]) — trocar isto muda a resposta do produto inteiro');
});

// ── pickText: as duas formas ────────────────────────────────────────────────

check('string crua vale para qualquer idioma (texto invariante)', () => {
  assert.strictEqual(i18n.pickText('Audit Log API', 'en'), 'Audit Log API');
  assert.strictEqual(i18n.pickText('Audit Log API', 'pt'), 'Audit Log API');
});

check('objeto por locale devolve o idioma pedido', () => {
  const v = { pt: 'Outro sistema', en: 'Other system' };
  assert.strictEqual(i18n.pickText(v, 'pt'), 'Outro sistema');
  assert.strictEqual(i18n.pickText(v, 'en'), 'Other system');
});

check('idioma faltando cai no PADRÃO — jamais na chave crua na tela', () => {
  // Este é o critério que separa a solução escolhida da alternativa "backend
  // devolve chaves": texto que falta sai legível (no idioma errado), nunca
  // como identificador técnico no meio do assistente.
  const soEn = { en: 'Other system' };
  assert.strictEqual(i18n.pickText(soEn, 'pt'), 'Other system');
  const vazio = { en: 'Other system', pt: '' };
  assert.strictEqual(i18n.pickText(vazio, 'pt'), 'Other system', 'string vazia deveria ser tratada como ausente');
  // E o caminho inverso: campo só em pt pedido em en cai no padrão... que é o
  // próprio en; sem ele, o texto legível que existir é melhor que a chave.
  assert.strictEqual(i18n.pickText({ pt: 'Outro sistema' }, 'en'), 'Outro sistema',
    'texto que falta sai legível no idioma errado, jamais como identificador técnico');
});

check('ausência devolve null (campo opcional continua opcional)', () => {
  assert.strictEqual(i18n.pickText(null, 'pt'), null);
  assert.strictEqual(i18n.pickText(undefined, 'pt'), null);
  assert.strictEqual(i18n.pickText({}, 'pt'), null);
  assert.strictEqual(i18n.pickText([], 'pt'), null);
  assert.strictEqual(i18n.pickText(42, 'pt'), null);
});

// ── translationViolations: o que a suíte cobra do conteúdo ──────────────────

check('campo completo não gera violação', () => {
  assert.deepStrictEqual(i18n.translationViolations({ pt: 'a', en: 'b' }, 'x'), []);
  assert.deepStrictEqual(i18n.translationViolations('Audit Log API', 'x'), []);
});

check('idioma faltando é violação NOMEADA (o autor sabe qual campo e qual idioma)', () => {
  const v = i18n.translationViolations({ pt: 'a' }, 'IAS.description');
  assert.strictEqual(v.length, 1, `esperava 1 violação, veio ${v.length}`);
  assert.match(v[0], /IAS\.description/);
  assert.match(v[0], /'en'/);
});

check('campo de leitura em string crua é violação — MESMO em inglês', () => {
  // O caso que obriga a regra a ser estrutural: "Audit Log API" está correto
  // nos dois idiomas, mas aceitá-lo cru ensina a forma errada ao autor
  // seguinte, que escreveria "Outro sistema" do mesmo jeito.
  const v = i18n.translationViolations('Audit Log API', 'IAS.captures', { translatable: true });
  assert.strictEqual(v.length, 1);
  assert.match(v[0], /string crua/);
  assert.deepStrictEqual(
    i18n.translationViolations('Outro sistema', 'OTHER.name', { translatable: true }).length, 1,
    'português SEM acento também tem de ser pego — é o furo da heurística'
  );
});

check('a rede de acentos NÃO substitui a regra estrutural (limite declarado)', () => {
  // Prova explícita do furo, para que ninguém confie na heurística no lugar
  // da forma de objeto: "Outro sistema" é português e não tem acento nenhum.
  assert.ok(!i18n.PT_ONLY_CHARS.test('Outro sistema'));
  assert.deepStrictEqual(i18n.translationViolations('Outro sistema', 'x'), [],
    'sem `translatable`, a heurística sozinha deixa passar — por isso ela não guarda campo de leitura');
});

check('valor literal de receita em português é pego pela rede de acentos', () => {
  const v = i18n.translationViolations('URL da instância auditlog-management', 'AUDITLOG.destinationRecipe.URL');
  assert.strictEqual(v.length, 1, `esperava 1 violação, veio ${v.length}: ${v}`);
  assert.match(v[0], /português/);
});

check('literal de receita legítimo NÃO é falso positivo', () => {
  for (const valor of ['HTTP', 'OAuth2ClientCredentials', 'AUDITLOG', 'https://help.sap.com/docs']) {
    assert.deepStrictEqual(i18n.translationViolations(valor, 'x'), [], `falso positivo em "${valor}"`);
  }
});

check('locale fora da allowlist é violação (texto que ninguém resolveria)', () => {
  const v = i18n.translationViolations({ pt: 'a', en: 'b', fr: 'c' }, 'x');
  assert.strictEqual(v.length, 1);
  assert.match(v[0], /fr/);
});

check('campo obrigatório ausente é violação; opcional ausente não é', () => {
  assert.strictEqual(i18n.translationViolations(null, 'x', { required: true }).length, 1);
  assert.deepStrictEqual(i18n.translationViolations(null, 'x'), []);
  assert.deepStrictEqual(i18n.translationViolations(undefined, 'x', { translatable: true }), []);
});

check('tipo inesperado é violação (array/número não são texto)', () => {
  assert.strictEqual(i18n.translationViolations(['a'], 'x').length, 1);
  assert.strictEqual(i18n.translationViolations(7, 'x').length, 1);
});

console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
