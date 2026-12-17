# Project working rules

These rules apply across the repository to contributors and coding agents. Follow the user's explicit instructions. Preserve unrelated changes and never commit, push, publish, flash, erase device data or start a paid cloud build without authorization in the task or prior conversation.

## Before changes

- Inspect the working tree, relevant code, existing docs and selected firmware/build profiles. Avoid overwriting user work or treating preview data as live device state.
- Keep approved Euphoria designs and established behaviour unless the task requests a change. Reuse shared components and styles where appropriate.
- Keep secrets, signing keys, tokens, local credentials and private legacy archives out of source and logs.

## Build and test

- Use Node 24.23.0 for mobile work. Run relevant checks from `apps/mobile`: `npm run lint`, `npm run typecheck`, `npm test` and, when applicable, `npm run build:web`. Use `npm ci` when dependencies need installation.
- For firmware changes, select the correct PlatformIO environment and run an appropriate compile and targeted tests. The secure hardware test has LEDs disabled; validate LED-enabled hardware configuration separately. Never assume GPIO, LED count or power settings from a different build.
- Euphoria's standard LED data pin is GPIO 14. Use GPIO 14 for future lamp firmware and flashing packages; confirm LED count, type and a safe current limit for the target hardware. Do not distribute the old GPIO 4 package for this setup.
- For contract changes, update `protocol/`, shared types/client and their tests together. Report checks actually run and any hardware or cloud testing still needed.
- Native Android changes, permissions, SDKs, dependencies and trust configuration can require a new APK; JavaScript OTA cannot modify native code. Keep Expo and Android runtime configuration synchronized.

## Versions, changelog and remote commits

- Before a commit intended for a remote branch, review `CHANGELOG.md` and add relevant user-facing, firmware, security and release changes under Unreleased using Added, Improved, Fixed or Changed. Include honest test status; never invent release dates or claim a build was tested when it was not.
- Before a release or a commit intended to produce one, assign/update the appropriate app and/or firmware semantic version and date the release entry. Bump the OTA runtime when native compatibility changes, and keep it separate from app version and Android versionCode. Do not bump versions for every documentation-only or intermediate commit; ensure versioning is correct before a remote release commit or distributed build.
- EAS manages Android release build numbers remotely. Do not predict them. Use the actual completed build metadata and the naming convention in `docs/GITHUB-WORKFLOW.md`; record source commit, build ID, runtime, versionCode, artifact checksum and test status. For firmware also record flags, hardware configuration and image checksums.
- Maintain a release record using `docs/releases/TEMPLATE.md` for distributed APKs, OTAs and firmware; link the correct artifacts and evidence and identify unknown or untested fields. Keep `docs/TESTER-GUIDE.md` aligned with the actual supported workflow.
- Staging and production OTAs are manually released after their checks and compatibility guard pass. Respect channel isolation, review the actual target and existing installations, and never bypass a mismatch. The currently configured `3.0.1` runtime requires a new compatible APK and an end-to-end check.
- Before sharing firmware, app artifacts or public commits, review the intended files and history for secrets and verify release notes. Clearly report what was pushed, built, published or tested.

See `README.md`, `docs/ARCHITECTURE.md`, `docs/APP-VERSIONING.md`, `docs/FIRMWARE-VERSIONING.md` and `docs/GITHUB-WORKFLOW.md` for current project details.
