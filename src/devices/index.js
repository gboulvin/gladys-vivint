// -----------------------------------------------------------------------------
// Gladys devices built from a Vivint snapshot (see src/vivint/model.js).
//
// Devices are discovered from the user's account, not declared statically: one
// device per partition (the alarm), lock, thermostat, supported sensor and
// camera. External ids are built from Vivint's own ids (panel id + partition
// or device id) with gladys.externalIds, so they never change. Feature keys
// are forever too: scenes and dashboards reference them.
//
// Every feature carries name, min, max, read_only and has_feedback (Gladys
// stores them NOT NULL).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORY,
  DEVICE_FEATURE_TYPES as TYPE,
  DEVICE_FEATURE_UNITS as UNIT,
} from '@gladysassistant/integration-sdk';
import { ARM_STATE } from '../vivint/client.js';
import { EQUIPMENT, KIND, allDevices } from '../vivint/model.js';

export const FEATURE = {
  ARMED_AWAY: 'armed-away',
  ARMED_STAY: 'armed-stay',
  TRIGGERED: 'triggered',
  LOCKED: 'locked',
  OPEN: 'open',
  MOTION: 'motion',
  LOW_BATTERY: 'low-battery',
  TEMPERATURE: 'temperature',
  HUMIDITY: 'humidity',
  TARGET: 'target-temperature',
  IMAGE: 'image',
};

// Armed states of the panel, as the scenes and the widget name them.
export const ALARM_STATES = {
  DISARMED: 'disarmed',
  ARMED_STAY: 'armed_stay',
  ARMED_AWAY: 'armed_away',
  ARMING: 'arming',
  TRIGGERED: 'triggered',
  OTHER: 'other',
};

export function alarmStateName(armState) {
  switch (armState) {
    case 0:
      return ALARM_STATES.DISARMED;
    case 3:
    case 5:
      return ALARM_STATES.ARMED_STAY;
    case 4:
    case 6:
      return ALARM_STATES.ARMED_AWAY;
    case 1:
    case 2:
      return ALARM_STATES.ARMING;
    case 7:
    case 8:
      return ALARM_STATES.TRIGGERED;
    default:
      return ALARM_STATES.OTHER;
  }
}

const binary = (name, key, ids, category, type, extra = {}) => ({
  name,
  external_id: ids.feature(key),
  category,
  type,
  min: 0,
  max: 1,
  read_only: true,
  has_feedback: false,
  ...extra,
});

const batteryFeature = (ids) =>
  binary('Low battery', FEATURE.LOW_BATTERY, ids, CATEGORY.BATTERY_LOW, TYPE.BATTERY_LOW.BINARY);

/** Platform id of a Vivint item: unique and stable (panel + partition/device). */
export function platformId(item) {
  return item.kind === KIND.ALARM
    ? `${item.panelId}-${item.partitionId}`
    : `${item.panelId}-${item.id}`;
}

export function deviceIds(gladys, item) {
  return gladys.externalIds(item.kind, platformId(item));
}

/** The sensors Gladys has a category for; others are skipped. */
const supportedSensor = (item) =>
  item.equipment === EQUIPMENT.CONTACT || item.equipment === EQUIPMENT.MOTION;

/** Which target temperature the thermostat currently aims for. */
export const targetOf = (item) =>
  item.operatingMode === 2 ? item.coolSetPoint : item.heatSetPoint;

