'use strict';

// CF_EVENTS — audit events da Cloud Foundry API v3 da org do assinante, regime pull.
module.exports = Object.freeze({
  identity: 'CF_EVENTS',
  contract: 1,
  since: '2026-09-02',
  regime: 'pull',
  reader: require('./reader'),
  probe: require('./probe'),
  push: null,
  normalize: require('./normalize'),
  // O que o assistente de onboarding mostra desta origem vive aqui; o
  // catálogo de tipos só diz quem a oferece.
  onboarding: {
    "name": {
      "pt": "CF Events",
      "en": "CF Events"
    },
    "captures": {
      "pt": "Ciclo de vida de apps e serviços: deploy, restart, bind/unbind, escala.",
      "en": "App and service lifecycle: deploy, restart, bind/unbind, scaling."
    },
    "guide": "https://v3-apidocs.cloudfoundry.org/version/3.160.0/#audit-events",
    "destinationRecipe": {
      "Type": "HTTP",
      "Authentication": "OAuth2Password",
      "URL": {
        "pt": "API endpoint do Cloud Foundry da SUA subaccount, copiado do Cockpit → Overview → API Endpoint. O sufixo de região varia (us10, us10-001, eu10, eu10-004…) — copie o seu, não o do exemplo. Ex.: https://api.cf.us10-001.hana.ondemand.com",
        "en": "Cloud Foundry API endpoint of YOUR subaccount, copied from Cockpit → Overview → API Endpoint. The region suffix varies (us10, us10-001, eu10, eu10-004…) — copy yours, not the one in the example. E.g. https://api.cf.us10-001.hana.ondemand.com"
      },
      "tokenServiceURL": {
        "pt": "Pegue a URL acima, troque SÓ o api por uaa e acrescente /oauth/token — mantendo o MESMO sufixo de região. Ex.: para https://api.cf.us10-001.hana.ondemand.com use https://uaa.cf.us10-001.hana.ondemand.com/oauth/token. Sufixo diferente do da URL é o erro mais comum aqui: o token sai de um landscape e é apresentado a outro, onde o seu usuário tem outra identidade — a conexão passa na verificação e a fonte nunca traz nada.",
        "en": "Take the URL above, replace ONLY api with uaa and append /oauth/token — keeping the SAME region suffix. E.g. for https://api.cf.us10-001.hana.ondemand.com use https://uaa.cf.us10-001.hana.ondemand.com/oauth/token. A suffix that differs from the URL is the most common mistake here: the token is issued by one landscape and presented to another, where your user has a different identity — the connection check passes and the source never brings anything."
      },
      "clientId": "cf",
      "clientSecret": {
        "pt": "Deixe em branco — o client público cf do UAA não tem segredo",
        "en": "Leave it empty — the public UAA client cf has no secret"
      },
      "User": {
        "pt": "Usuário técnico do Cloud Foundry com o papel Org Auditor na org observada",
        "en": "Technical Cloud Foundry user with the Org Auditor role in the observed org"
      },
      "Password": {
        "pt": "Senha do usuário técnico",
        "en": "Technical user password"
      },
      "MAV.connectorType": "CF_EVENTS",
      "MAV.cfOrgGuid": {
        "pt": "GUID da org observada (Cockpit → Overview → Org ID) — crie 1 conexão por org",
        "en": "GUID of the observed org (Cockpit → Overview → Org ID) — create 1 connection per org"
      },
      "_hint": {
        "pt": "ATENÇÃO — o Cloud Foundry responde 200 com ZERO eventos em vez de recusar, então uma conexão mal cadastrada PASSA na verificação e a fonte fica muda. As duas causas, na ordem de frequência: (1) tokenServiceURL de um landscape diferente do da URL — confira que o sufixo de região é o mesmo nos dois; (2) o usuário sem o papel Org Auditor na org observada. Teste em 30 segundos, logado com o mesmo usuário: cf curl \"/v3/organizations?guids=<GUID da org>\" tem de devolver total_results 1; devolvendo 0, a fonte não vai trazer nada e o problema é um dos dois acima. O Cloud Foundry guarda os audit events por poucos dias (cerca de 7): não deixe a fonte desabilitada por longos períodos.",
        "en": "BEWARE — Cloud Foundry answers 200 with ZERO events instead of refusing, so a badly configured connection PASSES the check and the source stays mute. The two causes, in order of frequency: (1) a tokenServiceURL from a different landscape than the URL — make sure the region suffix is the same in both; (2) the user without the Org Auditor role in the observed org. A 30-second test, signed in as the same user: cf curl \"/v3/organizations?guids=<org GUID>\" must return total_results 1; if it returns 0, the source will bring nothing and the cause is one of the two above. Cloud Foundry keeps audit events for only a few days (about 7): do not leave the source disabled for long periods."
      }
    }
  },
});
