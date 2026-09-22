'use strict';

// AUDITLOG — SAP Audit Log Retrieval API da subaccount do assinante, regime pull.
// A composição em ../compose.js lê este objeto; nenhum consumidor o lê direto.
module.exports = Object.freeze({
  identity: 'AUDITLOG',
  contract: 1,
  since: '2026-08-08',
  regime: 'pull',
  reader: require('./reader'),
  probe: require('./probe'),
  push: null,
  normalize: require('./normalize'),
  // O que o assistente de onboarding mostra desta origem vive aqui; o
  // catálogo de tipos só diz quem a oferece.
  onboarding: {
    "name": {
      "pt": "Audit Log API",
      "en": "Audit Log API"
    },
    "captures": {
      "pt": "Autenticação, emissão de token, mudanças de role collection, service bindings e alterações de configuração da subaccount.",
      "en": "Authentication, token issuing, role collection changes, service bindings and subaccount configuration changes."
    },
    "guide": "https://help.sap.com/docs/btp/sap-business-technology-platform/audit-log-retrieval-api-usage-for-subaccounts-in-cloud-foundry-environment",
    "destinationRecipe": {
      "Type": "HTTP",
      "Authentication": "OAuth2ClientCredentials",
      "URL": {
        "pt": "URL da instância auditlog-management (plano default) da SUA subaccount",
        "en": "URL of the auditlog-management instance (default plan) in YOUR subaccount"
      },
      "MAV.connectorType": "AUDITLOG",
      "_hint": {
        "pt": "Crie a instância `auditlog-management` (plano `default`), gere uma service key e use clientid/clientsecret/url dela na destination.",
        "en": "Create the `auditlog-management` instance (`default` plan), generate a service key and use its clientid/clientsecret/url in the destination."
      }
    }
  },
});
