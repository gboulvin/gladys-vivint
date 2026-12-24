# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- A Vivint server that never answers no longer blocks the integration for up to five minutes: every request now gives up after 15 seconds.

## [1.1.0] - 2026-12-05

### Added

- Vivint cloud client (OAuth refresh token, rotated and stored in `/data`).
- Devices: alarm panel (arm away / arm stay / disarm), door locks, thermostats, door/window and motion sensors, camera thumbnails, polled at the configured interval.
- Scene triggers: alarm state changed, sensor triggered, lock changed, device offline.
- Scene actions: arm the alarm, disarm the alarm, refresh Vivint now.
- Dashboard widget with the alarm state, the locks and arm/disarm buttons.
- Descriptions, texts and documentation in English, French, German and Spanish; the integration is declared cloud-only for the United States and Canada.

### Changed

- The SDK `@gladysassistant/integration-sdk` is already at its latest version (0.16.1).

### Removed

- The template's demo devices, weather provider, and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-vivint/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-vivint/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-vivint/releases/tag/v1.1.0
