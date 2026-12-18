# Changelog

Changes are grouped under **Added**, **Improved**, **Fixed** and **Changed**. App and firmware versions use semantic versioning independently: major versions indicate breaking changes, minor versions add compatible functionality, and patch versions cover compatible fixes. Prerelease suffixes identify test versions. The OTA runtime is a separate compatibility identifier.

`Unreleased` contains work in the current working tree. Dates in historical entries are **Git commit dates**, not verified APK release dates. The repository has no release tags, and older builds reused version numbers, so these entries are a reconstruction rather than a complete release ledger.

## [Unreleased]

## [3.2.1] — 2026-12-18

Staging build prepared for Rooms testing. Real-device acceptance is pending.

### Improved

- Extend the Rooms hero behind the header, refine dashboard filter spacing and hide vertical scroll indicators while preserving scrolling.
- Animate only the selected effect preview and remove the strip control's downward glow.

### Fixed

- Resume effect previews without resetting their clock when the app returns to the foreground.
- Start a fresh reconnect attempt when an earlier background attempt is stalled. The cause of background socket closures remains under investigation.

## [3.2.0] — 2026-12-17

Rooms staging release prepared with Android runtime `3.0.3` and firmware `0.5.0-dev.3`. Local app regression checks and lamp/strip host integration tests passed. Physical Rooms acceptance and APK installation remain pending.

### Added

- One test firmware image supports lamp or strip selection during authenticated app setup and retains the selected mode across restarts. Separate hardware profiles remain available for controlled testing.

- Create local rooms and add up to ten registered lights per room. Lamp and strip onboarding can assign the light to an existing room or create one during setup.
- Show room cards and ungrouped lights through one dashboard filter row. Control room power and selected lights over verified Wi-Fi using shared brightness and colour controls. Shared commands require firmware with boot and state revision checks.
- Manage rooms through a shared settings screen. Rename rooms, change icons, add or ungroup lights, confirm moves, and restart reachable members with confirmation. Room settings link to the central Schedules screen.
- Schedule one or more rooms from Schedules. The app checks each light’s saved schedules over verified HTTPS, preserves individual schedules, and retries pending room updates and removals across app restarts. Room scheduling requires updated ESP32 firmware. Hardware verification is pending.

### Fixed

- Keep Add lamp and Add LED strip visible beneath their scrollable management lists. Use shared feedback and loading indicators for room operations.

- Use the original 3D colour artwork for the Android launcher and the champagne render for the native splash. Android runtime `3.0.3` requires a compatible APK.
- Keep strip onboarding on the strip path through retries and LED count confirmation. Give the schedule fade duration wheels a stable layout in their drawers.

## [3.1.0] — 2026-12-17

Staging release prepared with Android OTA runtime **3.0.2** and test firmware **0.5.0-dev.2**. Local mobile, protocol and firmware checks passed before release. APK installation and schedule execution on hardware are pending.

### Added

- Schedules persist and run on paired lamps and strips. The app uses verified HTTPS to apply changes, checks each light's saved definition and retries pending changes after reconnection. Real-device acceptance is pending.

- Stage D adds dedicated lamp and strip effects screens with 15 effects each, motion-aware previews, and shared power, speed and brightness controls. ESP32 effects run locally and restore from saved settings.

- Stage C connects device-advertised effects and separate speed and brightness controls to the authenticated device API. The strip preview follows the configured pixel count, and the firmware renders spatial effects locally with persisted effect settings.

- Stage B adds strip onboarding and settings, authenticated LED count confirmation, retry without pairing again, and persistent FastLED resizing for the GPIO 14 strip profile. Hardware acceptance and supply-specific limits are pending.
- Phase 2 Stage A baseline audit and proposed strip/effects contract, migration and testing plan.
- Tester instructions and traceable release-record templates for APKs, app OTAs and ESP32 firmware, plus a partial historical staging build record.
- Reusable repository-wide contributor and agent guidance for checks, versioning, changelogs and releases.
- A firmware versioning guide covering source commits, image checksums and hardware configuration for distributed builds.
- A white, transparent Euphoria bunny SVG and a Windows test-firmware flashing tool. The existing packaged firmware is for GPIO 4; a GPIO 14 package still needs to be built and verified.
- Android build-number display in app settings for a future compatible APK.

