# ESP32 firmware size investigation

Status: experimental measurements, not release firmware. The currently installed ESP32 framework was built with Bluedroid enabled and NimBLE disabled. Its large precompiled Bluetooth, Wi-Fi and TLS libraries limit the effect of optimising application source alone.

The existing BLE self-test build linked to 1,728,745 bytes, above the default 1,310,720-byte OTA slot. That figure included the full self-test and is not the final application size.

`esp32-sizecheck` is a deliberately nonfunctional, non-flashable linkage fixture that retains the BLE adapter and HTTPS route implementation but omits self-tests. It measured 1,666,161 bytes of application flash and 70,164 bytes of static RAM. It does not include a complete application, real certificate provisioning, mDNS, actual LED driver or all future features, so it is not a release estimate.

`esp32-sizecheck-lto` applies link-time optimisation to the same fixture and measured 1,659,501 bytes of flash and 70,060 bytes of static RAM. The flash saving is 6,660 bytes; the result remains 348,781 bytes larger than the current slot. This is a compile experiment, not an applied release setting or a security test.

The framework's `min_spiffs.csv` partition layout offers two 1,966,080-byte OTA app slots, with 131,072 bytes of SPIFFS instead of 1,441,792. `platformio run -e esp32-sizecheck-dual` exited 0: the 1,666,161-byte fixture fits, leaving 299,919 bytes per slot. NVS and OTA metadata use the same offsets as the default layout, but existing SPIFFS contents and the second application slot would be affected by migration. A build check does not establish a safe upgrade path, prove that full firmware fits, or authorise flashing. No partition table or flash contents were changed by this investigation.

NimBLE is a potential further reduction, but the bundled Arduino framework is precompiled for Bluedroid. A custom framework/ESP-IDF build and provisioning compatibility and security testing would be needed; savings have not been measured. HTTPS, certificate verification and authenticated provisioning must not be removed merely to fit the slot.

An initial LTO link failed because the linker did not receive the LTO flag; the experiment now supplies it explicitly and the rebuild succeeded. A concurrent PlatformIO invocation also interfered with the initial fixture build; subsequent builds ran sequentially and succeeded.
