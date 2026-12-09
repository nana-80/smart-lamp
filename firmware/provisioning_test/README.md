# USB-assisted BLE provisioning test

This is an LED-disabled test image, not release firmware. It accepts a fresh 64-character proof of possession through USB serial, keeps it in memory, and starts the authenticated BLE provisioning service. It prints only status messages, not the proof or Wi-Fi credentials. The image uses the `min_spiffs.csv` dual-OTA-slot test layout. Installing it changes the partition table; existing SPIFFS data and a previous second OTA slot may become inaccessible. Do not use it as a migration procedure.

After installing a compatible native Android test build and connecting the ESP32 by USB, run the helper locally from this directory with Python and pyserial:

```powershell
..\..\.tools\Scripts\python.exe start_test.py COM5
```

For a staging-only no-typing development test, pass `--phone-confirmation` after the port and choose **Connect to test light** in the staging app. This uses a publicly known shared test value: the connection may be encrypted, but neither device identity nor the enrollment is authenticated against an active attacker. Use only on a trusted test network. It is not Bluetooth numeric comparison and must not be used for production or real credentials outside the test environment. Omit the option to use a random one-time setup code instead.

The helper resets the board, generates a random one-time code and displays it **only in the local terminal**. Enter it on the phone; do not paste it into chat or save it. Choose a 2.4 GHz network in the app. A successful result requires the app to report the device's Connected state; receiving credentials alone is not success. The helper reports Wi-Fi connection or disconnection without printing credentials. Restart the helper for a new code after resetting the board. The test firmware refuses to reopen provisioning when Wi-Fi credentials are already provisioned; reset/recovery for an owned production device is not implemented.

No Android phone or Wi-Fi credentials were available during implementation, so successful onboarding, wrong-password handling, cancellation and reconnection have not yet been verified end-to-end. A native build and physical phone test are still required. Secure local control, certificate enrollment and device registration are separate unfinished work.
