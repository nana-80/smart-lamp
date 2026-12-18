# Architecture

Euphoria controls each registered ESP32 independently over the local network. The mobile app stores device records and credentials; the firmware owns the authoritative light state. The UI can respond optimistically while reconciling with the device. A cloud service is not needed for routine local lamp control.

```mermaid
flowchart LR
  App[Mobile app] -->|BLE: discover and provision| ESP[ESP32 lamp]
  App <-->|Authenticated HTTPS / WSS over Wi-Fi| ESP
  ESP --> LEDs[Configured LED driver]
  EAS[EAS Build and Updates] -->|APK or app OTA| App
```

Android onboarding uses a BOOT-gated Bluetooth window. The test firmware creates its own device identity; the app trusts the identity on first use, pins the certificate and uses an enrolled credential for subsequent local control. See [code-free onboarding](CODE_FREE_ONBOARDING.md) for the trust model and its limitations. Wi-Fi discovery and device state are presented through the approved app screens; browser previews can use fixtures.

`apps/mobile` contains the Expo UI, registry, services and native Android modules. `firmware/foundation`, `firmware/provisioning` and `firmware/secure_runtime` implement the test device runtime. `protocol/openapi.json`, `packages/api-client` and `packages/protocol-types` provide the shared contract and client types. The repository also contains older firmware code; check the selected PlatformIO profile before assuming code is active.

App OTA updates and ESP32 firmware updates are separate: EAS updates JavaScript for a compatible app runtime; it does not flash the ESP32. A complete signed firmware OTA delivery and recovery service is not established. Test hardware currently uses a development storage profile; production flash/NVS encryption, device identity assurance and broader device testing remain open.

## Stage B strip configuration

The lamp profile remains fixed. PlatformIO environment `esp32-secure-strip-test` selects GPIO 14 and WS2812B GRB. Supply `EUPHORIA_LED_COUNT` as the verified capacity, `EUPHORIA_MAX_MILLIAMPS` as the verified current limit and `EUPHORIA_WIRING_VERIFIED=1` via PLATFORMIO_BUILD_FLAGS for the specific test rig. The compile guard is not a rated maximum. No distribution capacity is approved yet.

After enrollment the client checks the ID and product using authenticated GET /v1/device. Strips with `strip-count-v1` advertise strip.min, max, count and restartRequired. Zero means unconfirmed or unconfigured. The phone keeps ownership through setup retries. Use PUT /v1/device/settings with the usual command ID and only `{"ledCount":N}`. The client verifies the acknowledgement and reads the device back. A retry first reconciles an already applied count.

The ESP32 preallocates the pixel buffer, clears the full capacity at startup, restores `euph-settings/strip-count-v1` and stays dark without a valid count. The HTTPS task serializes settings with output ticks. After NVS readback the driver clears the old length, changes its active length and reapplies the last frame without reboot. Readback confirms software configuration only. A power cut before application is reconciled on boot. Factory reset clears the settings namespace. Older lamp images have no strip capability.

## Stage C effects

Read supported IDs over authenticated GET /v1/device or GET /v1/effects. The lamp supports static, pulse and candle. The strip also supports ocean, rainbow and colour wipe. Effects use the existing PATCH /v1/state and scene contract, with a period of 1,000 to 10,000 ms for moving effects. WebSocket events report confirmed state changes. Firmware renders locally from monotonic time and sends frames through the existing gamma correction and FastLED power limit.

Static and pulse use the legacy 16-byte record. New IDs write version 2 at the same size, and updated firmware reads both versions without migrating ownership or scenes. Back up settings and scenes before firmware rollback after using new effects. Older app builds may reject snapshots containing an unfamiliar ID. Update the controlling app before selecting new effects.

The strip preview maps ordered pixels into alternating rows and depicts the selected effect. It is representative and does not stream physical frames.

## Stage D effects

The authenticated catalogue advertises supported IDs per product. The phone sends effect ID and period on the existing state endpoint. Speed maps inversely to a 1–10 second period. Static and spatial rainbow have fixed output and no adjustable speed. Sunrise ramps warm to a held final colour over sixty periods (1–10 minutes) from effect start or power-on. It is not a schedule. Brightness is global and base colour remains the existing RGB value. Travel follows pixel order except scanner, which reverses at each end, and centre burst, which expands outwards. Additional direction and palette controls are deferred.

The pendant uses interpolated temporal palettes for Colour flow, Sunset, Ocean, Aurora and Lavender. RGB and Seven-colour use bounded transitions between distinct colour steps. Breathing uses an eased envelope, Pulse preserves the old triangular pulse, and Heartbeat uses two soft envelopes. Candlelight, Fireplace, Moonlight and Starlight use bounded deterministic variations. Sunrise holds the final warm tone after its ramp.

The strip samples the ordered pixel position for Rainbow, Rainbow flow, Running lights, Meteor, Colour wave, Wipe, Comet, Scanner, Centre burst, Sparkle, Twinkle, Fire, Ocean waves and Aurora. Meteor has a long cubic falloff, Comet has a short bright head, and Sparkle uses brief thresholded variation while Twinkle uses a longer smooth envelope. Breathing applies one envelope to the entire strip. Previews sample the same effects locally and compress the sunrise ramp in its card.

Version 3 preserves the record layout and reads versions 1 and 2 for both state and scenes. A version 2 Rainbow migrates to Rainbow flow, preserving its motion. The new Rainbow is a fixed spatial gradient. The existing debounced commit window is two seconds after the most recent setting change. A completed write restores the configured effect and period on the same device, subject to its power-on policy. Animation frames and phase are transient.

## Room schedules

The app stores desired room membership and schedule targets as stable IDs. A room schedule expands to one executable entry per physical ESP32, even when the light moves between two rooms targeted by the same schedule. The executable uses the `room-<schedule-id>` namespace. Individual entries retain their existing IDs and remain editable when their light joins a room.

Before adding an active room schedule to a light, the app reads the authenticated `GET /v1/schedules/__inventory` endpoint and projects the pending additions and removals against the eight saved slots. It checks the firmware clock, scheduled times and fades across the weekly boundary. Membership changes that would install an active schedule require successful preflight. The ESP32 retains its own write-time checks and executes schedules independently.

Room membership is saved locally. The scheduler compares it with the last durable delivery plan on startup and before retrying. Removals take precedence over installs for the same light and require authenticated readback confirming absence. An offline light can run its old schedule until cleanup is confirmed. The app retains cleanup after room or member removal and reports pending work in Schedules. Removing the last target room disables its central schedule. Empty rooms retain their definitions and show those schedules as inactive until lights are added.
