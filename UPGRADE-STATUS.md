# Expo 58 upgrade status

The app is upgraded to Expo 58.1.1, React Native 0.88.1, React 19.3.0 and TypeScript 6, using Node 24 for EAS builds. Expo's SDK dependency alignment check and application schema validation pass. Expo Doctor reports one expected warning: this project keeps a manually maintained Android directory, so native settings must be kept in sync explicitly.

The installed SDK 54 APK uses OTA runtime 1.0.0. SDK 58 uses runtime 2.0.0 and requires a new APK; updates for one runtime must never be sent to the other. Both Android flavours keep separate channels, and a regression test checks that Expo's Android configuration preserves the channel placeholder. The custom provisioning and secure-control modules remain registered in the new React host.

NativeBase 3.4.28 is temporarily vendored under its MIT license. Its vulnerable lodash.pick dependency is replaced with lodash/pick from patched Lodash. Its older React Aria peer dependencies still warrant a future UI-library migration and physical-device testing. Expo fingerprint's minimatch is overridden to a patched major version, which requires compatibility testing when updating Expo.

The Android provisioning module uses Protobuf compiler and javalite runtime 3.25.9 to address GHSA-735f-pc8j-v9w8. Its ten generated protocol Java files compile against that runtime. OkHttp and its URLConnection companion use matching version 4.12.1. A full Android dependency vulnerability audit has not been performed.

Checks: clean npm ci, Expo dependency alignment, npm audit including development dependencies (zero findings), TypeScript, lint (zero errors, existing warnings remain), 33 app tests, shared protocol and client type checks, Android and web JavaScript exports, Expo Android fingerprint generation, and Java HTTPS and certificate-pinning tests. Expo's native configuration is tested for OTA channel preservation and cleartext rejection.

EAS staging build `c925d64c-4550-4b32-a9ce-fe5ceb320711` failed because its Android configuration referenced an unsupported ProGuard rules file. The reference has been updated; the corrected build and device tests for BLE onboarding, HTTPS/WSS control and OTA remain to be verified before release. The old SDK 54 installation remains on runtime 1.0.0.
