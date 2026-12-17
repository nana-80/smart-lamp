# App updates

Staging (`com.euphoria.staging`) and production (`com.euphoria.app`) use separate EAS channels and Android app data. `expo-updates` checks for compatible updates; Settings can check, download and apply them. APKs contain native code and the initial JavaScript; an OTA can replace compatible JavaScript and assets, not native modules, permissions or firmware.

The installed historical APKs include runtime `3.0.0`; multiple native variants have shared it. The next source configuration uses runtime `3.0.1`, which requires a new compatible APK. Keep Expo `app.json` and Android `expo_runtime_version` in sync. See [app versioning](APP-VERSIONING.md) for the distinction between app version, build number and runtime.

Staging and production OTA releases use their own channel, `APP_VARIANT` and EAS environment. Publish only after checks and compatibility verification; see [the workflow](GITHUB-WORKFLOW.md). The 3.0.1 clean-checkout build and GitHub OTA path remain to be tested. A successful compatibility guard does not prove installation or real-device behaviour. Expo update code signing is not currently configured.
