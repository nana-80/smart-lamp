# App versions

Euphoria uses separate identifiers for the public app version, the Android build number and the OTA runtime.

- The app version is the user-facing release number. Update `apps/mobile/app.json` and the Android `versionName` together for a new app release.
- EAS stores Android build numbers remotely. The staging, production and production-aab release profiles request an increment for each build. Staging and production have separate Android application IDs. Check the EAS build details and the installed app's Settings before distributing an APK.
- The runtime version identifies native compatibility for OTA updates. An OTA can target an existing runtime only when it works with all installed native binaries on that runtime and channel. Change the runtime in `app.json` and Android `strings.xml` before releasing an incompatible native change, then build and install an APK for that runtime. A build-number increment alone does not establish OTA compatibility.
- The OTA update ID identifies the JavaScript update separately from the APK. Settings shows the installed version, Android build number when supported, channel, runtime and update ID.

The previous runtime `3.0.0` is shared by several historical builds and updates. The next Android APK uses runtime `3.0.2` for native schedule routing. The release check refuses a runtime when the known builds on its channel have different or missing fingerprints, even if one matches. It also refuses a full 50-item result because the build history may be incomplete. Maintain release records and use a fresh runtime whenever native compatibility changes.

Git attributes require LF line endings for text files, so fresh Windows and Linux checkouts use the same bytes for fingerprinting; Windows batch files retain CRLF. Existing working trees can still contain old or mixed line endings: inspect `git ls-files --eol` and normalize the working tree before a new cloud build. This does not change fingerprints embedded in already-built APKs. The next release with native changes needs a new runtime and APK; an OTA cannot alter an installed APK's native code. The first build-number display likewise needs a new APK. Older APKs show the build as unavailable.

Staging checks run on push, but publishing a staging OTA requires manually running Project checks on the staging branch with `publish_staging` selected. Production publication is also manual. Both require the compatibility check to pass.
