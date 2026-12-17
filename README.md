# Euphoria Smart Lamp

Euphoria is an Expo mobile app and ESP32 firmware for discovering, pairing and controlling independent lights over a local network. The project is in testing; production security hardening and wider device validation remain open.

- [Mobile app](apps/mobile/README.md): screens, Android native modules and local development.
- `firmware/`: ESP32 firmware, provisioning and PlatformIO profiles.
- `protocol/`, `packages/api-client/` and `packages/protocol-types/`: the device contract and shared client.
- `tools/flasher/`: a Windows test-firmware flasher; its existing GPIO 4 package is obsolete for the standard GPIO 14 wiring and needs replacement before sharing.
- [Architecture](docs/ARCHITECTURE.md), [changelog](CHANGELOG.md), [release workflow](docs/GITHUB-WORKFLOW.md) and [agent/contributor rules](AGENTS.md).
- [Tester guide](docs/TESTER-GUIDE.md) and [release records](docs/releases/README.md).

## Local checks

Use Node 24.23.0 for the app, matching EAS and CI. From `apps/mobile`, run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build:web`. The Android native directory is maintained in the repository; native changes need an Android build and cannot be shipped by JavaScript OTA alone.

With PlatformIO Core 6.1.18, run `platformio run -d firmware -e esp32-secure-hardware-test` to compile the LED-disabled firmware profile. The GPIO 14 lamp uses the separate LED-enabled profile and explicit hardware flags; see [firmware versioning](docs/FIRMWARE-VERSIONING.md). Firmware compilation does not flash a board.

## Releases

Staging and production use separate Android IDs and OTA channels. The workflow changes in this checkout make staging OTA publication manual after checks; they are effective on GitHub only after they are pushed. Follow [app versioning](docs/APP-VERSIONING.md), [app updates](docs/APP-UPDATES.md) and [release workflow](docs/GITHUB-WORKFLOW.md) before distributing a build or publishing an update. The next APK runtime is `3.0.1`; the GitHub OTA compatibility path still needs a clean-checkout build and end-to-end verification.
