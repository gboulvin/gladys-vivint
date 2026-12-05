// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. Defaults MUST stay consistent with the manifest.
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  // Seconds between two reads of the Vivint cloud.
  poll_frequency: 60,
};

export const MIN_POLL_FREQUENCY = 30;

/**
 * Merge the user config with the defaults and force the types (a form can
 * send numbers as strings). `refresh_token` is a secret: never log the config.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const frequency = Number(raw.poll_frequency ?? DEFAULT_CONFIG.poll_frequency);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    refresh_token: typeof raw.refresh_token === 'string' ? raw.refresh_token.trim() : '',
    poll_frequency: Number.isFinite(frequency)
      ? Math.max(MIN_POLL_FREQUENCY, frequency)
      : DEFAULT_CONFIG.poll_frequency,
  };
}
