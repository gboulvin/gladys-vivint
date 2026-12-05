// -----------------------------------------------------------------------------
// The integration's brain: keeps the latest Vivint snapshot, publishes the
// states Gladys has not seen yet, fires the scene triggers on changes and runs
// the commands. index.js, the scene actions and the widget all go through it.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import {
  ALARM_STATES,
  FEATURE,
  alarmStateName,
  armStateForCommand,
  buildDiscoveredDevices,
  deviceIds,
  exposedItems,
  statesOf,
} from './devices/index.js';
import { ARM_STATE } from './vivint/client.js';
import { KIND, celsiusToFahrenheit, parseSystem } from './vivint/model.js';

const logger = createLogger({ name: 'controller' });

// Scene trigger keys, as declared in the manifest. Keys are forever.
export const TRIGGER = {
  ALARM_STATE_CHANGED: 'alarm_state_changed',
  SENSOR_TRIGGERED: 'sensor_triggered',
  LOCK_CHANGED: 'lock_changed',
  DEVICE_OFFLINE: 'device_offline',
};
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGER);

// Largest image the SDK accepts (`image/jpg;base64,...`).
const MAX_IMAGE_BYTES = 150 * 1024 * 0.74;

export class Controller {
  constructor(gladys, { client, config }) {
    this.gladys = gladys;
    this.client = client;
    this.config = config;
    this.snapshot = [];
    this.status = { connected: false, error: undefined, updatedAt: undefined };
    this.timer = undefined;
    this.refreshing = undefined;
  }

  setConfig(config) {
    this.config = config;
  }

  items() {
    return exposedItems(this.snapshot);
  }

  /** The item (alarm, lock...) owning a Gladys device external_id. */
  findItem(externalId) {
    return this.items().find((item) => deviceIds(this.gladys, item).device === externalId);
  }

  /** Read the whole account. Concurrent calls share one request. */
  refresh() {
    this.refreshing ??= this.#refresh().finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  async #refresh() {
    try {
      const authUser = await this.client.getAuthUser();
      const systems = authUser?.u?.system ?? [];
      const snapshot = [];
      for (const system of systems) {
        const data = await this.client.getSystem(system.panid);
        snapshot.push(...parseSystem(data, system.sn));
      }
      const previous = this.snapshot;
      this.snapshot = snapshot;
      this.status = { connected: true, error: undefined, updatedAt: Date.now() };
      await this.#publish(previous);
      await this.gladys.setConnectionStatus(true);
    } catch (err) {
      // The message never holds a token (see VivintClient).
      logger.error(`Vivint refresh failed: ${err.message}`);
      this.status = { ...this.status, connected: false, error: err.message };
      await this.gladys
        .setConnectionStatus(false, {
          en: 'Cannot reach Vivint, check the refresh token and the logs.',
          fr: 'Vivint est injoignable, vérifiez le jeton et les logs.',
          de: 'Vivint ist nicht erreichbar, prüfen Sie Token und Logs.',
          es: 'No se puede acceder a Vivint, revise el token y los registros.',
        })
        .catch(() => {});
      throw err;
    }
  }

  async publishDevices() {
    await this.gladys.publishDiscoveredDevices(buildDiscoveredDevices(this.gladys, this.snapshot));
  }

