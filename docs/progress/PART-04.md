# Part 04: Secure onboarding and discovery

Status: in progress. Commit: none. The ESP32 runs a test-only, LED-disabled image; there is no real provisioning or discovery implementation yet.

Implemented `firmware/provisioning/setup_gate.h` and `.cpp`: a deterministic, bounded setup sequencing helper and MAC-based candidate ID formatter. It does not implement encryption, authentication, BLE, Wi-Fi, mDNS, ownership or local control. It refuses to start when the caller indicates no secure transport, but the caller's assertions are not security evidence. Timeout and backoff values are provisional. Documented the security evaluation and open design decisions in `protocol/provisioning.md`.

Build/upload: `platformio run -e esp32-foundation-selftest -t upload --upload-port COM5` exited 0; image hashes verified. Serial after reset reported 32 checks passed, zero failures, including nine setup/identity checks and existing lighting and NVS checks. The onboarding checks are local state tests using simulated events; no BLE, Wi-Fi credentials, network, mobile app or physical LEDs were exercised. Existing two-boot NVS self-test uses isolated test keys.

The installed framework contains ESP-IDF 4.4.7 and only exposes provisioning Security 0 and 1 in its manager header; Security 2 and a compatible native client require a separately verified framework migration. No plaintext setup fallback was added. The earlier Part 02 vulnerabilities and Part 03 physical integration remain unresolved. Do not claim Part 04 acceptance until secure provisioning and real Android/network tests pass.

## Discovery and control follow-up

Added `firmware/provisioning/mdns_advertiser.*` and `control_verifier.*`. The mDNS code includes identity, product type, protocol version and HTTPS metadata and fails closed if a caller has not reported a secure service. The token verifier rejects unconfigured keys, malformed or incorrect tokens and untrusted transport. Neither component starts a server or proves transport security; both require real integration and security review. No BLE implementation or phone pairing client has been added.

`platformio run -e esp32-foundation-selftest -t upload --upload-port COM5` built and uploaded the final image with verified flash hashes, exit 0. Serial after reset: 37 checks passed, zero failed, including five new verifier and inactive-discovery checks. RAM 24,724/327,680 bytes, flash 373,101/1,310,720 bytes. The checks run offline with test values; no live mDNS advertisement, TLS, BLE handshake, Wi-Fi credentials, network, Android app or LEDs were tested. The test image remains on the board. Part 04 remains in progress and its acceptance criteria are not met.
