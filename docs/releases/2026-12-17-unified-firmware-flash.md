# Unified firmware test flash

- Flashed 2026-12-17, firmware `0.5.0-dev.3`, profile `esp32-secure-unified-test`.
- Source is the dirty working tree based on `43749ab5ee2fdd1cc513d268ad0f08332ab28ae4`. Local unified host tests and compile passed. Physical pairing, Rooms and LED acceptance remain pending.
- GPIO 14, WS2812B GRB, capacity ten LEDs, configured software limit 500 mA, wiring verification flag enabled.
- Application SHA-256 `b84fe966fe930b8edc1af65ff5db9ba67b038f7702d04bb2eae60987cfbc53de`.
- COM5, ESP32-D0WD-V3, MAC `d8:bf:c0:9a:e3:78`. Active app0 at `0x10000`, capacity `0x1e0000`. Write hash verified by esptool. Reboot reached Wi-Fi and HTTPS ready. Existing ownership and Wi-Fi retained.
- COM7, ESP32-D0WD-V3, MAC `d8:bf:c0:98:a9:f8`. Same verified active app0 layout. Write hash verified by esptool. Reboot reached HOLD_BOOT_TO_PAIR.
- Only application partitions were written. Bootloader, partition table, OTA selection, device identity and saved settings were retained.
- Compatible app source is staging 3.2.0, runtime 3.0.3, temporary EAS build `dff43d7d-3fa2-42ea-bccf-2430e7da8fe7`. APK completion and installation verification were not checked during flashing.
