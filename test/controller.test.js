import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Controller, SCENE_TRIGGER_KEYS } from '../src/controller.js';
import { buildDiscoveredDevices, deviceIds } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';
import { parseSystem } from '../src/vivint/model.js';
import { SYSTEM, fakeClient } from './helpers.js';

const setup = () => {
  const gladys = createFakeGladys();
  const client = fakeClient();
  const controller = new Controller(gladys, { client, config: normalizeConfig() });
  return { gladys, client, controller };
};

const find = (controller, kind) => controller.items().find((item) => item.kind === kind);

test('the account is parsed into the supported devices only', () => {
  const [alarm] = parseSystem(SYSTEM);
  assert.equal(alarm.id, '4242-1');
  // lock, 3 sensors (1 unsupported at publication), thermostat, camera; the panel is skipped.
  assert.deepEqual(
    alarm.devices.map((d) => d.kind),
    ['lock', 'sensor', 'sensor', 'sensor', 'thermostat', 'camera'],
  );
  const thermostat = alarm.devices.find((d) => d.kind === 'thermostat');
  assert.equal(thermostat.temperature, 20, '68 °F is 20 °C');
});

test('Gladys accepts the discovery payload, with the columns it needs', async () => {
  const { gladys, controller } = setup();
  await controller.refresh();
  const devices = buildDiscoveredDevices(gladys, controller.snapshot);
  await gladys.publishDiscoveredDevices(devices);
  // alarm, lock, 2 supported sensors, thermostat, camera
  assert.equal(gladys.fake.discoveredDevices.length, 6);
  for (const device of devices) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(feature.name, `${where}: name`);
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max), `${where}: range`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('external ids come from the Vivint ids, never from labels', async () => {
  const { gladys, controller } = setup();
  await controller.refresh();
  assert.equal(
    deviceIds(gladys, find(controller, 'lock')).device,
    gladys.externalIds('lock', '4242-11').device,
  );
  assert.equal(
    deviceIds(gladys, find(controller, 'alarm')).device,
    gladys.externalIds('alarm', '4242-1').device,
  );
});

test('the first refresh publishes states and fires no scene event', async () => {
  const { gladys, controller } = setup();
  await controller.refresh();
  assert.ok(gladys.fake.states.length > 0);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('changes fire the declared scene triggers, once each', async () => {
  const { gladys, client, controller } = setup();
  await controller.refresh();
  const par = client.account.system.system.par[0];
  par.s = 4;
  par.d[0].s = false;
  par.d[1].s = true;
  par.d[2].ol = false;
  await controller.refresh();
  await controller.refresh();
  const keys = gladys.fake.sceneEvents.map((e) => e.key).sort();
  assert.deepEqual(keys, [
    'alarm_state_changed',
    'device_offline',
    'lock_changed',
    'sensor_triggered',
  ]);
  for (const event of gladys.fake.sceneEvents) {
    assert.ok(SCENE_TRIGGER_KEYS.includes(event.key));
  }
  const alarmEvent = gladys.fake.sceneEvents.find((e) => e.key === 'alarm_state_changed');
  assert.equal(alarmEvent.data.state, 'armed_away');
  assert.equal(alarmEvent.data.device, gladys.externalIds('alarm', '4242-1').device);
  const states = Object.fromEntries(
    gladys.fake.states.map((s) => [s.device_feature_external_id, s.state]),
  );
  assert.equal(states[gladys.externalIds('alarm', '4242-1').feature('armed-away')], 1);
});

test('commands reach the Vivint API', async () => {
  const { gladys, client, controller } = setup();
  await controller.refresh();
  const alarm = find(controller, 'alarm');
  const ids = deviceIds(gladys, alarm);
  await controller.setValue(
    { external_id: ids.device },
    { external_id: ids.feature('armed-stay') },
    1,
  );
  await controller.setValue(
    { external_id: ids.device },
    { external_id: ids.feature('armed-away') },
    0,
  );
  const lock = deviceIds(gladys, find(controller, 'lock'));
  await controller.setValue(
    { external_id: lock.device },
    { external_id: lock.feature('locked') },
    0,
  );
  const thermostat = deviceIds(gladys, find(controller, 'thermostat'));
  await controller.setValue(
    { external_id: thermostat.device },
    { external_id: thermostat.feature('target-temperature') },
    21,
  );
  assert.deepEqual(client.calls, [
    ['arm', 4242, 1, 3],
    ['arm', 4242, 1, 0],
    ['lock', 4242, 1, 11, false],
    ['thermostat', 4242, 1, 15, { hsp: 70 }],
  ]);
});

test('a command on an unknown device or feature fails', async () => {
  const { controller } = setup();
  await controller.refresh();
  await assert.rejects(controller.setValue({ external_id: 'nope' }, { external_id: 'x' }, 1));
});

test('a camera image is returned in the SDK format', async () => {
  const { gladys, controller } = setup();
  await controller.refresh();
  const camera = deviceIds(gladys, find(controller, 'camera'));
  assert.equal(
    await controller.getImage({ external_id: camera.device }),
    `image/jpg;base64,${Buffer.from('jpeg').toString('base64')}`,
  );
});

test('a failed refresh is reported as a disconnection', async () => {
  const { gladys, client, controller } = setup();
  client.getAuthUser = async () => {
    throw new Error('boom');
  };
  await assert.rejects(controller.refresh(), /boom/);
  assert.equal(controller.status.connected, false);
  assert.equal(gladys.fake.status?.connected ?? false, false);
});
