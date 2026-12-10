# Stage 8 — integration and acceptance

Status: in progress. The Android and ESP32 onboarding paths are wired in source. The ESP32 test firmware compiles and links. A full Android build and physical acceptance remain outstanding.

## Checks performed

- `npm run typecheck` (apps/mobile): passed.
- `npm run lint` (apps/mobile): passed with 26 existing warnings in older screens and services.
- `npm test` (apps/mobile): passed, 40 tests. The tests cover protocol validation, mock secure streams, registry, reconnect, scene drafts, update configuration and related behaviour; they do not establish real-device operation.
- `EXPO_OFFLINE=1 npx expo install --check`: reported dependencies up to date but explicitly warned that offline validation is unreliable. Online Expo compatibility validation remains outstanding.
- Browser previews of the Settings, setup preparation and lamp control screens were inspected during earlier screen work. These are web previews, not native Android acceptance or verification against every device size and accessibility setting.

The linked ESP32 test image used 1,689,593 of 1,966,080 bytes on the dual-slot minimum SPIFFS configuration with Arduino ESP32 core 2.0.11. This is a test image with development storage settings. Encrypted and unencrypted factory NVS images were generated using disposable credentials and Espressif's generator. The existing 40 mobile tests and the JVM certificate, handshake and channel tests passed.

## Native/OTA boundary

The Android secure control bridge now has a per-stream API, so the JavaScript interface has changed from the prior installed runtime. The Expo app version and runtime, Android versionName and native Expo runtime string are set to 3.0.0. A compatible new Android APK is required before updates using this runtime can be installed. Do not publish an update targeting an earlier native runtime. Cloud builds and releases remain subject to the existing approval gate.

## Unfinished implementation

- The Android provisioning bridge and firmware GATT transport now use the signed device identity and encrypted enrollment session. The certificate issuer, signed handshake, encrypted channel and factory image generation passed local checks. Android source compilation used the local Android SDK and React Native bridge stubs.
- The real APK must include the manufacturer's public root and pin, and the intended unit needs its signed factory identity. See [Code-free onboarding](CODE_FREE_ONBOARDING.md) for the provisioning steps and the remaining interruption cases to verify.
- HTTPS/WSS secure control has source-level integration and mock tests, but the modified Android native bridge has not been compiled or exercised against the ESP32 during this stage. Multi-device monitoring has not been verified on multiple real lights.
- The main control and Settings screens are implemented, but physical Android accessibility, compact/tall device layouts, animations, reconnection, scene handling and update states still need acceptance checks. Schedules and Effects are intentionally unavailable pending supported functionality and approved designs.

## Deferred physical acceptance

Test a compatible Android APK and ESP32: secure enrollment, Wi-Fi failures and cancellation, certificate verification, HTTPS/WSS, multiple saved lights, offline recovery and restart, direct controls, scene application, and staging OTA. Verify LED hardware and actual BOOT behaviour separately. Record actual results rather than assuming success. Hardware tests are postponed at the owner's request.

