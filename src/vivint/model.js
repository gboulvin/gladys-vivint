// -----------------------------------------------------------------------------
// Normalizes the raw Vivint system payload (`systems/{panelId}`) into the few
// shapes the integration needs. Raw keys are the API's short names (`n` name,
// `s` state, `ol` online, `lb` low battery...), see pyvivint's const.py.
// Everything is read defensively: Vivint adds device types without notice.
// -----------------------------------------------------------------------------

export const KIND = {
  ALARM: 'alarm',
  LOCK: 'lock',
  THERMOSTAT: 'thermostat',
  SENSOR: 'sensor',
  CAMERA: 'camera',
};

// Equipment types (`eqt`) of the wireless sensors.
export const EQUIPMENT = { CONTACT: 1, MOTION: 2, FREEZE: 6, WATER: 8, TEMPERATURE: 10 };

const LOCK_TYPES = new Set(['door_lock_device', 'kwikset_988_door_lock_device']);
const THERMOSTAT_TYPES = new Set([
  'thermostat_device',
  'ct200_thermostat_device',
  'ev2_thermostat_device',
  'nest_thermostat_device',
  'pod_nest_thermostat_device',
]);

export function kindOfDevice(type) {
  if (typeof type !== 'string') return undefined;
  if (LOCK_TYPES.has(type)) return KIND.LOCK;
  if (THERMOSTAT_TYPES.has(type)) return KIND.THERMOSTAT;
  if (type === 'security_sensor_device' || type === 'wireless_sensor') return KIND.SENSOR;
  if (type.endsWith('_camera_device')) return KIND.CAMERA;
  return undefined;
}

// The API reports thermostat temperatures in °F (Vivint is a US/Canada
// service); Gladys stores °C.
export const fahrenheitToCelsius = (f) => Math.round(((f - 32) * 50) / 9) / 10;
export const celsiusToFahrenheit = (c) => Math.round(c * 1.8 + 32);

const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

function parseDevice(raw, panelId, partitionId) {
  const kind = kindOfDevice(raw.t);
  if (!kind || raw._id === undefined || raw.hidden === true) return undefined;
  const device = {
    kind,
    id: raw._id,
    panelId,
    partitionId,
    name: raw.n || `Vivint ${kind} ${raw._id}`,
    online: raw.ol !== false,
    lowBattery: raw.lb === true,
    batteryLevel: num(raw.bl),
  };
  if (kind === KIND.LOCK) {
    device.locked = raw.s === true;
  } else if (kind === KIND.SENSOR) {
    device.equipment = raw.eqt;
    // `s` is true when the contact is open / the motion is detected.
    device.triggered = raw.s === true;
    device.tamper = raw.ta === true;
    device.bypassed = raw.b === true;
  } else if (kind === KIND.THERMOSTAT) {
    const current = num(raw.val);
    const heat = num(raw.hsp);
    const cool = num(raw.csp);
    device.temperature = current === undefined ? undefined : fahrenheitToCelsius(current);
    device.heatSetPoint = heat === undefined ? undefined : fahrenheitToCelsius(heat);
    device.coolSetPoint = cool === undefined ? undefined : fahrenheitToCelsius(cool);
    device.humidity = num(raw.hmdt);
    device.operatingMode = num(raw.om);
  } else if (kind === KIND.CAMERA) {
    device.thumbnailDate = num(raw.ctd);
    device.privacy = raw.cpri === true;
  }
  return device;
}

/**
 * @param {object} data raw `systems/{panelId}` payload
 * @returns {Array<{ id, panelId, partitionId, name, armState, devices }>} one
 *   entry per partition (an alarm), each with the devices of its panel
 */
export function parseSystem(data, fallbackName) {
  const system = data?.system ?? {};
  const panelId = system.panid ?? data?.panid;
  const partitions = Array.isArray(system.par) ? system.par : [];
  return partitions.map((par) => {
    const partitionId = par.parid ?? 1;
    const devices = (Array.isArray(par.d) ? par.d : [])
      .map((raw) => parseDevice(raw, panelId, partitionId))
      .filter(Boolean);
    return {
      id: `${panelId}-${partitionId}`,
      panelId,
      partitionId,
      name: par.n || system.sn || fallbackName || `Vivint ${panelId}`,
      armState: num(par.s) ?? -1,
      devices,
    };
  });
}

/** Flat list of every device of a snapshot, alarms included, with their key. */
export function allDevices(snapshot) {
  return snapshot.flatMap((alarm) => [
    { kind: KIND.ALARM, ...alarm, devices: undefined },
    ...alarm.devices,
  ]);
}
