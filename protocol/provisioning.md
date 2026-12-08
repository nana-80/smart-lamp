# Secure provisioning design: work in progress

The production device must not accept Wi-Fi credentials until an authenticated, encrypted provisioning session exists. There is no working provisioning transport or local-control authentication in the current foundation. The legacy HTTP setup and shared password are not an acceptable fallback.

## Framework finding

The locally installed Arduino-ESP32 PlatformIO framework includes ESP-IDF 4.4.7. Its `wifi_provisioning/manager.h` exposes Security 0 and Security 1, not Security 2. Espressif documents Security 1 as X25519 and AES-CTR with proof of possession, and Security 2 as SRP6a with AES-GCM. Evaluate upgrading the framework and matching phone client for Security 2 before implementation; do not silently downgrade or use plaintext. A viable native Android client, library compatibility, licences, mobile permissions and flash/partition impact are still unverified.

References: https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/provisioning/provisioning.html and https://docs.espressif.com/projects/esp-idf/en/v5.2/esp32/api-reference/provisioning/wifi_provisioning.html.

## Identity and boundaries

The candidate stable ID is an uppercase hexadecimal representation of a valid device MAC. It survives IP and name changes, but is a persistent identifier that can be tracked; privacy implications and whether to derive a less revealing ID require review. Device type is an explicit enum, never inferred from a name. No production BLE service UUID or mDNS payload has been assigned or advertised yet. Neither ID nor advertised information is proof of device identity.

Each device needs a unique high-entropy provisioning secret or verifier installed through a secure manufacturing process and presented to the owner through a private channel. No universal password, device identifier or MAC may be used as a secret. The client must authenticate the device and the device must validate possession before accepting credentials. Credentials, keys and proofs must never be logged. Pairing, ownership transfer, reset and recovery must be designed together; unauthenticated LAN access must not grant control. TLS identity, key lifecycle, replay protection and an actual threat-model review remain open.

`firmware/provisioning/setup_gate.*` is a sequencing helper only: it tracks explicit phases, deadlines, retries and cancellation. Its boolean/callback inputs are not authentication and must only be driven by a verified secure adapter. It stores no passwords and opens no network interface. It is included only in a self-test image, not connected to BLE or Wi-Fi. Timeouts: authentication 60 s, ready state 120 s, join 30 s; up to four join attempts with 1/2/4 second backoff. These are provisional and must be tested on real phones and routers.

## Storage and reset

Use supported secure storage for app pairing secrets. ESP Wi-Fi credentials need to be recoverable for reconnection, but ordinary NVS alone must not be described as encrypted; flash encryption, NVS encryption, secure boot, debug access and the device's actual eFuse state must be evaluated before promising protection at rest. A factory reset must have clear physical authorisation and erase only the intended ownership and network data; it is not implemented.

## Required validation before approval

Real BLE authenticated onboarding on physical Android; wrong password and retry, timeout, cancel, permissions, reconnect, IP changes, hidden and duplicate SSIDs, unsupported bands, identity collision, factory reset, device removal, local-control authentication and checks that logs contain no secrets. Demonstrate downgrade resistance and malformed/replayed message handling. A web preview or simulated state gate cannot satisfy these checks.

## Discovery and control primitives follow-up

Added an isolated Arduino mDNS advertiser for `_euphoria._tcp.local.`. It validates a 12-character candidate ID and explicit product type, publishes protocol and HTTPS metadata, and refuses to start without Wi-Fi and a caller-reported active secure server. The caller's boolean is not security proof: the service must only be wired to a verified TLS server lifecycle, and must stop on network loss. No code in the current image starts it. Its live advertisement, service metadata, rediscovery and IP-change behaviour have not been tested.

Added `ControlVerifier`, a fail-closed token-digest check using mbedTLS SHA-256 and a constant-time digest comparison. It requires an already trusted TLS connection and an installed per-device verifier; the transport trust flag must come from the server, never from a request. This is not a TLS implementation, server, key-enrolment system, replay defence or complete authenticated-control feature. A 64-character test token exists only in the self-test image; it must never be used as a real credential. No production token is embedded or generated. The gate and verifier must not be interpreted as evidence that BLE onboarding or local control is secure.

No secure BLE provisioning manager, phone client, per-device credential installation, TLS identity or authenticated endpoint has been implemented. The ESP-IDF 4.4.7 toolchain cannot expose the Security 2 API documented for newer IDF; a compatible framework and native phone client must be selected, integrated and tested before real credentials can be sent. Ordinary NVS has not been shown to be encrypted. Legacy insecure paths are not used by the test image, but remain in the copied baseline.
