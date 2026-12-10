# Code-free onboarding

The staging firmware opens a two-minute BLE pairing window after a three-second BOOT hold while it is running. Android verifies the lamp's manufacturer certificate against the root and pin bundled into the signed APK and authenticates a fresh ephemeral exchange before sending Wi-Fi credentials. The ESP32 returns its local control certificate and token over the encrypted session after joining Wi-Fi. Android saves those credentials in its vault before asking the lamp to commit ownership. An owned lamp declines fresh enrollment. Physical access opens a window in which a nearby client could race the intended phone, so perform enrollment where you control Bluetooth proximity.

## Prepare a test unit

1. On a protected factory workstation, use an authorized P-256 issuer certificate and key. Match the device ID to the board's Wi-Fi STA MAC using 12 lowercase hexadecimal digits without separators.
2. Run `python tools/identity/prepare_factory_identity.py --device-id ID --issuer-cert CA.pem --issuer-key CA.key --nvs-generator PATH --nvs-size SIZE --out PRIVATE_DIRECTORY --development-plaintext` for an isolated development board, or pass `--nvs-key PATH` instead for an encrypted image. Use the actual NVS partition size. The encrypted image requires the matching per-device NVS keys and an appropriately configured ESP32 target. The output directory must be new and protected. The tool creates a new device key and a complete initial NVS image for an unprovisioned board. Writing that image to an existing unit would replace its current NVS contents.
3. Copy only the two public files from the output's `android-assets` directory to `apps/mobile/android/app/src/main/assets/` in the authorized build workspace. Keep the issuer key, per-device key and NVS artifacts in protected storage. The Android bridge fails closed if either trust asset is absent.
4. Install the new firmware and a compatible staging APK when hardware testing resumes. Load the factory NVS image into the intended fresh unit using the actual partition table. Production firmware and factory procedures need flash/NVS encryption enabled and verified before deploying device keys.

Reference for the production image format and encryption options. [Espressif NVS Partition Generator](https://docs.espressif.com/projects/esp-idf/en/v4.4.8/esp32/api-reference/storage/nvs_partition_gen.html)

## Acceptance runs

Validate verified discovery, cancellation, wrong credentials, expiry, reboot, ownership retention, competing phones, and HTTPS/WSS with the enrolled certificate. Include power loss and loss of the last BLE acknowledgement. At present, an interruption after the ESP32 commits but before the app registers the light can leave the credentials in the app vault without a visible device entry. Recovery of that case still needs an app-side flow. Verify the actual firmware image fits the planned partition and the native app compiles with its configured Gradle dependencies before attempting hardware acceptance.
