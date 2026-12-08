# App updates

Euphoria uses separate Android staging and production flavours and EAS channels. The staging build identifies as `com.euphoria.staging`; production uses `com.euphoria.app`. Native application data is isolated by Android application ID. The profile environment variable `APP_VARIANT` makes the evaluated Expo application ID agree with the native flavour. Both channels belong to the verified Expo project `@kwaku-ai/euphoria`.

The configuration uses the `expo-updates` library. A release build checks for updates on launch and downloads them in the background; a downloaded update can be applied by restarting. Settings also offers manual checking, download and restart. It reports the runtime version, actual update ID when available, and channel; it does not invent a download size. Failures and offline conditions leave the existing app in place. Debug builds and unconfigured builds do not pretend that updates are available.

## Compatibility and release process

The Expo 58 source uses manual runtime version `2.0.0`. It appears in `app.json` and in Android's `expo_runtime_version`; the native `versionName` is kept in sync. The previously installed Expo 54 APK uses runtime `1.0.0` and needs a new compatible APK to run the upgraded app. Before shipping any build with changed native code, permissions, SDK, native dependencies, update trust configuration or other native behaviour, increment the app version and runtime version together in those three locations. Existing installed builds cannot receive JavaScript updates that require a newer runtime. The configuration tests check that these values match; they cannot detect every native change or replace a release review.

Never send an update to production as part of a staging test. Build and install both variants, verify their channels and runtime versions, publish an approved staging update, and confirm production does not receive it. Promote through the reviewed production process only after checks. Record build/update IDs, release notes and rollback evidence. An app OTA update cannot update ESP32 firmware. Expo's optional end-to-end update code signing has not been configured; signing-key ownership, storage and rotation require a separate production decision.

The `env` values in an EAS build profile are not automatically inherited by `eas update`. When an update is approved, explicitly set `APP_VARIANT` to the channel's matching value in the publishing environment (and select the matching EAS environment) before running the publish command. Check the evaluated Expo config and target channel first.

The project and channels were created and verified on the signed-in account. The earlier SDK 54 APKs were built in EAS Cloud, and the owner confirmed that a staging OTA update applied on their phone. That does not validate the new SDK 58 binary, its channel isolation, or rollback; these require separate device testing. The repository does not contain an Expo token.
