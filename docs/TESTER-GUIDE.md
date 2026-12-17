# Euphoria tester guide

## Before testing

Use the Android staging APK and matching firmware supplied by the maintainer. Check the [release record](releases/README.md) for the intended APK, OTA group, firmware profile and known issues. If the record lacks a required artifact or the wiring differs, ask before flashing. Historical records do not identify what is installed on your phone.

Keep the APK and firmware filenames and compare the published SHA-256 checksums. On Windows, run `Get-FileHash -Algorithm SHA256 -LiteralPath 'path-to-file'` for each download. Do not install a mismatched file. Never post signing material, passwords, tokens, private keys or unredacted logs.

Test in a controlled location on a trusted Wi-Fi network. This development firmware trusts the first pairing during the physical pairing window and does not enable production flash encryption. Keep other unpaired boards out of pairing mode.

## Install the staging APK

1. Download the staging APK on Android. Open it and, if prompted, allow that source to install apps temporarily. Turn that permission back off afterwards.
2. Confirm the staging package is `com.euphoria.staging`. Production uses `com.euphoria.app` with separate saved data. Use an in-place update where possible. Uninstalling or clearing app storage can remove the phone's saved ownership credentials while the board remains paired.
3. Open Euphoria. Allow Bluetooth or Nearby devices and any required location permission for discovery. Use a local network where the phone can reach the ESP32. Guest isolation and VPNs can interfere with local discovery.
4. Record the app version, Android build number, runtime and update ID where available. Use the release record for missing build metadata and mark anything unknown.

## Apply a staging OTA

Open **Settings > App updates**, check for updates, download the offered update and restart when prompted. Reopen the app and verify the expected change. Record the update ID or group, channel and time. A compatible OTA updates JavaScript and assets only. It cannot add native permissions or flash the ESP32. If no update appears, compare channel and runtime with the release record before reinstalling. See [app updates](APP-UPDATES.md).

## Flash a blank test board

The old GPIO 4 archive is obsolete. Wait for a verified GPIO 14 package matching your board, supply and product. The lamp uses 10 WS2812B GRB LEDs. A strip requires its own profile. Do not use a compile-only fixture. Confirm the strip supply and common ground before connecting LEDs. Do not assume the USB port can power a strip.

For a matching Windows package using the Euphoria flasher:

1. Extract the package. Connect only the intended blank ESP32 with a USB data cable and close serial monitors.
2. Start `Euphoria-Flasher.exe` and select its COM port. If missing, check the cable and USB serial driver.
3. Confirm the target and blank-data check. Stop if saved data is detected. Do not erase an owned board as a troubleshooting shortcut.
4. Type `FLASH` when prompted. Keep power connected through verification. If the flasher cannot connect, hold BOOT while it connects and release when writing begins.
5. Power-cycle after verification. The board creates its own identity. Record the firmware version from device settings, profile, pin, LED count, current limit and image checksum.

## Pair and control a light

1. Choose **Add light** and the matching product. Hold BOOT for three seconds and release. Tap **Find my light** during the two-minute pairing window.
2. Select the matching light, choose a 2.4 GHz network reported by the ESP32 and enter the password in the app. Keep the app open through secure confirmation. If the device reports a different profile, verify the board before continuing.
3. Choose a name and icon. For strips, complete the count check below. Save and verify the correct dashboard card.
4. Test power fades, brightness, colour and white controls. Compare the physical output with the app. Check reconnection after power cycling and make sure controlling one light leaves others unchanged. Report offline transitions with timestamps.
5. Removing a light from the app and factory resetting it have different consequences. Only reset a designated test board with permission.

## Stage B strip checks

Enter the number of addressable LEDs directly or choose **Calculate from length** and enter LEDs per metre and metres. Confirm the total matches the hardware. Fractional totals and out-of-range counts must block saving.

Interrupt Wi-Fi during save, restore it and retry without pairing again. If the app was closed, open **Settings > LED Strips**, select the paired strip and choose **LED count**. An unconfigured strip shows **Finish strip setup**.

At low brightness with a static colour, shrink the count and check that the old tail turns off. Grow it again and check the current colour. Restart and verify the count and control. Test power interruption on a test board and check for the old or new committed count. Factory reset should clear it. Lamp settings should omit LED count.

## Report a problem

Include the phone model, Android version, app and firmware identifiers above, network conditions, test time and time zone, steps, expected and observed results, frequency and whether retrying worked. Identify lights with short non-sensitive labels. Note whether the issue affected the dashboard, physical LEDs or both. Attach redacted screenshots or diagnostic excerpts where useful.
