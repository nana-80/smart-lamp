# Rooms Stage F verification

Local checks completed on 2026-12-17. Real-device acceptance remains deferred by the owner.

The firmware host integration executable passed for both lamp and strip variants using Zig 0.13.0 C++17 on Windows. Both compile the actual device settings, scheduling, persistence, state service and output implementations against the existing fake SDK. Strip flags select GPIO 14, ten LEDs and a 500 mA test limit. The suite includes persisted overnight schedules, conflict rejection, authenticated schedule inventory data, restart, Wi-Fi rollback, reset and interrupted reset recovery. Compiler runtime DLL export warnings occurred during the first toolchain build.

The prior full mobile run passed 96 tests, TypeScript and web export. Lint had zero errors and 21 warnings. Schedule coverage includes offline tombstones across app restart, removal before installation on moves, individual ID preservation, multi-room deletion, stale queued installs, weekly fade conflicts and disabled-entry capacity.

## Simulated dispatch measurements

The added room-performance test exercises the actual LightCommands dispatcher. Each simulated send waits five milliseconds, ten rounds run at each device count, and all commands must confirm with the final brightness of 19. Windows timer granularity contributes to the measurements.

| Devices | Writes | Peak concurrency | Median confirmation ms | P95 confirmation ms |
| --- | --- | --- | --- | --- |
| 1 | 10 | 1 | 16.05 | 18.36 |
| 2 | 20 | 2 | 15.86 | 19.77 |
| 5 | 50 | 3 | 15.97 | 31.52 |
| 10 | 100 | 3 | 31.41 | 62.23 |

All four cases passed final-value convergence, exact write counts, zero active requests after completion and the three-request concurrency ceiling. These measurements establish simulated dispatch behaviour. They do not measure TLS, Wi-Fi, WebSocket stability, ESP32 heap, physical LED latency or phone rendering. Hardware measurements and installation acceptance remain pending. No release artifact was produced by these checks.
