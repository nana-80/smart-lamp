# Temporary staging APK submission

- Submitted 2026-12-17 under `nana_kobby/euphoria`, project `e6da17c1-ea52-400d-951b-2814a31615f5`.
- Build ID `dff43d7d-3fa2-42ea-bccf-2430e7da8fe7`.
- Build page https://expo.dev/accounts/nana_kobby/projects/euphoria/builds/dff43d7d-3fa2-42ea-bccf-2430e7da8fe7
- Staging internal Android release APK, package `com.euphoria.staging`, channel staging, app `3.2.0`, runtime `3.0.3`, EAS versionCode `3`.
- Last observed status IN_PROGRESS. Completion, artifact URL, checksum and installation verification pending. Suggested downloaded name after verification is `Euphoria-staging-v3.2.0-build3.apk`.
- Source is the dirty working tree based on `43749ab5ee2fdd1cc513d268ad0f08332ab28ae4`, including Rooms and unified firmware onboarding. The base commit alone cannot reproduce the uploaded source.
- Temporary project generated its own Android signing key on Expo. Replacing an installation signed by the primary project's key requires uninstalling it, which clears its local app data.
- The native OTA URL still targets the original primary project. No OTA was published. Future OTA compatibility requires its normal guard and verification against this APK.
- Primary app.json project configuration was restored after successful submission. The CLI remains signed into the temporary account. Future temporary submissions require deliberately linking that project again.
- Local app checks passed with 100 tests, TypeScript and zero lint errors (21 warnings). Secret scan found no leaks in the mobile source. Hardware acceptance remains pending. Firmware flashing is paused at the owner's request.
