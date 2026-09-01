/**
 * app-url.js — a ÚNICA fonte da base de URL de DADOS dos 7 apps.
 *
 * O mesmo zip do HTML5 Repo é servido por DUAS superfícies (ADR-0013;
 * norma ui5-frontend §5.6):
 *   standalone  https://<tenant>-mav-ctx-shell…/ctx-runs/          (documento = index.html do app)
 *   Work Zone   https://<launchpad>/<appHostId>.mavctxengine.ctxruns/~<deployId>~/
 *               (documento = /cp.portal/html5-ui5appruntime.html, NÃO a pasta do app)
 *
 * Um literal raiz-absoluto (odata/v4/main/ com barra inicial) resolve na raiz do
 * HOST — 404 no Work Zone. Um caminho relativo ao DOCUMENTO resolve em /cp.portal/… — 404 também.
 * Só a base do COMPONENTE chega ao lugar certo nas duas: é o que o UI5 registra
 * em `sap.ui.require.toUrl(<namespace>)` ("." no standalone via resourceroots;
 * "/<appHostId>.mavctxengine.<app>/~<deployId>~" no Work Zone via Component.create).
 *
 * Esta é a MESMA conta de sap/ui/core/Manifest (_oBaseUri): toUrl(namespace) + "/"
 * absolutizado contra document.baseURI. Devolvemos o `pathname` — sempre um caminho
 * raiz-absoluto CALCULADO — porque os gateways (Api.js, write.js, odata-paging)
 * distinguem "URL já resolvida" de "caminho relativo ao serviço" pela barra inicial;
 * uma base "./…" seria prefixada duas vezes no standalone.
 *
 * O namespace vem do id DESTE módulo (`<namespace>/shared/app-url`): as 7 cópias são
 * o mesmo arquivo por md5 (tools/check-shared.js) e nenhuma sabe o nome do app.
 * Fonte única em apps/shared/; cópias em apps/<app>/webapp/shared/ são artefato.
 *
 * Três guardas que LANÇAM (nunca default silencioso — o defeito que este módulo
 * impede é justamente o que "funciona numa superfície e dá 404 na outra"):
 *   1. id de módulo fora do padrão `<namespace>/shared/app-url`;
 *   2. namespace SEM resource root registrado — o loader não falha, cai no prefixo
 *      padrão ("/resources/<ns>", ui5loader getResourcePath) e toda URL de dados
 *      iria para o servidor de UI5;
 *   3. raiz do app em OUTRA origem — `pathname` a descartaria em silêncio.
 */
sap.ui.define(["module"], function (oModule) {
  "use strict";

  /** IGUAL ao `sap.app.dataSources.mainService.uri` de todo manifest (tools/check-urls.js R2b cobra). */
  var DATA_SERVICE = "odata/v4/main/";

  /** Rota do approuter da superfície corrente: central no standalone, do app no Work Zone. */
  var USER_API = "user-api/currentUser";

  var SUFIXO = "/shared/app-url";

  var sId = String(oModule && oModule.id);
  if (sId.length <= SUFIXO.length || sId.slice(-SUFIXO.length) !== SUFIXO) {
    throw new Error("app-url: id de módulo inesperado \"" + sId + "\" — esperado <namespace>" + SUFIXO);
  }

  /** `ctx-runs/shared/app-url` → `ctx-runs`; `br/com/mav/x/shared/app-url` → `br/com/mav/x` (id pontuado vira barras). */
  var sNamespace = sId.slice(0, -SUFIXO.length);

  function semBarraFinal(s) { return String(s).replace(/\/+$/, ""); }

  /** @returns {string} raiz do app como caminho raiz-absoluto, sempre com barra final */
  function base() {
    var sRegistrada = sap.ui.require.toUrl(sNamespace);
    var sPadrao = semBarraFinal(sap.ui.require.toUrl("")) + "/" + sNamespace;
    if (semBarraFinal(sRegistrada) === sPadrao) {
      throw new Error("app-url: namespace \"" + sNamespace + "\" sem resource root registrado — toUrl caiu no prefixo padrão \"" + sRegistrada + "\"");
    }
    var oRaiz = new URL(semBarraFinal(sRegistrada) + "/", document.baseURI);
    var oDocumento = new URL(document.baseURI);
    if (oRaiz.origin !== oDocumento.origin) {
      throw new Error("app-url: raiz do app em outra origem (" + oRaiz.origin + " ≠ " + oDocumento.origin + ") — um caminho raiz-absoluto não a alcançaria");
    }
    return oRaiz.pathname;
  }

  /**
   * @param {string} sRel caminho RELATIVO à raiz do app (ex.: "odata/v4/main/", "user-api/currentUser")
   * @throws {Error} barra inicial ou esquema — é exatamente o defeito que este módulo existe para impedir;
   *   estourar nas DUAS superfícies é melhor do que funcionar numa e dar 404 na outra
   */
  function resolve(sRel) {
    if (typeof sRel !== "string" || sRel.charAt(0) === "/" || /^[a-z][a-z0-9+.-]*:/i.test(sRel)) {
      throw new Error("app-url: caminho deve ser RELATIVO à raiz do app, sem barra inicial nem esquema: " + sRel);
    }
    return base() + sRel;
  }

  return {
    namespace: sNamespace,
    base: base,
    resolve: resolve,
    /** raiz do serviço OData, ex.: "/ctx-runs/odata/v4/main/" */
    odata: function () { return resolve(DATA_SERVICE); },
    /** ex.: "/ctx-runs/user-api/currentUser" */
    userApi: function () { return resolve(USER_API); },
    DATA_SERVICE: DATA_SERVICE,
    USER_API: USER_API
  };
});
