// -----------------------------------------------------------------------------
// Vivint Sky cloud client (the same API the Vivint app and the Home Assistant
// integration `ha-vivint` / `pyvivint` use). Vivint has no local API: the
// panel is only reachable through this cloud service.
//
// Authentication: an OAuth2 refresh token. Vivint rotates it at every use and
// a reused one is revoked, so the new token is written to /data right away.
// The interactive login (password + MFA) is not done here: the user gets the
// first refresh token once and pastes it in the configuration (see docs).
//
// `fetch` and the token store are injected: the tests never touch the network.
// -----------------------------------------------------------------------------

export const AUTH_ENDPOINT = 'https://id.vivint.com';
export const API_ENDPOINT = 'https://www.vivintsky.com/api';

// `fetch` alone waits up to 5 minutes for a silent server: every request
// (the camera thumbnail download included, a small JPEG) gives up after this
// delay.
export const REQUEST_TIMEOUT_MS = 15_000;

// Panel armed states of the Vivint API (`ArmedState` in pyvivint).
export const ARM_STATE = { DISARMED: 0, ARMED_STAY: 3, ARMED_AWAY: 4 };

export class VivintError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'VivintError';
    this.status = status;
  }
}

// `exp` (seconds) of a JWT, without verifying it: only used to know when to
// refresh. Undefined when the token is not a readable JWT.
function jwtExpiry(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload.exp === 'number' ? payload.exp : undefined;
  } catch {
    return undefined;
  }
}

export class VivintClient {
  /**
   * @param {object} options
   * @param {() => Promise<string|undefined>} options.loadRefreshToken
   * @param {(token: string) => Promise<void>} options.saveRefreshToken
   * @param {typeof fetch} [options.fetch]
   * @param {() => number} [options.now] milliseconds, for the tests
   */
  constructor({ loadRefreshToken, saveRefreshToken, fetch: fetchImpl = fetch, now = Date.now }) {
    this.loadRefreshToken = loadRefreshToken;
    this.saveRefreshToken = saveRefreshToken;
    this.fetch = fetchImpl;
    this.now = now;
    this.accessToken = undefined;
    this.expiresAt = 0;
  }

  /** Every HTTP exchange, with its deadline. */
  call(url, init = {}) {
    return this.fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  }

  async ensureSession() {
    // 30 s of margin so a token never expires mid-request.
    if (this.accessToken && this.now() < this.expiresAt - 30_000) {
      return;
    }
    const refreshToken = await this.loadRefreshToken();
    if (!refreshToken) {
      throw new VivintError('No Vivint refresh token configured', 401);
    }
    const response = await this.call(`${AUTH_ENDPOINT}/oauth2/token?client_id=ios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    });
    if (!response.ok) {
      this.accessToken = undefined;
      throw new VivintError(`Vivint refused the refresh token (HTTP ${response.status})`, 401);
    }
    const body = await response.json();
    if (!body.access_token) {
      throw new VivintError('Unexpected Vivint sign-in response', 502);
    }
    this.accessToken = body.access_token;
    const exp = jwtExpiry(body.id_token ?? body.access_token);
    this.expiresAt = exp ? exp * 1000 : this.now() + (Number(body.expires_in) || 300) * 1000;
    // Rotated token: persist it before anything else can fail.
    if (body.refresh_token && body.refresh_token !== refreshToken) {
      await this.saveRefreshToken(body.refresh_token);
    }
  }

  async request(method, path, { body, params } = {}, retried = false) {
    await this.ensureSession();
    const url = new URL(`${API_ENDPOINT}/${path}`);
    for (const [key, value] of Object.entries(params ?? {})) {
      url.searchParams.set(key, String(value));
    }
    const response = await this.call(url, {
      method,
      redirect: 'manual',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json;charset=UTF-8' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401 && !retried) {
      this.accessToken = undefined;
      return this.request(method, path, { body, params }, true);
    }
    // 302 carries the camera thumbnail location.
    if (response.status === 302) {
      return { location: response.headers.get('location') };
    }
    if (!response.ok) {
      throw new VivintError(
        `Vivint ${method} ${path.split('/')[0]} failed (HTTP ${response.status})`,
        response.status,
      );
    }
    const text = await response.text();
    try {
      return text ? JSON.parse(text) : {};
    } catch {
      return { msg: text };
    }
  }

  /** The user and the systems (panels) he can reach. */
  getAuthUser() {
    return this.request('GET', 'authuser');
  }

  /** The full state of one system: partitions and their devices. */
  getSystem(panelId) {
    return this.request('GET', `systems/${panelId}`, { params: { includerules: 'false' } });
  }

  setArmState(panelId, partitionId, armState) {
    return this.request('PUT', `${panelId}/${partitionId}/armedstates`, {
      body: { system: panelId, partitionId, armState, forceArm: false },
    });
  }

  setLock(panelId, partitionId, deviceId, locked) {
    return this.request('PUT', `${panelId}/${partitionId}/locks/${deviceId}`, {
      body: { s: locked, _id: deviceId },
    });
  }

  setThermostat(panelId, partitionId, deviceId, changes) {
    return this.request('PUT', `${panelId}/${partitionId}/thermostats/${deviceId}`, {
      body: changes,
    });
  }

  /** Download the latest camera thumbnail as a JPEG buffer, or undefined. */
  async getCameraThumbnail(panelId, partitionId, deviceId, timestamp) {
    await this.request('GET', `${panelId}/${partitionId}/${deviceId}/request-camera-thumbnail`);
    const { location } = await this.request(
      'GET',
      `${panelId}/${partitionId}/${deviceId}/camera-thumbnail`,
      { params: { time: timestamp } },
    );
    if (!location || !location.startsWith('https://')) {
      return undefined;
    }
    // The thumbnail lives on a signed URL: no Authorization header there.
    const image = await this.call(location);
    return image.ok ? Buffer.from(await image.arrayBuffer()) : undefined;
  }
}
