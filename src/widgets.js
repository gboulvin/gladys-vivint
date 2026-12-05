// -----------------------------------------------------------------------------
// Dashboard widget: the alarm state (computed, served from the core cache until
// the TTL or a nudge), live lock/sensor tiles, and shortcut buttons.
// Button `params` are declared here and sent back as-is: the handler never
// receives user input.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { ALARM_STATES, FEATURE, alarmStateName, deviceIds } from './devices/index.js';
import { KIND } from './vivint/model.js';

const logger = createLogger({ name: 'widgets' });

export const STATUS_WIDGET = 'vivint_status';

const ACTIONS = { ARM_AWAY: 'arm_away', ARM_STAY: 'arm_stay', DISARM: 'disarm' };

const STATE_LABEL = {
  [ALARM_STATES.DISARMED]: {
    value: { en: 'Disarmed', fr: 'Désarmée', de: 'Unscharf', es: 'Desarmada' },
    color: WIDGET_COLORS.SUCCESS,
  },
  [ALARM_STATES.ARMED_STAY]: {
    value: {
      en: 'Armed (stay)',
      fr: 'Armée (présent)',
      de: 'Scharf (zu Hause)',
      es: 'Armada (en casa)',
    },
    color: WIDGET_COLORS.PRIMARY,
  },
  [ALARM_STATES.ARMED_AWAY]: {
    value: {
      en: 'Armed (away)',
      fr: 'Armée (absent)',
      de: 'Scharf (abwesend)',
      es: 'Armada (fuera)',
    },
    color: WIDGET_COLORS.PRIMARY,
  },
  [ALARM_STATES.ARMING]: {
    value: { en: 'Arming…', fr: 'Armement…', de: 'Wird scharf…', es: 'Armando…' },
    color: WIDGET_COLORS.WARNING,
  },
  [ALARM_STATES.TRIGGERED]: {
    value: { en: 'ALARM', fr: 'ALARME', de: 'ALARM', es: 'ALARMA' },
    color: WIDGET_COLORS.DANGER,
  },
  [ALARM_STATES.OTHER]: {
    value: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
    color: WIDGET_COLORS.NEUTRAL,
  },
};

const OFFLINE = {
  label: { en: 'Vivint cloud', fr: 'Cloud Vivint', de: 'Vivint-Cloud', es: 'Nube Vivint' },
  icon: 'cloud-off',
  value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  color: WIDGET_COLORS.DANGER,
};

export const WIDGETS = {
  [STATUS_WIDGET]: {
    async get(controller) {
      logger.debug(`onWidgetGet <- ${STATUS_WIDGET}`);
      const { gladys } = controller;
      const alarms = controller.items().filter((item) => item.kind === KIND.ALARM);
      const locks = controller.items().filter((item) => item.kind === KIND.LOCK);
      const components = [];
      const items = alarms.map((alarm) => ({
        label: alarm.name,
        icon: 'shield',
        ...STATE_LABEL[alarmStateName(alarm.armState)],
      }));
      if (!controller.status.connected) items.push(OFFLINE);
      if (items.length > 0) components.push({ type: 'status', items });
      // Live tiles follow the published states on their own.
      for (const lock of locks) {
        components.push({
          type: 'value',
          label: lock.name,
          icon: 'lock',
          device_feature: deviceIds(gladys, lock).feature(FEATURE.LOCKED),
        });
      }
      if (alarms.length > 0) {
        const button = (key, label, style) => ({
          type: 'button',
          label,
          icon: 'shield',
          style,
          action: { key },
        });
        components.push(
          button(
            ACTIONS.ARM_AWAY,
            {
              en: 'Arm (away)',
              fr: 'Armer (absent)',
              de: 'Scharf (abwesend)',
              es: 'Armar (fuera)',
            },
            'primary',
          ),
          button(
            ACTIONS.ARM_STAY,
            {
              en: 'Arm (stay)',
              fr: 'Armer (présent)',
              de: 'Scharf (zu Hause)',
              es: 'Armar (en casa)',
            },
            'secondary',
          ),
          button(
            ACTIONS.DISARM,
            { en: 'Disarm', fr: 'Désarmer', de: 'Unscharf schalten', es: 'Desarmar' },
            'secondary',
          ),
        );
      }
      if (alarms.length === 0) {
        components.push({
          type: 'text',
          variant: 'body',
          text: {
            en: 'No Vivint system yet: fill in the refresh token.',
            fr: "Aucun système Vivint : renseignez le jeton d'actualisation.",
            de: 'Noch kein Vivint-System: Refresh-Token eintragen.',
            es: 'Aún no hay sistema Vivint: indique el token de actualización.',
          },
        });
      }
      return { ttl_seconds: 300, components };
    },

    async action(controller, { actionKey }) {
      logger.info(`onWidgetAction <- ${STATUS_WIDGET}.${actionKey}`);
      const target = {
        [ACTIONS.ARM_AWAY]: ALARM_STATES.ARMED_AWAY,
        [ACTIONS.ARM_STAY]: ALARM_STATES.ARMED_STAY,
        [ACTIONS.DISARM]: ALARM_STATES.DISARMED,
      }[actionKey];
      if (!target) throw new Error(`Unknown widget action: ${actionKey}`);
      await controller.setAlarmState(undefined, target);
      return { en: 'Done.', fr: 'Fait.', de: 'Erledigt.', es: 'Hecho.' };
    },
  },
};

/** Nudge the core to re-pull the widgets now (fire-and-forget, rate-limited). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