  async #publish(previous) {
    const states = this.items().flatMap((item) => statesOf(this.gladys, item));
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states);
    }
    if (previous.length > 0) {
      await this.#fireEvents(previous);
    }
  }

  async #fireEvents(previous) {
    const before = new Map(
      exposedItems(previous).map((item) => [deviceIds(this.gladys, item).device, item]),
    );
    for (const item of this.items()) {
      const device = deviceIds(this.gladys, item).device;
      const old = before.get(device);
      if (!old) continue;
      const base = { device, name: item.name };
      const events = [];
      if (item.kind === KIND.ALARM && old.armState !== item.armState) {
        const state = alarmStateName(item.armState);
        if (state !== alarmStateName(old.armState)) {
          events.push([TRIGGER.ALARM_STATE_CHANGED, { ...base, state }]);
        }
      }
      if (item.kind === KIND.SENSOR && item.triggered && !old.triggered) {
        events.push([TRIGGER.SENSOR_TRIGGERED, base]);
      }
      if (item.kind === KIND.LOCK && item.locked !== old.locked) {
        events.push([
          TRIGGER.LOCK_CHANGED,
          { ...base, state: item.locked ? 'locked' : 'unlocked' },
        ]);
      }
      if (item.kind !== KIND.ALARM && !item.online && old.online) {
        events.push([TRIGGER.DEVICE_OFFLINE, base]);
      }
      for (const [key, data] of events) {
        try {
          await this.gladys.publishSceneEvent(key, data);
        } catch (err) {
          logger.error(`publishSceneEvent ${key} failed: ${err.message}`);
        }
      }
    }
  }

  // --- Commands --------------------------------------------------------------

  /** Command on a feature from Gladys (the user acts on a dashboard tile). */
  async setValue(device, feature, value) {
    const item = this.findItem(device.external_id);
    if (!item) throw new Error(`Unknown device ${device.external_id}`);
    const ids = deviceIds(this.gladys, item);
    const key = Object.values(FEATURE).find((k) => ids.feature(k) === feature.external_id);
    if (item.kind === KIND.ALARM && (key === FEATURE.ARMED_AWAY || key === FEATURE.ARMED_STAY)) {
      await this.client.setArmState(item.panelId, item.partitionId, armStateForCommand(key, value));
    } else if (item.kind === KIND.LOCK && key === FEATURE.LOCKED) {
      await this.client.setLock(item.panelId, item.partitionId, item.id, Boolean(value));
    } else if (item.kind === KIND.THERMOSTAT && key === FEATURE.TARGET) {
      const point = item.operatingMode === 2 ? 'csp' : 'hsp';
      await this.client.setThermostat(item.panelId, item.partitionId, item.id, {
        [point]: celsiusToFahrenheit(value),
      });
    } else {
      throw new Error(`No command for ${feature.external_id}`);
    }
    await this.#settle();
  }

  /**
   * Set the alarm state ('disarmed' | 'armed_stay' | 'armed_away') of one
   * alarm, or of all of them when `externalId` is empty. Resolves how many
   * alarms were commanded.
   */
  async setAlarmState(externalId, stateName) {
    const armState = {
      [ALARM_STATES.DISARMED]: ARM_STATE.DISARMED,
      [ALARM_STATES.ARMED_STAY]: ARM_STATE.ARMED_STAY,
      [ALARM_STATES.ARMED_AWAY]: ARM_STATE.ARMED_AWAY,
    }[stateName];
    if (armState === undefined) throw new Error(`Unknown alarm state ${stateName}`);
    const alarms = this.items().filter(
      (item) =>
        item.kind === KIND.ALARM &&
        (!externalId || deviceIds(this.gladys, item).device === externalId),
    );
    for (const alarm of alarms) {
      await this.client.setArmState(alarm.panelId, alarm.partitionId, armState);
    }
    if (alarms.length > 0) await this.#settle();
    return alarms.length;
  }

  // The panel takes a moment to report the new state: read it back once.
  async #settle() {
    await this.refresh().catch(() => {});
  }

  /** Fresh camera image as `image/jpg;base64,...`. */
  async getImage(device) {
    const item = this.findItem(device.external_id);
    if (!item || item.kind !== KIND.CAMERA) throw new Error(`Unknown camera ${device.external_id}`);
    const jpeg = await this.client.getCameraThumbnail(
      item.panelId,
      item.partitionId,
      item.id,
      item.thumbnailDate ?? Date.now(),
    );
    if (!jpeg) throw new Error('No thumbnail available');
    if (jpeg.length > MAX_IMAGE_BYTES) throw new Error('The thumbnail is too large for Gladys');
    return `image/jpg;base64,${jpeg.toString('base64')}`;
  }

  // --- Polling ---------------------------------------------------------------

  start() {
    this.stop();
    const tick = async () => {
      try {
        await this.refresh();
      } catch {
        // already logged, retried at the next tick
      }
      this.timer = setTimeout(tick, this.config.poll_frequency * 1000);
      this.timer.unref?.();
    };
    return tick();
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
