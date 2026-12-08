# Part 08 — EAS and release lifecycle

Status: in progress. No commit, cloud build, release or OTA publication.

The Android project now defines `staging` and `production` product flavours with separate application IDs (`com.euphoria.staging` and `com.euphoria.app`) and display names. The EAS profiles select the corresponding release APK task and channel; a separate production AAB task is also defined. The release build no longer deliberately uses the debug signing key. EAS must inject approved release signing credentials. Local staging debug Java compilation and production debug manifest processing succeeded; their merged manifests confirm both application IDs and display names. Actual package availability, signing, distinct icons, side-by-side installation and the cloud build profiles have not been verified.

The inherited Expo project ID was not accessible to the owner's signed-in account; the follow-up below records the replacement project. Staged publishing, rollback, release branch protection and end-to-end acceptance remain open. No build or deployment that incurs costs was started. ESP32 firmware OTA remains a separate, unimplemented feature and must not be enabled without the approval required by the project brief.

The old `project` and `SmartLamp` directories were moved from the monorepo to the private `smart-lamp-legacy-archive` under the Codex documents directory. Comparison found both identical and distinct files (including the original Git history and environment file), so the folders were preserved rather than deleted. The archive is private and must not be published.

## App update setup

The account signed in as `kwaku-ai` could not access the inherited project ID. At the owner's request, a new project `@kwaku-ai/euphoria` was created and the app was linked to it. The `staging` and `production` update channels and their respective branches were created and verified as separate. Expo Updates SDK 54 dependency and native metadata are configured for the new project; an in-app Settings card offers manual checking, download and restart and displays the real channel/runtime/update ID. Runtime compatibility is controlled by the manually synchronised version `1.0.0`. The project has no end-to-end update signing configured. Details and release steps are in `docs/APP-UPDATES.md`.

The configuration and 30 mobile host tests passed, as did TypeScript. A local native Android compile was interrupted by insufficient disk space. An attempted cleanup of archived legacy dependencies was interrupted; the archived source and Git history were not targeted, and that cleanup is not considered complete.

## Cloud APK builds and update checks

At the owner's request, two internal Android APKs were successfully built in EAS Cloud. Staging build ID: `99ee5d3d-fa5c-4190-949c-1c0f5a7f84da`; production build ID: `0e6525ed-5491-4a47-9ff6-7b181bf61dc0`. Expo-managed signing credentials were generated separately for the two application IDs. Both APKs passed Android v2 signature verification; inspection confirmed their separate IDs, matching project URL, enabled updates and correct channel metadata. No AAB or Play Store submission was requested. The project/channel configuration, 30 host tests, TypeScript and local staging/production Android JavaScript exports passed. A nested incompatible React Native dependency initially broke bundling; Metro was corrected to resolve the SDK-matched root copy.

Android staging test update `01a254f2-e3b9-7b20-897c-db5dfa3999f5` (group `502f3461-f3cf-455b-9c63-93358d7485a7`) was published with runtime `1.0.0`. EAS channel metadata confirms one staging update group and no production update groups. The owner manually installed the staging APK and reported seeing and applying the OTA update. No Android device was attached for automated verification. Direct update endpoint probes from this computer received a Cloudflare 403; the owner's successful phone test shows that response did not prevent the reported staging update. Isolation on devices and rollback remain unverified.

APK artifacts: [staging](https://expo.dev/artifacts/eas/c8DcWxqIwN1WT-SPv-mczu_4p2gS08juoHoLmT8OtOk.apk) and [production](https://expo.dev/artifacts/eas/ufUwGUG_wZ3Jye9r1_Df7WFplKb230wqdjerbpuP8nU.apk).
