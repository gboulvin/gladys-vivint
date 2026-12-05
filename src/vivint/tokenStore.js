// -----------------------------------------------------------------------------
// Refresh token persistence. Vivint rotates the refresh token at every use, so
// the latest one lives in /data (the only writable volume). The token the user
// pastes in the configuration is remembered as `seed`: pasting a different one
// replaces the stored one, the same one never overrides a newer rotation.
// The token is never logged.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const DATA_DIR = process.env.VIVINT_DATA_DIR ?? '/data';

export function createTokenStore({ dir = DATA_DIR, getSeed }) {
  const file = path.join(dir, 'vivint-token.json');
  const read = async () => {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return {};
    }
  };
  const write = async (data) => {
    await mkdir(dir, { recursive: true });
    const tmp = `${file}.tmp`;
    await writeFile(tmp, JSON.stringify(data), { mode: 0o600 });
    await rename(tmp, file);
  };
  return {
    async load() {
      const seed = getSeed();
      const stored = await read();
      if (stored.refresh_token && stored.seed === seed) {
        return stored.refresh_token;
      }
      return seed || undefined;
    },
    async save(token) {
      await write({ seed: getSeed(), refresh_token: token });
    },
  };
}
