# Part 03: Firmware foundation and lighting

Status: in progress. Commit: none (workspace root is not a Git repository). The connected ESP32 runs an isolated self-test image, not product firmware.

## Implemented

- `firmware/foundation/lighting.h` and `lighting.cpp`: independent state and non-blocking monotonic transition engine with power, RGB colour, brightness 0–100, last non-zero brightness, input bounds and interruptible transitions from the currently rendered frame. Power-on target is 600 ms, power-off 500 ms and scene colour blend 1,000 ms. No LED pins are configured by this code.
- `firmware/foundation/selftest.cpp`: serial-only checks on the ESP32. `firmware/platformio.ini` adds the isolated `esp32-foundation-selftest` environment. The legacy environment remains separate.

## Checks

- `platformio run -e esp32-foundation-selftest`: exit 0; RAM 21,464/327,680 bytes; flash 268,765/1,310,720 bytes.
- `platformio run -e esp32-foundation-selftest -t upload --upload-port COM5`: exit 0; upload and hashes verified. The self-test image is currently on the connected board. It does not initialise LEDs, Wi-Fi or provisioning.
- Serial capture at 115200 baud after reset: nine checks passed, zero failures: startup off, invalid and valid brightness, fade midpoint, interrupted transition continuity, scene target, brightness restoration, fade to black and timer wrap. This is an on-device logic test with no LED hardware attached, not a lighting hardware or host test.

## Still required

Gamma correction and verified current cap, device profiles, effects and parameter validation, schema-versioned coalesced persistence and corruption recovery, power-loss decision, memory stability tests, integration with a hardware driver and authoritative transport. No LED or power circuitry has been tested. Exact wiring, level shifting, power supply and current budget must be verified before enabling outputs. Part 02 remains incomplete, including unresolved dependency audit findings and native validation. No release-ready firmware or authenticated control exists yet.

## Effects, persistence and output follow-up

Status remains in progress; commit none. Added static and pulse effects, with pulse period bounded to 1,000–10,000 ms; interruptible effect changes interpolate from the currently rendered frame. `Controller` joins state, persistence and output, and validates commands before marking state dirty. Static and pulse are the only implemented effects.

The persistence format is a fixed-length, versioned and checksummed record in ESP32 Preferences. It waits 2 seconds after the last change before writing, reports failures and retries no more than once per 2 seconds. Invalid, truncated or corrupt records are rejected. As a provisional power-loss policy, state restores with output off; the last brightness, colour and effect remain available. The owner has not approved the final power-loss behaviour. A single NVS record is used; recovery falls back to default state rather than a previous valid slot. Atomicity under sudden power loss has not been tested.

The output pipeline clamps and applies gamma 2.2, and provides a FastLED WS2812B adapter with a 5 V software current-limit setting. Enabling a physical driver requires explicit verified wiring, LED pin/count and current limit. `LightingRuntime` connects Preferences, controller and adapter, but is not wired into a production app or authenticated transport. `esp32-driver-compile-check` uses dummy values and returns before driving pins; its values are not a wiring plan. Current limiting is not a measured or verified electrical guarantee. No actual LED output was enabled.

Checks: `platformio run -e esp32-foundation-selftest` exit 0; upload to COM5 exit 0 with flash hash verification. After reset, serial reported 23 checks passed and zero failures, including effect bounds, pulse, coalescing, failure retry, corrupt-record rejection, gamma, mock output, actual NVS round trip and persistence across reboot. Isolated test keys were removed. `platformio run -e esp32-driver-compile-check` exited 0 after the final adapter guard change. CI was updated to compile this environment but has not been run remotely. The connected board runs the LED-disabled test image, not a controllable lamp.

Remaining: confirm power-loss policy and actual hardware/current budget; integrate verified physical driver and authenticated transport into a product image; test both real product profiles, effects and transitions with connected LEDs, power interruptions, sustained memory behaviour and measured current. No host test, physical LED test, native app test or production firmware release has been completed. Earlier Part 02 security findings remain open.
