# Connectivity stabilisation — stage 1 evidence

## 2026-12-13 initial observation

Staging HEAD `a50d2cf`, with local uncommitted firmware reset and app changes present. The two ESP32-D0WD-V3 boards on COM5 and COM6 run the `esp32-secure-led-test` profile with GPIO 4, 10 WS2812B GRB LEDs, 500 mA software limit and development storage. Both were reflashed with diagnostic firmware and flash verification succeeded. Saved NVS was not erased. The installed Android APK version and exact foreground state were not independently verified because ADB reported no connected phone.

Before instrumentation, a simultaneous 30-second serial sample recorded no matching reset, reboot, panic or Wi-Fi-disconnect messages on either board. An earlier separate COM5 sample contained repeated `-0x0050` log lines, but the socket type and initiator were not established. Log-line counts are not connection counts.

After instrumentation, a 35-second simultaneous sample produced COM5 `wifi=3`, RSSI -54 dBm, server active, free heap 180724 bytes, minimum heap 174068 bytes. COM6 reported `wifi=3`, RSSI -45 dBm, server active, free heap 180772 bytes, minimum heap 172160 bytes. No `-0x0050` lines or explicit reset events were observed in that sample. These brief observations do not establish long-term stability, absence of Wi-Fi disconnects, or behaviour while the app is actively controlling lights.

## Code observations and limitations

The registry maintains a per-device watcher. A stream disconnect, invalid state sequence, failed snapshot or failed health check triggers reconnect and immediately marks the device unavailable. The local working tree uses a 10-second health-check interval and a 3-second response deadline. The installed APK may differ. Discrete commands and gestures share one coalescing sender per device with a 180 ms debounce and one in-flight request.

The Android native transport creates a new OkHttp client for each WebSocket stream and uses `cancel()` for local closure. HTTPS uses a separate connection per request and disconnects it after reading the response. Firmware stops HTTPS and mDNS when its Wi-Fi status is not connected, starts them again after reconnection, and enumerates up to four clients for WSS broadcast. These are investigation leads, not proven causes.

Firmware now logs boot/reset reason, Wi-Fi disconnect reason and IP events, server start/stop, and 30-second RSSI/heap samples. Android source now logs stream opens, local cancellation, close code and exception class. The native Android diagnostics require a new APK, which has not been built or installed. JavaScript retry diagnostics have been added locally. Logs contain no Wi-Fi passwords, authorization tokens or private keys. Full TLS session categorisation, request-duration and lifecycle diagnostics remain to be added.

Firmware build passed and the existing reconnect tests passed. Correlated app and serial logs, the planned five/ten-minute baselines, both-device control exercise, lifecycle tests, router outage and real LED tests remain outstanding. No root cause is confirmed and stage 1 is incomplete.

## 2026-12-13 connected-lamp observation

The Pixel was connected over ADB with the staging app foregrounded. COM6 produced firmware diagnostics; the physical light associated with that port was not independently identified. During the observation the user reported Offline or reconnecting while using the controls. Samples reported connected Wi-Fi, a running server, and RSSI between -41 and -50 dBm. One HTTPS server session creation failed and a later TLS read reported -0x0050, defined by the installed mbedTLS headers as `MBEDTLS_ERR_NET_CONN_RESET`. The sampled Android log contained no EuphoriaConnection or ReactNativeJS diagnostics, so the exact time and origin of the reset, affected request or stream, and its relationship to the visible drop remain unconfirmed. The observed minimum heap was historical, not a measurement of free heap at the error. No flash, reset or saved-data erase was performed.

## Follow-up with the same staging release APK

COM6 reported two `mbedtls_ssl_setup` failures with `-0x7F00` while the app was foregrounded. The installed SDK defines this as `MBEDTLS_ERR_SSL_ALLOC_FAILED`. The board still reported connected Wi-Fi and the HTTPS server running. The Android app process produced no matching diagnostic timestamps. The firmware mitigation lowers the TLS socket limit from four to three and reports the largest free heap block. This reduces the number of simultaneous TLS allocations and helps distinguish low contiguous memory from low total heap on later captures.

The LED firmware compiled and the app0-only flash on COM6 passed hash verification. The ESP32 rejoined Wi-Fi and ran HTTPS with its saved data. At 30 and 60 seconds the largest free block was 110,580 bytes and no TLS allocation failures were captured. The Pixel was locked during the post-flash sample, so active control remains unverified. A separate local app fix resyncs missed state revisions over verified HTTPS without closing a healthy WebSocket. All 60 app tests and TypeScript passed. The Pixel still runs the existing staging release.

After the Pixel was unlocked, a 62-second serial capture showed no TLS allocation errors. The app indicated Online at both UI checks, and the displayed brightness changed from 26% to 68%. COM6 remained connected to Wi-Fi and served HTTPS, with a 45,044-byte largest free block in both foreground samples. These are short-run observations on one board.

In the next retest, the current staging APK showed Offline at 14:51:23 and Online at 14:51:27. Android TCP samples showed the previously established connection to port 8443 entering FIN-WAIT-2 at 14:51:22, followed by new connections at 14:51:24. The app stayed foregrounded and its process remained running. COM6 reported connected Wi-Fi and an active HTTPS server before and after the event. This capture did not show a TLS allocation failure, and the APK logged no application-level reason for closing the stream. The mitigation does not resolve all Offline transitions.

COM6 separately logged a TLS read reset (`-0x0050`) at 14:52:11, after the UI sampling had ended. Its socket and UI impact were not identified.
