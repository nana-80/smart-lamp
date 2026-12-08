# ESP32 production secure storage preparation

## Purpose and current device

The lamp must keep its TLS private key, control token and Wi-Fi credentials confidential at rest. The Android application stores its paired identity separately using Android Keystore; that does not protect the ESP32's flash.

The ESP32 tested on COM5 reported `FLASH_CRYPT_CNT: 0` and `ABS_DONE_1: False` during a read-only eFuse status check. Flash encryption and secure boot are therefore not enabled on that board. Its current identity and Wi-Fi configuration, if any, must be treated as development data and must not be used as production credentials.

## Candidate layout and configuration

`firmware/production_storage_check` contains a **build-only fixture**, not lamp firmware or a release image. It links the existing device-identity adapter into a matching Arduino and ESP-IDF 4.4.7 build. Its ESP-IDF configuration requests flash encryption in release mode and NVS encryption. The candidate 4 MiB layout preserves the current two 1,966,080-byte OTA slots and default NVS and OTA metadata offsets. It adds an encrypted 4 KiB NVS key partition at `0x3d0000`, reduces the filesystem to 126,976 bytes, and has no core dump partition. `check_layout.py` verifies alignment, overlap, slot sizes and the key-partition flag.

ESP-IDF NVS encryption uses a separate pair of NVS keys stored in the encrypted key partition. The default NVS partition must be initialised with NVS encryption enabled; marking the NVS data partition itself as flash-encrypted is not equivalent. The production identity code refuses to use storage unless the firmware's NVS encryption configuration and the hardware flash-encryption state are both enabled. The existing USB test image deliberately bypasses this guard and is not a production image.

## Preparation checks

The candidate built successfully with PlatformIO `espressif32@6.10.0`, Arduino 2.0.17 and ESP-IDF 4.4.7. The generated SDK configuration confirmed `CONFIG_NVS_ENCRYPTION=y`, `CONFIG_SECURE_FLASH_ENC_ENABLED=y`, release-mode flash encryption, 4 MiB flash and no persistent core dump. The linked ELF contains both the real `DeviceIdentity::load()` implementation and the NVS encrypted-initialisation/key-generation routines. The candidate application used 209,261 bytes, but this fixture excludes the lamp's networking and LED features and is not a production size estimate.

The generated binary partition table was decoded and checked: it contains the encrypted NVS key partition and both equal OTA slots. `check_layout.py` passed, as did `test_build_safety.py`, which exercises the upload/erase rejection script with simulated PlatformIO targets. No upload command was run. These are build and host checks, not a hardware test of encrypted storage or recovery.

## Release gates

The fixture must not be flashed: its bootloader configuration can irreversibly burn eFuses on boot, and its build script rejects PlatformIO upload and erase targets. This does not prevent a separate flashing tool from writing its outputs. A production image must integrate the actual Arduino application, BLE provisioning, HTTPS/WSS server and lighting driver against an ESP-IDF build with the required NVS settings. The currently installed precompiled Arduino framework was built without flash encryption and is not made secure by adding application compiler flags.

Before provisioning a production device, complete and review all of the following:

1. Define and test a migration and factory-reset policy. Existing plaintext NVS cannot simply be treated as an encrypted NVS partition. Preserve or explicitly discard user data under an approved procedure, then re-enrol clients and rotate any development credentials.
2. Implement and test authenticated, signed firmware OTA, rollback and recovery on representative hardware, including interruption and insufficient-space cases. Flash encryption release mode changes later USB recovery options; do not enable it before the recovery path is proven.
3. Decide and validate secure boot, signing-key custody, update verification and per-device ownership/setup-code lifecycle. Secure boot is not enabled by this fixture.
4. Build the real application with matching ESP-IDF security configuration, verify the bootloader, partition binary, image size, compiled NVS configuration and absence of the development bypass, and run tests on a sacrificial board.
5. Prepare a specific per-device provisioning plan and obtain approval for irreversible eFuse changes. Never print, export to logs, commit or reuse device keys or setup secrets.
6. Test restart, power failure during first boot, NVS corruption, re-pairing, confidentiality of flash readout and both OTA slots. Record only non-secret evidence.

No eFuses, partition tables, stored credentials or flash contents were changed while preparing this fixture.

References: [ESP-IDF 4.4 NVS encryption](https://docs.espressif.com/projects/esp-idf/en/v4.4.7/esp32/api-reference/storage/nvs_flash.html) and [ESP32 flash encryption](https://docs.espressif.com/projects/esp-idf/en/v4.4/esp32/security/flash-encryption.html).
