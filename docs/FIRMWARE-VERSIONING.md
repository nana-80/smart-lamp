# Firmware versions

The device reports its firmware version in device settings. The current source defaults to `0.5.0-dev.2`. Record the binary checksum and LED configuration to identify the exact image.

Use `MAJOR.MINOR.PATCH` for a release and a prerelease suffix such as `0.5.0-dev.1` for test images. Increase the prerelease number before distributing a changed test firmware; use a new release version for the final image. Change the default `EUPHORIA_FIRMWARE_VERSION` in `firmware/foundation/device_settings.cpp`, or explicitly set it in a controlled build. Never reuse a distributed version for different source or build settings.

For each distributed firmware package, record the version, source commit, build environment and flags, LED type, GPIO, count and current limit, and SHA-256 of each flashed image. Record the compatible app APK/runtime and testing status alongside it. A source version alone cannot distinguish custom build flags or prove which binary was flashed. Don't assign a release commit or checksum until the actual package exists.

GPIO 14 is the standard LED data pin for future Euphoria firmware and packages. The existing test flasher package was created for GPIO 4 and is obsolete for that wiring; do not distribute it for the standard setup. Build and verify a new GPIO 14 package before sharing it, recording the actual LED count, type and current limit.