### Improved

- Apply flat champagne to shared primary controls and respect reduced motion in shared power, switch and disabled-card transitions.

- Prepare a smaller transparent launcher mark and a champagne native Android splash logo on the existing dark background.
- Refresh the project and mobile READMEs, architecture and release documentation; identify staging cloud builds by app version and runtime.
- Prepare launcher icon and native launch-screen artwork for a future Android APK.
- Prepare connection reuse for local lamp control; the recent staging APK was reported by the tester to control the lamp smoothly.
- Add repository line-ending rules to make future Windows and Linux checkouts more consistent for OTA fingerprinting.

### Fixed

- Reject OTA publication when known builds on the same channel and runtime have conflicting or missing native fingerprints. Refuse to approve a potentially truncated build list.
- Improve device connection handling and control update coalescing in the current source.

### Changed

- Standardize future lamp firmware and flashing packages on GPIO 14; the existing GPIO 4 package is outdated and still needs replacement.
- Reserve runtime `3.0.1` for the next APK, separating its native changes from older `3.0.0` APKs. A compatible APK and a clean-checkout GitHub OTA test are still required.
- Make staging OTA publication a manual action after checks pass.
- Set the firmware source's reported version to `0.5.0-dev.1`. Existing ESP32s keep their installed version until updated.

### Verification and limitations

- The LED-disabled `esp32-secure-hardware-test` firmware profile compiled successfully on 2026-12-16; it used 89.2% of its application slot and 22.4% of RAM. This does not measure the LED-enabled GPIO 14 build.
- The OTA compatibility and app update configuration tests passed. The updated GitHub release workflow has not yet been tested end to end.
- Production firmware security and real-device validation remain separate work.

## [3.0.0] — development history, 2026-12-10 to 2026-12-15

This is the app version recorded in source during these commits. Several staging builds shared runtime `3.0.0` while their native code differed; the items below are not a claim that every build contains every change. Firmware versions are independent.

### Added

- Redesigned onboarding, lamp discovery, Wi-Fi search, dashboard and lamp-control screens with pendant artwork and animated glow.
- Code-free test pairing, BOOT-button pairing window, device identity and Android provisioning paths.
- Device naming and icon selection, individual device settings, firmware information, Wi-Fi changes, restart and reset controls.
- Colour and white pickers, palettes, brightness controls and lamp power transitions connected to device-control code.
- Integration coverage for device settings, Wi-Fi rollback, device registry and reconnect behaviour.

### Improved

- Refined picker gestures, dashboard controls, connection recovery and pairing feedback.
- Added native fingerprint details to OTA compatibility errors and improved staging release checks.
- Improved BLE discovery and provisioning, Wi-Fi onboarding progress and handling of unavailable lights.

### Fixed

- Corrected gesture-worklet lint errors.
- Updated connection and pairing recovery handling, including BOOT-button and firmware restart paths.
- Replaced the committed Android debug signing key with one generated during checks.

## [2.0.0] — development history, 2026-12-08 to 2026-12-09

This version was present at the initial Git import; work before that date is not individually dated in this repository.

### Added

- Imported the Euphoria mobile app, ESP32 firmware, shared protocol and project documentation.
- Added staging and production release workflows, project checks and manual staging APK and OTA actions.
- Included Expo 58, React Native 0.88 and React 19 upgrade work, plus separate staging and production Android application identities.

### Changed

- Removed the legacy firmware web assets from the repository after the initial import.

### Fixed

- Corrected BLE provisioning descriptor discovery.

### Historical limitations

- The initial import contains earlier experiments and progress notes; it is not a dated record of each earlier feature or a guarantee that all baseline features were validated on hardware.
