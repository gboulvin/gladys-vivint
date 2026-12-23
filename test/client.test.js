import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { VivintClient } from '../src/vivint/client.js';
import { createTokenStore } from '../src/vivint/tokenStore.js';

const json = (body, status = 200) => ({
  ok: status < 400,
  status,
  headers: new Headers(),
  json: async () => body,
  text: async () => JSON.stringify(body),
});

function setup(responder) {
  const requests = [];
  const saved = [];
  const client = new VivintClient({
    loadRefreshToken: async () => 'refresh-1',
    saveRefreshToken: async (token) => saved.push(token),
    fetch: async (url, init) => {
      requests.push({ url: String(url), init });
      return responder(String(url), init);
    },
  });
  return { client, requests, saved };
}

test('signs in with the refresh token and saves the rotated one', async () => {
  const { client, requests, saved } = setup((url) =>
    url.includes('oauth2/token')
      ? json({ access_token: 'a1', refresh_token: 'refresh-2', expires_in: 600 })
      : json({ u: {} }),
  );
  await client.getAuthUser();
  await client.getAuthUser();
  assert.deepEqual(saved, ['refresh-2']);
  assert.equal(requests.filter((r) => r.url.includes('oauth2/token')).length, 1, 'session reused');
  assert.equal(requests.at(-1).init.headers.Authorization, 'Bearer a1');
  assert.equal(requests[0].init.body.get('refresh_token'), 'refresh-1');
});

test('a refused refresh token raises an error without leaking it', async () => {
  const { client } = setup(() => json({}, 400));
  await assert.rejects(client.getAuthUser(), (err) => {
    assert.equal(err.status, 401);
    assert.ok(!err.message.includes('refresh-1'));
    return true;
  });
});

test('a 401 on the API signs in again once', async () => {
  let apiCalls = 0;
  const { client, requests } = setup((url) => {
    if (url.includes('oauth2/token')) return json({ access_token: `a${requests.length}` });
    apiCalls += 1;
    return apiCalls === 1 ? json({}, 401) : json({ ok: true });
  });
  assert.deepEqual(await client.getAuthUser(), { ok: true });
  assert.equal(requests.filter((r) => r.url.includes('oauth2/token')).length, 2);
});

test('commands use the Vivint endpoints and bodies', async () => {
  const { client, requests } = setup((url) =>
    url.includes('oauth2/token') ? json({ access_token: 'a' }) : json({}),
  );
  await client.setArmState(1, 2, 4);
  await client.setLock(1, 2, 3, true);
  await client.setThermostat(1, 2, 3, { hsp: 70 });
  const api = requests.filter((r) => r.url.includes('/api/'));
  assert.deepEqual(
    api.map((r) => [r.init.method, new URL(r.url).pathname]),
    [
      ['PUT', '/api/1/2/armedstates'],
      ['PUT', '/api/1/2/locks/3'],
      ['PUT', '/api/1/2/thermostats/3'],
    ],
  );
  assert.deepEqual(JSON.parse(api[0].init.body), {
    system: 1,
    partitionId: 2,
    armState: 4,
    forceArm: false,
  });
  assert.deepEqual(JSON.parse(api[1].init.body), { s: true, _id: 3 });
});

test('the token store keeps the rotated token, and a pasted new one wins', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'vivint-'));
  let seed = 'pasted-1';
  const store = createTokenStore({ dir, getSeed: () => seed });
  assert.equal(await store.load(), 'pasted-1');
  await store.save('rotated-1');
  assert.equal(await store.load(), 'rotated-1');
  assert.equal(
    JSON.parse(await readFile(path.join(dir, 'vivint-token.json'), 'utf8')).seed,
    'pasted-1',
  );
  seed = 'pasted-2';
  assert.equal(await store.load(), 'pasted-2');
});

test('every request carries a deadline, the thumbnail download included', async () => {
  const { client, requests } = setup((url) => {
    if (url.includes('oauth2/token')) return json({ access_token: 'a1', expires_in: 600 });
    if (url.includes('/camera-thumbnail')) {
      return {
        ok: false,
        status: 302,
        headers: new Headers({ location: 'https://cdn.example.com/t.jpg' }),
      };
    }
    if (url.startsWith('https://cdn.example.com')) {
      return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1]).buffer };
    }
    return json({});
  });
  await client.getCameraThumbnail(1, 1, 2, 0);
  assert.equal(requests.length, 4);
  for (const request of requests) {
    assert.ok(request.init.signal instanceof AbortSignal);
  }
});
