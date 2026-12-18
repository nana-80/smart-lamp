# Unified lamp and strip test firmware

The `esp32-secure-unified-test` profile compiles both product behaviours into one image. Separate lamp and strip profiles remain available as backups.

During pairing the app sends the selected product through authenticated PUT `/v1/device/settings` with `productType` set to `lamp` or `strip`, then verifies GET `/v1/device`. The firmware advertises `product-select-v1`, persists the mode in `euph-settings/product-v1` and accepts repeated identical setup requests. A conflicting selection requires factory reset. Strip selection continues into the existing count editor. Product selection uses the current Android settings route and requires updated app JavaScript and firmware.

GPIO 14, WS2812B GRB, ten LEDs maximum and a 500 mA software current limit were used for local compilation. Lamp mode uses the compiled ten LEDs. Strip mode remains dark until count confirmation and supports counts within the compiled capacity. A different physical capacity requires a suitably configured image.

Existing saved strip count identifies a migrated strip. Other existing images start with lamp behaviour until product selection is saved. Factory reset clears the selected mode and strip count through the existing settings reset. Effect support follows the runtime mode, and mDNS refreshes when the mode changes.

The focused host integration test covers lamp and strip selection, idempotent retries, persisted mode, product-specific effects, LED count and reset. Physical acceptance remains pending. Flashing is paused at the owner's request.

The requested staging APK upload completed but EAS rejected build submission because the Expo account exhausted its monthly free Android build allowance. No cloud build was queued. This upload preceded unified firmware integration and must be resubmitted with the updated source when builds are available.
