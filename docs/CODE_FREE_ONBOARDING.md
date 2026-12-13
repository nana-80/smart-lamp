# Code-free onboarding

All Android variants use the same pairing flow. The ESP32 opens a two-minute BLE pairing window after a three-second BOOT hold while it is running. It creates a unique private key, self-signed certificate and control token when none exist. The app accepts the presented certificate on first use after checking the device ID and proof of key possession, then exchanges credentials over an encrypted session. Once the light joins Wi-Fi, the app stores the control certificate and token and pins the certificate for subsequent HTTPS/WSS connections. An owned lamp declines fresh enrollment.

This is **trust on first use**. The first pairing does not prove that the device belongs to Euphoria or to the person pairing: a nearby impersonator could intercept or race the legitimate lamp during the BOOT window and obtain the Wi-Fi credentials sent in that session. Pair in a controlled environment. Manufacturer signing, physical confirmation of identity and stronger production provisioning are deferred. Private key protection on the ESP32 depends on the device's flash and NVS encryption configuration; the current hardware test profile explicitly allows unencrypted storage and must not be treated as production-hardened.

Android development, staging and production builds no longer require manufacturer root assets or per-board signing. The same compatible APK can pair multiple lamps. Existing installations need a matching new APK and firmware: a JavaScript OTA cannot change the native Android handshake. The certificate is created automatically by firmware; users do not need to run a separate identity provisioning script. A previously provisioned manufacturer identity is not used by the new pairing flow.

## Hardware acceptance

Verify BOOT-window discovery, first pairing and Wi-Fi setup, control over verified HTTPS/WSS, reconnection, reboot, ownership retention, reset, pairing multiple devices and the lost-confirmation recovery path on actual devices. The firmware requires its supported flash layout, sufficient application partition space, and the verified LED wiring configuration. Release hardware also requires a deliberate secure-storage and firmware update policy before distribution beyond testing.

## Deferred manufacturer signing

The previous signed-identity issuer and provisioning tools are retained for possible future work. They are not part of the current app or firmware pairing flow. Do not include a manufacturer private signing key in a public repository, firmware image, APK or tester download.
