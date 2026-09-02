Anexos do PLAN_CTX_WORKZONE_TOKEN_EXCHANGE (2026-09-01).

  navegador.js  cliente HTTP com cookie jar que segue os 3 tipos de redirect do
                fluxo (3xx, o `location="…"` por JS do approuter, o <meta
                name="redirect"> do XSUAA com trust OIDC).
  login.js      login OAuth completo (approuter → XSUAA → IAS logOnForm com
                j_username/j_password → callback). Credenciais SÓ por variável
                de ambiente (CTX_USER / CTX_PASS) — nunca em arquivo/argumento.

Provados em 2026-09-01 nas duas superfícies (usuário de teste autorizado pelo
operador, com rotação prevista). O executor os usa nas TC-TOK-04…09.
Arquivos .js/.txt aqui são ignorados por gen-index e lint-doc-links (só .md).
