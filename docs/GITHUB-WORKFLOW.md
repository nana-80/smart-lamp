# GitHub and EAS releases

`staging` is the integration branch and `production` is the production branch. Production pull requests must originate from this repository's staging branch. Workflow files define checks, but branch protection must be configured on GitHub separately; `.github/rulesets/protected-branches.json` is a proposal, not proof of active protection.

The current local workflow runs mobile lint, type checking, tests and web export; Android debug compilation; firmware compilation and storage checks; protocol checks; dependency audit; and secret scanning. Pushes and pull requests run checks. To publish staging OTA, manually run **Project checks** on `staging` with **Publish a staging OTA** selected. To publish production OTA, manually run **Release production OTA** on `production`; it reruns checks before publication. These workflow changes apply remotely only after they are committed and pushed. Neither OTA workflow builds an APK.

The guard checks Expo project, Android ID, channel, runtime and native fingerprint against finished builds. It rejects conflicting or missing known fingerprints and a potentially truncated 50-build result. Historical runtime `3.0.0` was reused across different native APKs, so a matching build alone does not prove every installation is compatible. Record the complete release history and never bypass a failed guard. The new `3.0.1` path requires a compatible build and end-to-end verification.

Staging uses EAS environment `preview` and `APP_VARIANT=staging`; production uses `production` for both. GitHub uses the `EXPO_TOKEN` secret; never write tokens or private keys into the repository. Review changes, versions and the changelog before pushing. OTA publication to a channel reaches all compatible installations on that channel.

## Cloud APKs

The **Build staging APK** workflow is manual and submits an internal staging build to EAS Cloud. It does not wait for completion. The build message identifies the app version and runtime; EAS also records its build ID and Android build number. A build can also be submitted from `apps/mobile` with `eas build --platform android --profile staging --message "Euphoria staging v<app-version> runtime <runtime>"`. Use the `production` profile for a separately authorized internal production APK; no Play Store submission is required.

EAS controls the cloud artifact URL and may give the downloaded file a generated name. After download, name the APK `Euphoria-<staging|production>-v<app-version>-build<android-versionCode>.apk`, for example `Euphoria-staging-v3.0.0-build42.apk`. Use the actual values from the completed build, not predicted numbers. Renaming the downloaded file does not change its embedded package or version. Record the EAS build ID, source commit, runtime, versionCode, artifact URL and SHA-256 alongside the release; verify the APK before sharing. The cloud URL's filename has not been configured or verified to follow this convention.

Use the [release record template](releases/TEMPLATE.md) to link each APK, OTA and firmware package to its own source, checksum and testing evidence. Give testers the matching record and [tester guide](TESTER-GUIDE.md).
