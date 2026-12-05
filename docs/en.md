# Vivint

Vivint alarm for Gladys: arm and disarm the panel, door/window and motion sensors, door locks, thermostats and camera thumbnails.

## How it works

Vivint has no local API: the integration talks to the **Vivint cloud** (the same service as the Vivint app and the Home Assistant [ha-vivint](https://github.com/natekspencer/ha-vivint) integration). The service is available in the **United States and Canada**.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Vivint** and click **Install**.
3. Wait for the container to start.

## Configuration

1. Get an OAuth **refresh token** for your Vivint account (the one the Home Assistant integration stores after its login, MFA included) and paste it in the **Refresh token** field. Use a dedicated Vivint user if you can.
2. Choose the **refresh interval** (60 s by default, 30 s minimum).
3. Save. Vivint rotates the token at every use: the integration keeps the newest one in its private volume. Paste a new token only if the connection status reports a problem.

## Devices

Open the **Discovery** tab and add what you want:

- **Alarm** (one per partition): `Armed away` and `Armed stay` switches (switch off = disarm) and a read-only `Alarm triggered` indicator.
- **Locks**: lock/unlock, low battery.
- **Thermostats**: temperature, humidity and target temperature (heat set point, cool set point in cool mode).
- **Sensors**: door/window and motion sensors, low battery. Other sensor types (water, freeze...) are not exposed yet.
- **Cameras**: latest thumbnail (an image, not a video stream).

## Scenes and dashboards

Triggers: **Alarm state changed** (filter by alarm and new state), **Sensor triggered**, **Lock changed**, **Device offline**.

Actions: **Arm the alarm** (away or stay), **Disarm the alarm** (one panel or all of them, returns how many were commanded) and **Refresh Vivint now**.

Widget **Vivint alarm**: alarm state, live lock tiles and arm/disarm buttons.

## Limits

Arming goes through the cloud REST endpoint that Vivint keeps for compatibility. Temperatures from the API are read as °F. Both are based on the Home Assistant integration's code and not yet verified against a real panel: report any difference.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-vivint/issues).