export function buildDevice(gladys, item) {
  const ids = deviceIds(gladys, item);
  const base = { name: item.name, external_id: ids.device };
  switch (item.kind) {
    case KIND.ALARM:
      return {
        ...base,
        features: [
          binary('Armed away', FEATURE.ARMED_AWAY, ids, CATEGORY.SWITCH, TYPE.SWITCH.BINARY, {
            read_only: false,
            has_feedback: true,
          }),
          binary('Armed stay', FEATURE.ARMED_STAY, ids, CATEGORY.SWITCH, TYPE.SWITCH.BINARY, {
            read_only: false,
            has_feedback: true,
          }),
          binary('Alarm triggered', FEATURE.TRIGGERED, ids, CATEGORY.SIREN, TYPE.SIREN.BINARY),
        ],
      };
    case KIND.LOCK:
      return {
        ...base,
        features: [
          binary('Locked', FEATURE.LOCKED, ids, CATEGORY.LOCK, TYPE.LOCK.BINARY, {
            read_only: false,
            has_feedback: true,
          }),
          batteryFeature(ids),
        ],
      };
    case KIND.THERMOSTAT:
      return {
        ...base,
        features: [
          {
            ...binary(
              'Temperature',
              FEATURE.TEMPERATURE,
              ids,
              CATEGORY.TEMPERATURE_SENSOR,
              TYPE.SENSOR.DECIMAL,
            ),
            unit: UNIT.CELSIUS,
            min: -50,
            max: 100,
          },
          {
            ...binary(
              'Humidity',
              FEATURE.HUMIDITY,
              ids,
              CATEGORY.HUMIDITY_SENSOR,
              TYPE.SENSOR.DECIMAL,
            ),
            unit: UNIT.PERCENT,
            min: 0,
            max: 100,
          },
          {
            ...binary(
              'Target temperature',
              FEATURE.TARGET,
              ids,
              CATEGORY.THERMOSTAT,
              TYPE.THERMOSTAT.TARGET_TEMPERATURE,
            ),
            unit: UNIT.CELSIUS,
            min: 4,
            max: 38,
            read_only: false,
            has_feedback: true,
          },
        ],
      };
    case KIND.SENSOR:
      return {
        ...base,
        features: [
          item.equipment === EQUIPMENT.MOTION
            ? binary('Motion', FEATURE.MOTION, ids, CATEGORY.MOTION_SENSOR, TYPE.SENSOR.BINARY)
            : binary('Open', FEATURE.OPEN, ids, CATEGORY.OPENING_SENSOR, TYPE.SENSOR.BINARY),
          batteryFeature(ids),
        ],
      };
    case KIND.CAMERA:
      return {
        ...base,
        features: [
          // No range for an image, but Gladys still needs min and max.
          binary('Image', FEATURE.IMAGE, ids, CATEGORY.CAMERA, TYPE.CAMERA.IMAGE, {
            min: 0,
            max: 0,
            keep_history: false,
          }),
        ],
      };
    default:
      return undefined;
  }
}

/** The items of a snapshot Gladys gets as devices. */
export function exposedItems(snapshot) {
  return allDevices(snapshot).filter((item) => item.kind !== KIND.SENSOR || supportedSensor(item));
}

export function buildDiscoveredDevices(gladys, snapshot) {
  return exposedItems(snapshot).map((item) => buildDevice(gladys, item));
}

/** Feature states ({ feature_external_id, state }) of one item. */
export function statesOf(gladys, item) {
  const ids = deviceIds(gladys, item);
  const states = [];
  const push = (key, value) => {
    if (value !== undefined && value !== null) {
      states.push({ device_feature_external_id: ids.feature(key), state: Number(value) });
    }
  };
  if (item.kind !== KIND.ALARM && item.kind !== KIND.CAMERA) {
    push(FEATURE.LOW_BATTERY, item.kind === KIND.THERMOSTAT ? undefined : item.lowBattery);
  }
  switch (item.kind) {
    case KIND.ALARM: {
      const state = alarmStateName(item.armState);
      push(FEATURE.ARMED_AWAY, state === ALARM_STATES.ARMED_AWAY);
      push(FEATURE.ARMED_STAY, state === ALARM_STATES.ARMED_STAY);
      push(FEATURE.TRIGGERED, state === ALARM_STATES.TRIGGERED);
      break;
    }
    case KIND.LOCK:
      push(FEATURE.LOCKED, item.locked);
      break;
    case KIND.THERMOSTAT:
      push(FEATURE.TEMPERATURE, item.temperature);
      push(FEATURE.HUMIDITY, item.humidity);
      push(FEATURE.TARGET, targetOf(item));
      break;
    case KIND.SENSOR:
      push(item.equipment === EQUIPMENT.MOTION ? FEATURE.MOTION : FEATURE.OPEN, item.triggered);
      break;
    default:
  }
  return states;
}

/** Arm state to send for a command on one of the alarm features. */
export function armStateForCommand(featureKey, value) {
  if (!value) return ARM_STATE.DISARMED;
  return featureKey === FEATURE.ARMED_STAY ? ARM_STATE.ARMED_STAY : ARM_STATE.ARMED_AWAY;
}
