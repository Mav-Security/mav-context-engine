'use strict';

// S4_EVENTS — eventos de negócio do S/4HANA entregues pelo SAP Event Mesh no
// webhook do produto, regime push: aqui não se conecta a lugar nenhum.
module.exports = Object.freeze({
  identity: 'S4_EVENTS',
  contract: 1,
  since: '2026-08-19',
  regime: 'push',
  reader: null,
  probe: null,
  push: require('./push'),
  normalize: require('./normalize'),
  // O que o assistente de onboarding mostra desta origem vive aqui; o
  // catálogo de tipos só diz quem a oferece.
  onboarding: {
    "name": {
      "pt": "Eventos de negócio via SAP Event Mesh",
      "en": "Business events via SAP Event Mesh"
    },
    "captures": {
      "pt": "Criação, alteração e exclusão dos objetos de negócio que você habilitar no S/4 (parceiro de negócios, pedido de venda, pedido de compra e demais eventos do catálogo do seu sistema).",
      "en": "Creation, change and deletion of the business objects you enable in S/4 (business partner, sales order, purchase order and the other events in your system catalogue)."
    },
    "guide": "https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/810dfd34f2bf435296198c563b3ad2f1/2c8b1f8a9d5b4c0e9f9e2a1b3c4d5e6f.html",
    "destinationRecipe": null,
    "setup": {
      "pt": "Pré-requisitos: (1) event enablement no S/4 — no S/4 privado exige o add-on de enablement e o canal de saída configurado; no S/4 Cloud a emissão é nativa; (2) entitlements enterprise-messaging e enterprise-messaging-hub na SUA subaccount; (3) uma subscription do tipo webhook no Event Mesh apontando para a URL que a ação regeneratePushCredential devolve, com o segredo dela. NÃO existe destination a criar: o produto não conecta em lugar nenhum neste regime.",
      "en": "Prerequisites: (1) event enablement in S/4 — private S/4 needs the enablement add-on and the outbound channel configured; S/4 Cloud emits natively; (2) enterprise-messaging and enterprise-messaging-hub entitlements in YOUR subaccount; (3) a webhook subscription in Event Mesh pointing to the URL returned by the regeneratePushCredential action, using its secret. There is NO destination to create: the product does not connect anywhere in this regime."
    }
  },
});
