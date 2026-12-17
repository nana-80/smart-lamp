# Release record: <name>

- Status: draft / built / published / distributed / superseded / withdrawn
- Record created (UTC): <date>; owner: <name>
- Changelog entry and release notes: <link>
- Test summary and known issues: <summary or link; distinguish passed, failed and not tested>

## Android APK

- Profile, package ID and channel: <values>
- App version, Android versionCode and runtime: <actual values>
- EAS build ID, completion date and build page: <values>
- Artifact name and link: <values or restricted location>
- APK SHA-256: <digest>
- Source commit and clean-checkout status: <commit; clean / dirty / unknown, with source archive reference if available>
- Build checks and phone installation test: <results or not tested>

## App OTA

- Channel, EAS environment, platform and runtime: <values>
- EAS update group and update ID(s), publication date and update page: <values>
- OTA source commit and clean-checkout status: <values>
- Compatible APK build ID(s), compatibility evidence and installed-device test: <values or not tested>
- Rollback or replacement record: <link / not applicable / not tested>

## ESP32 firmware package

- Firmware version, profile and source commit: <values>
- Build date, clean-checkout status, PlatformIO environment and build flags: <values>
- Board, flash size and partition layout: <values>
- LED type and order, GPIO, count and current limit: <values>
- Package name and link: <values or restricted location>
- SHA-256 for package and every flashed image, including bootloader, partition table, OTA data if supplied, and application: <digests>
- Compatible app build/runtime and flashing, pairing and control test results: <values or not tested>

## Events

- <UTC date>: <build, publication, distribution, test, correction, rollback or withdrawal; link evidence>.
