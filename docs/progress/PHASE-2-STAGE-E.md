# Phase 2 Stage E regression record

Run date 2026-12-16. Local working tree based on staging commit `e54d3e7`, including uncommitted Phase 2 changes. Mobile checks use Node 24.23.0. Firmware checks use PlatformIO Core 6.1.18.

## App and protocol

- Mobile suite passed 73 tests. The additional regression covers concurrent lamp and strip effect snapshots, strip reboot and explicit resync, and recovery of both effects from the registry.
- TypeScript, Expo web export, and lint passed. Lint reported 26 existing warnings and zero errors.
- The protocol contract check passed, the shared client compiled, generated OpenAPI types matched, and five OTA guard tests passed.
- Phone-width browser previews exercised both effects pages at 360 × 720. Animation, selection, power toggling, access to the final cards, and fixed slider placement passed. The lamp preview respected reduced motion. Strip Effects cards had no downward glow. These checks use browser preview data.

## Real-device checks deferred

- Pair and control a physical lamp and strip concurrently. Verify lamp settings and strip count readback, shrink and grow, and verify removal or reset of one light leaves the other intact.
- Exercise Android power fades, effect selection, speed and brightness on the actual LEDs. Include the smallest and largest verified strip configurations for the test rig.
- Confirm continued animation with the phone disconnected, Wi-Fi reconnection, app restart, and effect/count restoration after ESP32 reboot or mains interruption. Allow at least the two-second persistence quiet window before the intended committed-state power-loss test.
- Capture sanitized serial diagnostics, frame time, heap, TLS reconnects and control latency. Record versions, APK metadata, firmware hashes, power supply and configured LED count alongside the observations.

## Firmware simulation

- Lamp and strip host integration tests passed. Both profiles exercised supported effect IDs, rendering bounds, fade to black, legacy Rainbow migration, and reload after a committed power interruption. The added persistence regression checks the two-second quiet window and verifies that animation ticks cause no additional writes.
- Strip count persistence and simulated resize passed. Shrinking cleared the LED tail, and the lamp rejected strip-only settings.
- Existing tests passed for Wi-Fi trial rollback, restart confirmation, factory reset and interrupted reset recovery. ESP32 storage layout and build-safety scripts passed.

Additional browser navigation passed for both control screens into Effects and back. The strip naming preview displayed light name, device icon and LED count together.

## ESP32 builds

The LED-enabled profiles compiled with GPIO 14, WS2812B GRB, a 10-pixel test configuration and the 500 mA software power limit. This build configuration does not qualify a strip capacity or power supply.

| Profile | Flash | Static RAM |
| --- | ---: | ---: |
| Lamp | 1,787,013 / 1,966,080 bytes | 74,220 / 327,680 bytes |
| Strip | 1,788,893 / 1,966,080 bytes | 74,260 / 327,680 bytes |

The images report firmware version `0.5.0-dev.1`. PlatformIO replaced the earlier build output directories when the temporary flags were removed for the foundation builds. The table records compilation results.

The foundation self-test image, compile-only LED driver adapter and LED-disabled secure hardware image also compiled successfully. The self-test image was not run on an ESP32.

The app source reports version `3.0.0` and Expo runtime `3.0.1`. The browser export and Android debug checks are recorded separately from any installed APK or OTA.

## Android debug compilation

Both staging and production passed their debug Java and Kotlin compile tasks with Node 24.23.0, Android SDK 37.0, Build-Tools 37.0.0 and the locally installed JDK 22. The first attempt failed to locate the SDK. Installation of SDK 37 and an explicit SDK path in the retry resolved it without changing checked-in Android configuration.

Gradle logged a non-blocking development fingerprint warning. The standalone Expo fingerprint config loader passed. The OTA guard coverage is unit-level and does not establish compatibility with an installed APK. Debug compilation produced no installable APK or OTA update. The firmware build cache was reclaimed after the results were recorded to free space for Android compilation.
