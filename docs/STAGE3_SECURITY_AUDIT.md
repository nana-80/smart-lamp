# Stage 3 secure code-free setup audit

This records the original audit. For the current transport and factory identity workflow, see [Code-free onboarding](CODE_FREE_ONBOARDING.md).

Status: not implemented; the existing proof-of-possession flow remains in place.

The integrated test firmware uses Espressif Security 1 with a 256-bit setup proof passed over USB. Its local HTTPS certificate is self-signed and created by the device on first enrollment. The Android vault verifies an HMAC with that proof before pinning the self-signed certificate. Neither a BLE advertisement, a MAC address, a self-signed certificate, a physical button press, nor a staging-wide proof authenticates the device as a manufacturer-issued unit.

The requested code-free protocol requires a manufacturer trust anchor in the app and a distinct certified private key provisioned on each device. The current repository provides no manufacturer trust anchor, certificate issuance procedure, factory identity, key protection policy or secure provisioning workflow. The currently configured PlatformIO board is generic esp32dev; it does not prove the attached board's BOOT GPIO or polarity. Do not generate or embed a test CA as a production root, silently accept self-signed identities, or expose Wi-Fi credentials before verification.

Required design constraints:

- The app validates the device certificate chain to the pinned manufacturer root, purpose and device identity, then verifies a signature over a fresh, domain-separated transcript including both peers' ephemeral public keys and nonces. Derive separate authenticated-encryption session keys from the ephemeral shared secret and transcript. Reject invalid signatures, old or duplicate messages, malformed messages and identity changes.
- The device opens provisioning only after a debounced, continuous three-second hold while running and after a release has armed the input; close it after 120 seconds, successful ownership enrollment, cancellation or error. Reject competing sessions and prevent an already-owned device from being silently replaced. The physical window authorizes a nearby attempt, but does not establish which nearby phone is the owner; a competing-client race remains.
- A separate physically authorized factory reset is required for ownership transfer. Preserve existing ownership and control credentials over reboot. Stop advertising and erase ephemeral secrets on every exit path. Tie the existing TLS certificate and control token to the authenticated transcript before storing them in Android's vault.
- Configure BOOT GPIO and active level only after identifying the actual board. Never hold BOOT while resetting or infer a safe pin from the generic build target.
- Keep the existing proof flow in place until the authenticated replacement is implemented and tested on both Android and firmware. Do not flash or claim hardware validation until board, provisioning credentials and user-approved build are available.

Minimum tests: startup held/release-to-arm, bounce, short/long holds, time wraparound, 120-second expiry, success/cancel cleanup, repeated holds, already-owned devices, concurrent connections, malformed certificates and chains, signatures and transcripts, replay, downgrade, unexpected TLS identity, wrong Wi-Fi password, interruption and reboot. Test real hardware separately.
