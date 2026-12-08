# Part 01: Audit and baseline

Status: blocked pending hardware details and runnable build environment. Baseline repository HEAD: db1bc68; no audit commit (this workspace root is not a Git repository and the existing project repository contains user changes).

## Inventory

- `project/` is an Expo Router application, Expo 54.0.13, React Native 0.81.4, React 19.1.0; dependency versions and scripts are in `project/package.json`, with `package-lock.json`. Routes in `project/app/` include dashboard, settings, schedules, onboarding, discovery, lamps, device, room, scenes and effects; screen components live in `project/screens/`.
- The app has device, room and schedule contexts, models in `project/types/index.ts`, and AsyncStorage for onboarding, pairing and IP discovery (`project/services/storage.ts:19`, `:39`, `:154`). Two API clients exist: `project/api.ts` and `project/services/api.ts`. The former has a hard-coded local address at line 161. The latter uses HTTP (`:85`, `:153`) and contains a fake client fallback (`:259`). Assess reachability and error behaviour before reuse.
- `project/app.json` defines Android permissions, cleartext traffic, Expo Router and an existing EAS project ID; `project/android/` is a native Android project. Its manifest includes camera, audio, storage, location, Wi-Fi and other permissions (`project/android/app/src/main/AndroidManifest.xml:2`). Their necessity and generated status are not yet verified. The starter branding and identifiers remain.
- `SmartLamp/` contains the Arduino sketch, FastLED hardware layer, Wi-Fi and async web server, device, lamp, scene, effect, room and schedule managers, plus LittleFS web assets. The separate `SmartLamp/package.json` describes a Next.js starter; no corresponding application source was identified. Actual library versions and Arduino board configuration are not locked here. `SmartLamp/xml.zip` and `debug.log` need provenance review before cleanup.

## Control path and defects

- Colour and brightness control calls `stageLampUpdate` (`project/screens/DeviceControlScreen.tsx:96`, `:107`); when powered on it calls `api.updateLamp` without awaiting it (`project/context/DevicesContext.tsx:110-116`); the client posts to `/api/lamp/update` (`project/services/api.ts:430-433`). Firmware handles the endpoint (`SmartLamp/lamp_controller.cpp:242`), calls `applyLampState`, which calls the local power, brightness and colour functions (`:89-100`), and FastLED renders the LEDs (`SmartLamp/hardware_interface.cpp:84-97`). This is a static trace, not a verified end-to-end test. Toggle and effect routes are separately implemented in `lamp_controller.cpp:197` and `effects_manager.cpp:555-580`.
- Rapid slider changes can generate unbounded/unawaited calls; failures and stale responses need review. Zero values are replaced by fallback values in places, for example `project/screens/DeviceControlScreen.tsx:67` and `project/context/DevicesContext.tsx:73`.
- Firmware sets `LED_DATA_PIN` to GPIO 4 while its comment says GPIO 25; it assumes 30 WS2812B LEDs, GPIO 32 power and GPIO 33 button (`SmartLamp/hardware_interface.h:7-14`). None is verified against hardware. The colour-dependent brightness restriction (`hardware_interface.cpp:89-97`) is not a measured current budget.
- Wi-Fi connection loops use blocking delays (`SmartLamp/wifi_manager.cpp:38-43`, `:124-129`); the device test route also delays (`SmartLamp/device_manager.cpp:154`). Firmware persists Wi-Fi credentials using Preferences (`wifi_manager.cpp:161`); the security properties of its storage and setup require investigation. Network endpoints and the phone's cleartext configuration must not be assumed secure. Do not place credential values in reports.
- Generated Android files and build outputs exist; determine whether native files are required before removing them. Existing repository changes must be preserved. No systematic dependency lifecycle, vulnerability or full secret-history scan has been completed.

## Baseline checks

See `docs/progress/logs/PART-01-baseline.txt`. Mobile typecheck and web export both failed before running their scripts because Node could not access a parent path in the sandbox (EPERM). No mobile app smoke test, native build, firmware compile or physical test has passed. `arduino-cli` and `platformio` were not found in PATH. No board configuration was identified. No hardware was energised.

## Migration plan

1. Confirm hardware, power limits and desired power-loss behaviour before firmware or physical testing.
2. Preserve the private original archive and working tree; assess secrets and repository history before any public repository. The original ZIP remains in the private Drive folder; no extraction is needed for the existing source inspection, but provenance and equivalence to the original source remain unverified.
3. After approval, establish the requested monorepo and reproducible tooling, preserving useful behaviour only after tracing and validation. Define authenticated protocol and authoritative state before migrating controls; replace fake responses and duplicate API paths.
4. Complete native and hardware validation, design approval, security review and release gates in the stated order. Scheduling and multi-device coordination remain decisions or deferred work.

## Hardware questions and manual reproduction

Owner to provide the exact ESP32 board and flash size, partition layout, actual LED type/count and GPIO wiring, and 5 V supply rating/current budget, including power feed, common ground, level shifting and protection. Do not energise until verified. To reproduce baseline checks, from `project/` run `npm run typecheck` and `npm run build:web` in a normally accessible Node environment. Install a verified Arduino or PlatformIO toolchain and select the confirmed board and library versions before compiling; no exact firmware build command can yet be specified responsibly.

## Acceptance

Inventory and migration plan: initial evidence documented; comprehensive trace, dependency and credential audit remain incomplete. Build and smoke evidence: blocked. Hardware unknowns: recorded, owner response needed. Part 01 is not passed. Approval is required before Part 02 per the supplied execution contract.

## Additional checks, 7 December

- `npm.cmd run typecheck` outside sandbox: exit 1; existing application type errors were reported, including mismatched device models and missing API methods.
- `npm.cmd run build:web` outside sandbox: exit 0; Expo exported the existing app. No interactive or native smoke test was performed.
- Locally installed esptool 5.7.0 in ignored `.tools/`. Read-only `python -m esptool --port COM5 chip-id`: exit 0, ESP32-D0WD-V3 revision 3.1. `flash-id`: exit 0, detected 4 MB flash. No firmware was written. Physical board model and partition layout remain unconfirmed.
