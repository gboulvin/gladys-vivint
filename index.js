// -----------------------------------------------------------------------------
// Entry point of the Vivint integration for Gladys. SDK wiring only: the logic
// lives in src/. Handlers are registered BEFORE connect().
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { Controller } from './src/controller.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';
import { VivintClient } from './src/vivint/client.js';
import { createTokenStore } from './src/vivint/tokenStore.js';

const gladys = new GladysIntegration();

let config = normalizeConfig();
const tokens = createTokenStore({ getSeed: () => config.refresh_token });
const controller = new Controller(gladys, {
  config,
  client: new VivintClient({
    loadRefreshToken: () => tokens.load(),
    saveRefreshToken: (token) => tokens.save(token),
  }),
});

// Read the account, publish the devices, then keep polling.
async function sync() {
  controller.stop();
  if (!config.refresh_token) {
    await gladys.setConnectionStatus(false, {
      en: 'Fill in the Vivint refresh token in the configuration.',
      fr: "Renseignez le jeton d'actualisation Vivint dans la configuration.",
      de: 'Tragen Sie das Vivint-Refresh-Token in der Konfiguration ein.',
      es: 'Indique el token de actualización de Vivint en la configuración.',
    });
    return;
  }
  controller.setConfig(config);
  await controller.start();
  await controller.publishDevices();
  refreshWidgets(gladys);
}

gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> reading the Vivint account');
  if (config.refresh_token) await controller.refresh();
  await controller.publishDevices();
});

gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await controller.setValue(device, feature, value);
});

gladys.onGetImage((device) => controller.getImage(device));

for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(controller, { fields }));
}

for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(controller, request));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(controller, { actionKey, params, settings }),
    );
  }
}

gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  await sync();
});

gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await sync();
  } catch (err) {
    logger.error(`Post-connection initialization failed: ${err.message}`);
  }
});

gladys.on('disconnected', () => controller.stop());

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  controller.stop();
});

logger.info('Starting the Vivint integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
