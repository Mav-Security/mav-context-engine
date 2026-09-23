# Variantes do catálogo de referência — classificação

Gerado por `node scripts/gen-rules-manifest.js --relatorio <arquivo>` a partir de `content/rules-manifest.v1.json`. Revisão da referência: `50f67740c9b057f53e098639ebc33d34870655af`.

**148 entradas:** 42 equivalent · 9 adapted · 46 insufficient-data · 42 out-of-scope · 9 proposal.

**Tempo de silêncio é editorial.** A referência traz o valor dela em cada entrada (`dedupCooldownSec`); o produto decide o seu por regra, e a tabela abaixo mostra os dois lado a lado nas entradas que viraram regra. O que o produto **herda** é a criticidade, o aviso e a chave de supressão traduzida.

| id | conector | variante | status | classe do motivo | motivo | pack/ruleKey | fixtures (+/−) | silêncio ref × produto |
|---|---|---|---|---|---|---|---|---|
| ACCESS_GROUP_CREATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-group-create | 1/1 | 0s × 60min |
| ACCESS_GROUP_CREATE | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_GROUP_DELETE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-group-delete | 1/1 | 0s × 15min |
| ACCESS_GROUP_DELETE | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_GROUP_ROLE_ADD | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-group-role-add | 1/1 | 0s × 30min |
| ACCESS_GROUP_ROLE_REMOVE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-group-role-remove | 1/1 | 0s × 30min |
| ACCESS_GROUP_UPDATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-group-update | 1/1 | 0s × 60min |
| ACCESS_GROUP_UPDATE | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_CRITICAL_PROFILE_GRANT | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_PRINCIPAL_CRITICAL_PROFILE_GRANT | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_PRINCIPAL_CRITICAL_PROFILE_GRANT | S4_PRIVATE | base-3 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_PRINCIPAL_CRITICAL_ROLE_GRANT | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_PRINCIPAL_CRITICAL_ROLE_GRANT | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_PRINCIPAL_GRANT | AUDITLOG | 1-grant-em-rolecollection-privilegiada | insufficient-data | language | não compila no dialeto do produto: when.all[4]: 'rolecollectionName' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-principal-grant | 1/1 | 0s × 30min |
| ACCESS_PRINCIPAL_GRANT | CF_EVENTS | base | adapted | policy | severidade por papel não é lógica do avaliador; desdobrada nas variantes por papel | — | 1/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT | CF_EVENTS | developer-supporter | adapted | policy | variante por papel do desdobramento de ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base: a severidade por papel da referência não é lógica que o avaliador execute, e vira uma regra por papel | btp-auditlog-identity/access-principal-grant-cf-developer-supporter | 1/1 | 0s × 60min |
| ACCESS_PRINCIPAL_GRANT | CF_EVENTS | elevacao-por-dominio-de-email-do-alvo | proposal | data | sem sinal comprovado na referência | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT | CF_EVENTS | elevacao-por-dominio-de-email-do-alvo-2 | proposal | data | sem sinal comprovado na referência | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT | CF_EVENTS | space-manager | adapted | policy | variante por papel do desdobramento de ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base: a severidade por papel da referência não é lógica que o avaliador execute, e vira uma regra por papel | btp-auditlog-identity/access-principal-grant-cf-space-manager | 1/1 | 0s × 30min |
| ACCESS_PRINCIPAL_GRANT | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT_SELF | AUDITLOG | 1-self-grant-em-rolecollection-privilegiada | insufficient-data | language | não compila no dialeto do produto: when.all[7]: 'rolecollectionName' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT_SELF | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-principal-grant-self | 1/1 | 0s × 15min |
| ACCESS_PRINCIPAL_GRANT_SELF | CF_EVENTS | base | equivalent | — | — | btp-auditlog-identity/access-principal-grant-self-cf | 1/1 | 0s × 15min |
| ACCESS_PRINCIPAL_GRANT_SELF | CF_EVENTS | fallback-por-name | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_GRANT_SELF | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE | AUDITLOG | 1-revoke-em-rolecollection-privilegiada | insufficient-data | language | não compila no dialeto do produto: when.all[4]: 'rolecollectionName' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-principal-revoke | 1/1 | 0s × 60min |
| ACCESS_PRINCIPAL_REVOKE | CF_EVENTS | base | adapted | policy | severidade por papel não é lógica do avaliador; desdobrada nas variantes por papel | — | 1/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE | CF_EVENTS | developer-supporter | adapted | policy | variante por papel do desdobramento de ACCESS_PRINCIPAL_REVOKE/CF_EVENTS/base: a severidade por papel da referência não é lógica que o avaliador execute, e vira uma regra por papel | btp-auditlog-identity/access-principal-revoke-cf-developer-supporter | 1/1 | 0s × 60min |
| ACCESS_PRINCIPAL_REVOKE | CF_EVENTS | elevacao-por-dominio-de-email-do-alvo | proposal | data | sem sinal comprovado na referência | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE | CF_EVENTS | space-manager | adapted | policy | variante por papel do desdobramento de ACCESS_PRINCIPAL_REVOKE/CF_EVENTS/base: a severidade por papel da referência não é lógica que o avaliador execute, e vira uma regra por papel | btp-auditlog-identity/access-principal-revoke-cf-space-manager | 1/1 | 0s × 30min |
| ACCESS_PRINCIPAL_REVOKE | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE_SELF | AUDITLOG | 1-self-revoke-em-rolecollection-privilegiada | insufficient-data | language | não compila no dialeto do produto: when.all[7]: 'rolecollectionName' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE_SELF | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/access-principal-revoke-self | 1/1 | 0s × 15min |
| ACCESS_PRINCIPAL_REVOKE_SELF | CF_EVENTS | base | equivalent | — | — | btp-auditlog-identity/access-principal-revoke-self-cf | 1/1 | 0s × 15min |
| ACCESS_PRINCIPAL_REVOKE_SELF | CF_EVENTS | fallback-por-name | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| ACCESS_PRINCIPAL_REVOKE_SELF | IAS_CHANGELOG | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| ACCESS_ROLE_CHILD_ADD | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_ROLE_CHILD_ADD | S4_PRIVATE | estrita | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_ROLE_CHILD_REMOVE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_ROLE_CHILD_REMOVE | S4_PRIVATE | estrita | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_ROLE_CREATE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_ROLE_DELETE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_ROLE_UPDATE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_USER_CREATE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_USER_CREATE | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| ACCESS_USER_CREATE | S4_PRIVATE | base-3 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| AUTH_ACCOUNT_LOCKED | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| AUTH_ACCOUNT_LOCKED | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| AUTH_CLIENT_AUTH_FAILED_BURST | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/auth-client-auth-failed-burst | 1/1 | 0s × 60min |
| AUTH_CLIENT_AUTH_FAILED_BURST | AUDITLOG | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| AUTH_CLIENT_AUTH_FAILED_BURST | AUDITLOG | v1-burst-severo | equivalent | — | — | btp-auditlog-security/auth-client-auth-failed-burst-severe | 1/1 | 0s × 30min |
| AUTH_IDP_CREATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/auth-idp-create | 1/1 | 0s × 30min |
| AUTH_IDP_CREATE | AUDITLOG | v1-idp-apontando-para-tenant-ias-fora-de-allowlist | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'idpHasIasTenant' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| AUTH_IDP_CREATE | AUDITLOG | v2-idp-criado-ja-com-auto-provisionamento-ativo | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'idpAddShadowUser' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| AUTH_IDP_DELETE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/auth-idp-delete | 1/1 | 0s × 15min |
| AUTH_IDP_DELETE | AUDITLOG | v1-delete-de-idp-que-estava-ativo | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'idpWasActive' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| AUTH_IDP_DELETE | AUDITLOG | v2-delete-do-idp-default | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'idpWasDefault' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| AUTH_IDP_UPDATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/auth-idp-update | 1/1 | 0s × 30min |
| AUTH_IDP_UPDATE | AUDITLOG | v1-rotacao-de-saml-metadata | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'idpMetadataChanged' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| AUTH_IDP_UPDATE | AUDITLOG | v2-mudanca-em-config-oidc-critica | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'idpOidcConfigChanged' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| MASS_CF_CLEANUP | CF_EVENTS | base | equivalent | — | — | btp-auditlog-platform/mass-cf-cleanup | 1/1 | 0s × 30min |
| MASS_CF_CLEANUP | CF_EVENTS | mass-cf-cleanup-with-bindings | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_CF_CLEANUP/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| MASS_CF_CLEANUP | CF_EVENTS | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_CF_CLEANUP/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| MASS_ROLE_REVOKE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/mass-role-revoke | 1/1 | 0s × 60min |
| MASS_ROLE_REVOKE | AUDITLOG | narrow-role-collections-privilegiadas | insufficient-data | language | não compila no dialeto do produto: when.all[4]: 'message.object.id.rolecollection_name' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| MASS_ROLE_REVOKE | AUDITLOG | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_ROLE_REVOKE/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| MASS_ROLE_REVOKE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-identity/mass-role-revoke-cf | 1/1 | 0s × 60min |
| MASS_ROLE_REVOKE | CF_EVENTS | narrow-papeis-privilegiados | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_ROLE_REVOKE/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| MASS_ROLE_REVOKE | CF_EVENTS | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_ROLE_REVOKE/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| MASS_SUBACCOUNT_DELETE_PROD | AUDITLOG | base | equivalent | — | — | btp-auditlog-platform/mass-subaccount-delete-prod | 1/1 | 0s × 15min |
| MASS_SUBACCOUNT_DELETE_PROD | AUDITLOG | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_SUBACCOUNT_DELETE_PROD/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| MASS_USER_DELETE | AUDITLOG | base | equivalent | — | — | btp-auditlog-identity/mass-user-delete | 1/1 | 0s × 60min |
| MASS_USER_DELETE | AUDITLOG | narrow-cross-origin | insufficient-data | language | não compila no dialeto do produto: aggregate.distinctField: 'message.object.id.origin' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| MASS_USER_DELETE | AUDITLOG | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em MASS_USER_DELETE/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| ACCESS_APP_SSH | CF_EVENTS | c4-access-app-ssh | proposal | data | sem sinal comprovado na referência | — | 0/0 | — × — |
| CRED_SVCKEY_SHOW | CF_EVENTS | c1-cred-svckey-show | proposal | data | sem sinal comprovado na referência | — | 0/0 | — × — |
| DEV_APP_DROPLET_DOWNLOAD | CF_EVENTS | c6-dev-app-droplet-download | proposal | data | sem sinal comprovado na referência | — | 0/0 | — × — |
| DEV_APP_LIFECYCLE_BURST | CF_EVENTS | c8-dev-app-lifecycle-burst | proposal | data | sem sinal comprovado na referência | — | 0/0 | — × — |
| PLAT_CLIENT_OPEN | S4_PRIVATE | cs4-1-plat-client-open | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| SELF | CF_EVENTS | 2-4-auto-concessao-candidatos-implementaveis-hoje | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | — × — |
| CONN_DEST_CREATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/conn-dest-create | 1/1 | 0s × 60min |
| CONN_DEST_CREATE | AUDITLOG | teste-de-disparo | insufficient-data | data | sem amostra própria que prove a variante; há amostra em CONN_DEST_CREATE/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| CONN_DEST_CREATE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| CONN_DEST_CREATE | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| CONN_DEST_DELETE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/conn-dest-delete | 1/1 | 0s × 60min |
| CONN_DEST_DELETE | AUDITLOG | teste-de-disparo | insufficient-data | data | sem amostra própria que prove a variante; há amostra em CONN_DEST_DELETE/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| CONN_DEST_UPDATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/conn-dest-update | 1/1 | 0s × 60min |
| CONN_DEST_UPDATE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| CONN_DEST_UPDATE | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| CONN_PROXY_ROUTE_CHANGE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-security/conn-proxy-route-change-cf | 3/1 | 0s × 60min |
| CONN_PROXY_ROUTE_CHANGE | CF_EVENTS | hostname-em-dominio-corporativo-critico-severidade-elevada | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'routeDomainName' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| CRED_DEST_CERT_UPLOAD | AUDITLOG | base | adapted | data | a regra do produto difere da referência em 1 ponto(s) | btp-auditlog-security/cred-dest-cert-upload | 1/1 | 0s × 30min |
| CRED_DEST_SECRET_CHANGE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/cred-dest-secret-change | 1/1 | 0s × 30min |
| CRED_OAUTH_CLIENT_CREATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/cred-oauth-client-create | 1/1 | 0s × 60min |
| CRED_OAUTH_CLIENT_DELETE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/cred-oauth-client-delete | 1/1 | 0s × 30min |
| CRED_SVCKEY_CREATE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-security/cred-svckey-create-cf | 1/1 | 0s × 60min |
| CRED_SVCKEY_CREATE | CF_EVENTS | p0-xsuaa-plan-apiaccess-broker | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'data.request.relationships.service_instance.data.guid' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| CRED_SVCKEY_CREATE | CF_EVENTS | p1-offering-sensivel | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'data.request.relationships.service_instance.data.guid' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| CRED_SVCKEY_CREATE | CF_EVENTS | teste-de-disparo | insufficient-data | data | sem amostra própria que prove a variante; há amostra em CRED_SVCKEY_CREATE/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| CRED_SVCKEY_DELETE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-security/cred-svckey-delete-cf | 1/1 | 0s × 60min |
| CRED_SVCKEY_DELETE | CF_EVENTS | p1-delete-em-offering-sensivel | insufficient-data | language | não compila no dialeto do produto: when.all[3]: 'data.request.service_instance_guid' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| CRED_SVCKEY_DELETE | CF_EVENTS | teste-de-disparo | insufficient-data | data | sem amostra própria que prove a variante; há amostra em CRED_SVCKEY_DELETE/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| AUDIT_CONFIG_CHANGE | IAS_CHANGELOG | seed | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| AUDIT_CONFIG_CHANGE | S4_PRIVATE | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| AUDIT_CONFIG_CHANGE | S4_PRIVATE | base-2 | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | — × — |
| AUDIT_SVC_DEACTIVATED | CF_EVENTS | base | equivalent | — | — | btp-auditlog-compliance/audit-svc-deactivated-cf | 1/1 | 0s × 15min |
| PLAT_ENTITLEMENT_CHANGE | AUDITLOG | base | equivalent | — | — | btp-auditlog-platform/plat-entitlement-change | 1/1 | 0s × 60min |
| PLAT_ENTITLEMENT_CHANGE | AUDITLOG | plat-entitlement-assigned-apenas-create | insufficient-data | data | sem amostra própria que prove a variante; há amostra em PLAT_ENTITLEMENT_CHANGE/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| PLAT_ENTITLEMENT_CHANGE | AUDITLOG | predicado-recomendado | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| PLAT_ENV_CREATE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-platform/plat-env-create-cf | 1/1 | 0s × 60min |
| PLAT_ENV_DELETE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-platform/plat-env-delete-cf | 1/1 | 0s × 30min |
| PLAT_QUOTA_CHANGE | AUDITLOG | base | equivalent | — | — | btp-auditlog-platform/plat-quota-change | 1/1 | 0s × 60min |
| PLAT_QUOTA_CHANGE | AUDITLOG | plat-quota-decrease-quota-reduzida | adapted | data | a regra do produto difere da referência em 6 ponto(s) | btp-auditlog-platform/plat-quota-decrease | 1/3 | 0s × 30min |
| PLAT_SUBACCOUNT_CREATE | AUDITLOG | base | equivalent | — | — | btp-auditlog-platform/plat-subaccount-create | 1/1 | 0s × 30min |
| PLAT_SUBACCOUNT_CREATE | AUDITLOG | campos-novos-observados-no-payload | insufficient-data | data | sem amostra própria que prove a variante; há amostra em PLAT_SUBACCOUNT_CREATE/AUDITLOG/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 0s × — |
| PLAT_SUBACCOUNT_CREATE | AUDITLOG | rootsubscription-create-candidato-a-plat-saas-subscription-create | proposal | data | sem sinal comprovado na referência | — | 0/0 | 0s × — |
| PLAT_SUBACCOUNT_CREATE | AUDITLOG | seed | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| PLAT_SUBACCOUNT_DELETE | AUDITLOG | base | equivalent | — | — | btp-auditlog-platform/plat-subaccount-delete | 1/1 | 0s × 15min |
| PLAT_SUBACCOUNT_DELETE | AUDITLOG | plat-saas-unsubscribe | proposal | data | sem sinal comprovado na referência | — | 0/0 | 0s × — |
| CPI_DISCARDED | CPI | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_DISCARDED | CPI | cpi-discarded-burst-burst-de-descartes | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_DISCARDED | CPI | cpi-discarded-critical-iflow-descarte-em-iflow-que-nao-deveria-descartar | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL | CPI | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL | CPI | cpi-fail-critical-iflow-iflow-em-allowlist-critica | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL | CPI | cpi-fail-escalated-apenas-estado-terminal-critico | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL_BURST | CPI | base | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL_BURST | CPI | cpi-fail-burst-critical-iflow-critico-threshold-mais-agressivo | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL_BURST | CPI | cpi-fail-burst-escalated-only-apenas-estado-terminal-humano | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| CPI_FAIL_BURST | CPI | seed | out-of-scope | scope | origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029 | — | 0/0 | 0s × — |
| DEV_DEPLOY_SENSITIVE | CF_EVENTS | 1-space-produtivo | insufficient-data | data | sem amostra própria que prove a variante; há amostra em DEV_DEPLOY_SENSITIVE/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 60s × — |
| DEV_DEPLOY_SENSITIVE | CF_EVENTS | 2-ator-fora-do-allowlist-de-deployers | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 60s × — |
| DEV_DEPLOY_SENSITIVE | CF_EVENTS | 4-mudanca-em-binding-de-servico-sensivel | insufficient-data | language | não compila no dialeto do produto: when.all[2]: 'data.request.manifest' não existe no vocabulário avaliável | — | 0/0 | 60s × — |
| DEV_DEPLOY_SENSITIVE | CF_EVENTS | base | equivalent | — | — | btp-auditlog-security/dev-deploy-sensitive-cf | 1/1 | 60s × 30min |
| DEV_DEPLOY_SENSITIVE | CF_EVENTS | seed | insufficient-data | data | sem amostra própria que prove a variante; há amostra em DEV_DEPLOY_SENSITIVE/CF_EVENTS/base que a satisfaz — portar exige decidir se a variante acrescenta sinal | — | 0/0 | 60s × — |
| INT_CREDENTIAL_CHANGE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/int-credential-change | 1/1 | 0s × 60min |
| INT_CREDENTIAL_CHANGE | AUDITLOG | int-credential-change-burst-rotacao-acelerada | insufficient-data | language | não compila no dialeto do produto: aggregate.groupBy[0]: 'als_service_id' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| INT_CREDENTIAL_CHANGE | AUDITLOG | int-credential-change-delete-eleva-delete | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| INT_IFLOW_DEPLOY | AUDITLOG | base | adapted | data | a regra do produto difere da referência em 2 ponto(s) | btp-auditlog-platform/int-iflow-deploy | 1/1 | 0s × 60min |
| INT_IFLOW_DEPLOY | AUDITLOG | int-iflow-deploy-prod-tenant-produtivo | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| INT_JDBC_DATASOURCE_CHANGE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/int-jdbc-datasource-change | 1/1 | 0s × 60min |
| INT_JDBC_DATASOURCE_CHANGE | AUDITLOG | int-jdbc-datasource-change-burst-operacoes-em-massa | insufficient-data | language | não compila no dialeto do produto: aggregate.groupBy[0]: 'als_service_id' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| INT_JDBC_DATASOURCE_CHANGE | AUDITLOG | int-jdbc-datasource-change-delete-eleva-delete | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |
| INT_KEYSTORE_BACKUP | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/int-keystore-backup | 1/1 | 0s × 30min |
| INT_SECURITY_MATERIAL_CHANGE | AUDITLOG | base | equivalent | — | — | btp-auditlog-security/int-security-material-change | 1/1 | 0s × 60min |
| INT_SECURITY_MATERIAL_CHANGE | AUDITLOG | int-security-material-change-burst-operacoes-em-massa | insufficient-data | language | não compila no dialeto do produto: aggregate.groupBy[0]: 'als_service_id' não existe no vocabulário avaliável | — | 0/0 | 0s × — |
| INT_SECURITY_MATERIAL_CHANGE | AUDITLOG | int-security-material-change-delete-eleva-delete-a-p1 | insufficient-data | data | sem amostra própria que prove a variante | — | 0/0 | 0s × — |

