import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { Controller } from '../src/controller.js';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';
import { STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { fakeClient } from './helpers.js';

const widget = WIDGETS[STATUS_WIDGET];

async function setup() {
  const gladys = createFakeGladys();
  const client = fakeClient();
  const controller = new Controller(gladys, { client, config: normalizeConfig() });
  return { gladys, client, controller };
}

test('the status content is valid and shows the alarm, the lock and the buttons', async () => {
  const { controller } = await setup();
  await controller.refresh();
  const content = await widget.get(controller, { settings: {}, language: 'en', units: 'metric' });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.filter((c) => c.type === 'button').length, 3);
  assert.ok(
    content.components.some((c) => c.type === 'value'),
    'a live lock tile',
  );
});

test('live tiles reference published features', async () => {
  const { gladys, controller } = await setup();
  await controller.refresh();
  const known = new Set(
    buildDiscoveredDevices(gladys, controller.snapshot).flatMap((d) =>
      d.features.map((f) => f.external_id),
    ),
  );
  const content = await widget.get(controller, {});
  for (const tile of content.components.filter((c) => c.device_feature)) {
    assert.ok(known.has(tile.device_feature));
  }
});

test('before the first read the widget explains what to do, and stays valid', async () => {
  const { controller } = await setup();
  controller.status = { connected: false };
  const content = await widget.get(controller, {});
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(content.components.some((c) => c.type === 'text'));
});

test('the buttons arm and disarm through the controller', async () => {
  const { client, controller } = await setup();
  await controller.refresh();
  await widget.action(controller, { actionKey: 'arm_away' });
  await widget.action(controller, { actionKey: 'arm_stay' });
  await widget.action(controller, { actionKey: 'disarm' });
  assert.deepEqual(
    client.calls.map((c) => c[3]),
    [4, 3, 0],
  );
  await assert.rejects(widget.action(controller, { actionKey: 'nope' }));
});

test('refreshWidgets nudges every widget', () => {
  const nudged = [];
  refreshWidgets({ requestWidgetRefresh: (key) => nudged.push(key) });
  assert.deepEqual(nudged, Object.keys(WIDGETS));
});
