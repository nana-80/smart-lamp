# Euphoria test firmware for ESP32

**Outdated package:** Euphoria now standardizes on GPIO 14. This existing Windows package contains GPIO 4 firmware and must not be used for the standard wiring. A GPIO 14 package still needs to be built and verified.

The existing package targets an original ESP32 with 4 MB flash, 10 WS2812B LEDs in GRB order on GPIO 4, and a 500 mA software limit. It has not been verified on every board or wiring arrangement.

1. Unzip the package into a folder on your Windows PC.
2. Connect one ESP32 with a USB data cable and double-click `Euphoria-Flasher.exe`.
3. Choose the ESP32's COM port. If no port appears, install the driver for the board's USB-to-serial chip and reconnect it.
4. The tool checks for blank saved-data and OTA-selection areas. When asked, type `FLASH` to install the firmware. It writes the bootloader, partition table, OTA selection and application, then verifies them.
5. Once complete, power-cycle the board. Hold its BOOT button for 3 seconds and release it, then use the compatible Euphoria staging app to add a lamp. The board creates its own identity automatically.

This tool is for a blank ESP32. If it reports saved data, do not erase it unless you intend to remove the board's existing settings and identity. If the board fails to enter flashing mode, hold BOOT while the tool connects, then release it when flashing starts. Close any serial monitor that has the COM port open.

This is test firmware. The initial pairing trusts the first device encountered during the pairing window, and the test profile stores credentials without production flash encryption. Pair in a controlled environment. The firmware has dual application slots; this package does not install a completed firmware OTA delivery service.

LEDs require a suitable 5 V supply and a common ground with the ESP32. Check wiring and supply capacity for your hardware before connecting them. Avoid powering an LED strip from an undersized USB port.
