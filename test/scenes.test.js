import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Controller } from '../src/controller.js';
import { deviceIds } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { fakeClient } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declared = (key) => manifest.scene_actions.find((a) => a.key === key);

async function setup() {
  const gladys = createFakeGladys();
  const client = fakeClient();
  const controller = new Controller(gladys, { client, config: normalizeConfig() });
  await controller.refresh();
  return { gladys, client, controller };
}

test('arm_alarm arms every alarm, or the chosen one, and returns declared outputs', async () => {
  const { gladys, client, controller } = await setup();
  const all = await SCENE_ACTIONS.arm_alarm(controller, { fields: { mode: 'stay' } });
  assert.deepEqual(all, { alarms: 1 });
  const alarm = deviceIds(gladys, controller.items()[0]).device;
  await SCENE_ACTIONS.arm_alarm(controller, { fields: { device: alarm, mode: 'away' } });
  assert.deepEqual(client.calls, [
    ['arm', 4242, 1, 3],
    ['arm', 4242, 1, 4],
  ]);
  for (const key of Object.keys(all)) {
    assert.ok(declared('arm_alarm').outputs.some((o) => o.key === key));
  }
});

test('disarm_alarm disarms, and an unknown device disarms nothing', async () => {
  const { client, controller } = await setup();
  assert.deepEqual(await SCENE_ACTIONS.disarm_alarm(controller, { fields: {} }), { alarms: 1 });
  assert.deepEqual(
    await SCENE_ACTIONS.disarm_alarm(controller, { fields: { device: 'ext:unknown' } }),
    { alarms: 0 },
  );
  assert.deepEqual(client.calls, [['arm', 4242, 1, 0]]);
});

test('arm_alarm refuses an unknown mode', async () => {
  const { controller } = await setup();
  await assert.rejects(SCENE_ACTIONS.arm_alarm(controller, { fields: { mode: 'party' } }));
});

test('refresh_now reads the account again', async () => {
  const { controller } = await setup();
  const outputs = await SCENE_ACTIONS.refresh_now(controller, { fields: {} });
  assert.deepEqual(Object.keys(outputs), ['devices']);
  assert.ok(outputs.devices > 0);
});

test('scene event data only carries keys the triggers declare', async () => {
  const { gladys, client, controller } = await setup();
  const par = client.account.system.system.par[0];
  par.s = 7;
  par.d[0].s = false;
  par.d[1].s = true;
  par.d[2].ol = false;
  await controller.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 4);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((t) => t.key === key);
    const known = [...trigger.fields, ...trigger.variables].map((f) => f.key);
    for (const field of Object.keys(data)) {
      assert.ok(known.includes(field), `${key}: data.${field} would be dropped`);
    }
  }
});
