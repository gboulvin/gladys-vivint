// Shared fixtures: a fake Vivint account and a client that never hits the network.

export const SYSTEM = {
  system: {
    panid: 4242,
    sn: 'Home',
    par: [
      {
        parid: 1,
        n: 'Main alarm',
        s: 0,
        d: [
          { _id: 11, t: 'door_lock_device', n: 'Front door', s: true, ol: true, lb: false },
          {
            _id: 12,
            t: 'security_sensor_device',
            n: 'Kitchen window',
            eqt: 1,
            s: false,
            ol: true,
            lb: true,
          },
          { _id: 13, t: 'security_sensor_device', n: 'Hall motion', eqt: 2, s: false, ol: true },
          { _id: 14, t: 'security_sensor_device', n: 'Water leak', eqt: 8, s: false },
          {
            _id: 15,
            t: 'ct200_thermostat_device',
            n: 'Living room',
            val: 68,
            hsp: 70,
            csp: 76,
            hmdt: 41,
            om: 1,
          },
          { _id: 16, t: 'vivint_odc350_camera_device', n: 'Driveway', ctd: 1700000000 },
          { _id: 17, t: 'primary_touch_link_device', n: 'Panel' },
        ],
      },
    ],
  },
};

export const AUTH_USER = { u: { system: [{ panid: 4242, sn: 'Home' }] } };

/** A client double: records the commands and serves `account` (mutable). */
export function fakeClient(account = { system: structuredClone(SYSTEM) }) {
  const calls = [];
  return {
    calls,
    account,
    getAuthUser: async () => AUTH_USER,
    getSystem: async () => structuredClone(account.system),
    setArmState: async (...args) => calls.push(['arm', ...args]),
    setLock: async (...args) => calls.push(['lock', ...args]),
    setThermostat: async (...args) => calls.push(['thermostat', ...args]),
    getCameraThumbnail: async () => Buffer.from('jpeg'),
  };
}
