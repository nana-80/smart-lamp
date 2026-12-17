# Schedules Stage A audit

The current source is a dirty staging working tree based on commit e54d3e7. The Phase 2 Stage E regression record is the latest build evidence, not a physical-device result.

The schedules tab is hidden. SchedulesContext and SchedulesScreen call legacy /api/schedules and /api/schedule endpoints through the old API service. These do not constitute the current secure per-device schedule service. RegistryContext persists saved device identities and monitors each device via the existing HTTPS and WebSocket paths. RoomsContext exists but its authoritative membership and reconciliation must be verified before room targeting is offered.

The secure firmware exposes authenticated state, scenes and device settings, with command IDs and state revisions. It has no schedule or trusted time endpoint. The legacy schedule_manager uses UTC NTPClient, Preferences JSON and repeated active-range enforcement. It provides useful day and NTP examples, but its fixed timezone and repeated enforcement conflict with the requested calendar semantics and manual override. It must not be connected as a cleartext API.

The current state record is 16 bytes with versions 1–3 and a two-second quiet period. Scenes reuse this encoding. Power-on policy is off, on or restore. Existing transitions configure 0–3000 ms, so long fades need separate monotonic scheduling state and cancellation. Explicitly persist schedule definitions and a versioned timezone identifier separately from animation frames. Resolve daylight-saving rules and clock validity on the ESP32 before execution. Device restarts without valid wall time must wait for synchronisation. Proposed missed-event policy is to skip past events after startup or clock correction and execute only future occurrences, with occurrence IDs to prevent duplicate firing on a backward clock change.

Target brightness proposal: when a scheduled turn-on occurs, restore the device's last nonzero brightness, following current power-on semantics. A future explicit brightness option would require separate approval. The scheduled warm or cool white replaces the effect with static. A scheduled off fades the current effect and colour. Manual commands cancel an active scheduled fade.

For conflict checking use a cyclic seven-day timeline. Expand fade-out before its associated off time and fade-in after on. Reject equal action instants, actions strictly inside a fade and intersections with positive duration. Allow adjacent fade boundaries if no actions coincide. Overnight off follows the next day for paired actions; off-only follows selected days. Resolve rooms to unique physical IDs and report unavailable membership without claiming success.

The latest recorded LED-enabled builds used 74,220 bytes RAM and 1,787,013 bytes flash for lamp, and 74,260 bytes RAM and 1,788,893 bytes flash for strip, in 1,966,080-byte OTA slots. These are static build numbers, not available heap under TLS or schedule capacity measurements. Measure schedule storage, heap and time synchronisation under realistic network load before choosing limits.

The app uses Expo 58 and React Native 0.88. The wheel picker, platform compatibility and native build impact remain to be evaluated in Stage C. The existing runtime is 3.0.1 and OTA compatibility has not been established for a new native dependency. Preserve the secure transport, pairing and existing WebSocket watcher as the subsequent stages add schedule sync.

## Shared control refinements

The shared primary accent is flat champagne. Primary buttons, dashboard add control, slider fills, selected tabs, selection indicators and active power controls use the same accent token. The existing power control and disabled selectable cards now honour the system reduced-motion preference. A reusable switch provides animated thumb movement and track colour, and switches immediately under reduced motion. It is available for the schedules screens in Stage B. The browser-only shared-controls preview is at /shared-controls-preview.

Validation on 2026-12-17 used Node 24.23.0. TypeScript and web export passed, all 73 mobile tests passed, and lint reported zero errors with 26 existing warnings. Native device visual and accessibility checks remain outstanding.

## Schedules Stage B

Added the central Schedules tab, removed the device-level shortcut, and built empty and populated screen layouts with accessible search, categories and animated preview cards. The secure schedule API and the create/edit form are planned for later stages. The live screen reports the capability as unavailable, and the populated and empty visual examples are available only through web development previews. It does not load or alter legacy schedules.
