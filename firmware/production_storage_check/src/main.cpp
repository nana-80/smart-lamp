// Build-only configuration fixture. Never flash to a device.
#include "sdkconfig.h"
#include "esp_flash_encrypt.h"
#include "esp_partition.h"
#include "nvs_flash.h"
#include <Arduino.h>
#include <Preferences.h>
#include "../../provisioning/device_identity.h"

#if !defined(CONFIG_NVS_ENCRYPTION) || !CONFIG_NVS_ENCRYPTION
#error "NVS encryption must be enabled in the ESP-IDF build"
#endif
#if !defined(CONFIG_SECURE_FLASH_ENC_ENABLED) || !CONFIG_SECURE_FLASH_ENC_ENABLED
#error "Flash encryption must be enabled in the ESP-IDF build"
#endif
#if !defined(CONFIG_SECURE_FLASH_ENCRYPTION_MODE_RELEASE) || !CONFIG_SECURE_FLASH_ENCRYPTION_MODE_RELEASE
#error "The candidate must configure flash encryption release mode"
#endif
#if defined(EUPHORIA_ALLOW_UNENCRYPTED_TEST_STORAGE) && EUPHORIA_ALLOW_UNENCRYPTED_TEST_STORAGE
#error "The unencrypted storage test bypass is forbidden in the candidate"
#endif
extern "C" void app_main(void) {
  // Retain the real identity adapter in the link. No identity is generated here.
  if (!esp_flash_encryption_enabled()) return;
  const esp_partition_t *keys = esp_partition_find_first(ESP_PARTITION_TYPE_DATA,
      ESP_PARTITION_SUBTYPE_DATA_NVS_KEYS, nullptr);
  if (!keys || !keys->encrypted) return;
  initArduino();
  static euphoria::DeviceIdentity identity;
  (void)identity.load();
}
