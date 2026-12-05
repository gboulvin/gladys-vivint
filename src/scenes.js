// -----------------------------------------------------------------------------
// Scene actions, declared in the manifest `scene_actions` and registered by
// index.js. `fields` arrive resolved; a `"source": "devices"` field is the
// chosen device external_id. Outputs are scalars declared in the manifest.
// A thrown error fails this action only. Never fire a scene event here.
// -----------------------------------------------------------------------------

import { ALARM_STATES } from './devices/index.js';

const ARM_MODES = { away: ALARM_STATES.ARMED_AWAY, stay: ALARM_STATES.ARMED_STAY };

export const SCENE_ACTIONS = {
  async arm_alarm(controller, { fields }) {
    const state = ARM_MODES[fields.mode ?? 'away'];
    if (!state) throw new Error(`Unknown arming mode ${fields.mode}`);
    const alarms = await controller.setAlarmState(fields.device, state);
    return { alarms };
  },

  async disarm_alarm(controller, { fields }) {
    const alarms = await controller.setAlarmState(fields.device, ALARM_STATES.DISARMED);
    return { alarms };
  },

  async refresh_now(controller) {
    await controller.refresh();
    return { devices: controller.items().length };
  },
};
