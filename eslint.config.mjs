// eslint.config.mjs — lint estático do backend (PLAN_CTX_QUALIDADE_ESTATICA).
//
// Config oficial CAP (padrão já provado no repo de referência do harvest — §1.5
// do MASTER, cópia adaptada, nunca import): `cds.recommended` traz
// eslint:recommended + os globals do CAP (cds, SELECT, INSERT, UPDATE, DELETE…).
// Sem eles todo handler CQL viraria falso positivo de `no-undef` — e `no-undef`
// é exatamente a regra que pega a classe do bug do `iss` (destinations.js:330,
// health-check 2026-08-10: recusa de segurança virando 500 opaco).
//
// A devDependency é `eslint@^10`, não ^9: `@sap/cds@10` traz `@eslint/js@10`
// como peer, e esse pacote exige `eslint@^10` — ^9 não resolve sem
// --legacy-peer-deps, que quebraria o `npm ci` do CI (finding F1 da execução).
import cds from '@sap/cds/eslint.config.mjs';

export default [
  // gen/ é artefato de `cds build` — nunca lintado (fonte é srv/, db/, mtx/).
  { ignores: ['gen/**'] },
  ...cds.recommended,
  // Logging de runtime é SEMPRE cds.log (docs/standards/cap-backend.md §2.4).
  // console.* em runtime é ERRO; exceção exige `eslint-disable-next-line
  // no-console` com justificativa na linha — allowlist executável, nasce vazia
  // (invariante 11: nenhum disable preventivo). mtx/sidecar/** entra junto: é
  // runtime em CF (app `mav-ctx-mtx` do mta.yaml) e a extensão é gratuita —
  // 0 hits de console.* hoje e já usa cds.log (mtx/sidecar/server.js).
  {
    files: ['srv/**/*.js', 'mtx/sidecar/**/*.js'],
    rules: { 'no-console': 'error' },
  },
  // Em scripts/ e test/ o console É o canal de saída do contrato 0/42/FAIL
  // (docs/standards/testing.md) — e o bloco `defaults` da config oficial traz
  // no-console em 'warn' GLOBAL, que encheria o portão de ruído fora de
  // runtime. Desligar aqui segue o precedente da própria config oficial, que
  // faz o mesmo para os bin/*.js dela.
  {
    files: ['scripts/**/*.js', 'test/**/*.js'],
    rules: { 'no-console': 'off' },
  },
  // Anexos de PLAN não são runtime deste serviço: são trechos de referência que
  // rodam no NAVEGADOR (UI5), e por isso falam `sap` e `document`. Lidos pela
  // config Node, cada um vira um punhado de `no-undef` — 5 erros que derrubavam
  // `npm test` inteiro sem apontar defeito nenhum. Guarda que grita sem defeito
  // treina todo mundo a ignorá-la, então o escopo é declarado aqui em vez de
  // espalhar `eslint-disable` pelos anexos (invariante 11: nada de disable
  // preventivo no código).
  {
    files: ['docs/work/anexos/**/*.js'],
    languageOptions: {
      globals: { sap: 'readonly', window: 'readonly', document: 'readonly', location: 'readonly' },
    },
    rules: { 'no-console': 'off' },
  },
];
