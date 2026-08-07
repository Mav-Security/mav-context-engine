'use strict';

// ══════════════════════════════════════════════════════════════════
// mtx/sidecar/server.js — bootstrap custom do SIDECAR.
//
// Os serviços do cds-mtxs (SaasProvisioningService, DeploymentService)
// vivem in-process AQUI — por isso os hooks de ciclo de vida e o
// purge-sweep moram no sidecar, não no srv (finding F1 do PROMPT).
// A conexão 'platform-db' (binding mav-context-engine-hdi) aponta o
// container do PROVIDER; todo SQL passa por lib/platform.js.
// ══════════════════════════════════════════════════════════════════

const cds = require('@sap/cds');
const { registerHooks, startSweepTimer } = require('./lib/lifecycle');

const LOG = cds.log('lifecycle');

cds.on('served', async () => {
  const provisioning = cds.services['cds.xt.SaasProvisioningService'];
  const deployment = cds.services['cds.xt.DeploymentService'];
  if (!provisioning || !deployment) {
    return LOG.warn('serviços mtxs ausentes neste perfil — hooks de ciclo de vida não registrados');
  }
  const platformReq = cds.env.requires['platform-db'];
  if (!platformReq) {
    return LOG.warn("sem cds.requires['platform-db'] neste perfil — hooks de ciclo de vida não registrados");
  }
  // Produção (hana): conexão dedicada via hdb — o @cap-js/hana do perfil
  // mtx-sidecar é multitenant e não serve para o container do provider (F14).
  // Test/dev (sqlite): serviço cds normal.
  let db;
  if (platformReq.kind === 'hana') {
    const { createPlatformDb } = require('./lib/platform-conn');
    if (!platformReq.credentials?.host) {
      return LOG.warn('platform-db sem credenciais resolvidas do binding — hooks não registrados');
    }
    db = createPlatformDb(platformReq.credentials, LOG);
  } else {
    db = await cds.connect.to('platform-db');
  }
  registerHooks({ provisioning, deployment, db, cds, logger: LOG });
  startSweepTimer({ deployment, db, cds, logger: LOG });
  LOG.info('hooks de ciclo de vida registrados (grace de unsubscribe ativa)');
});

module.exports = cds.server;
