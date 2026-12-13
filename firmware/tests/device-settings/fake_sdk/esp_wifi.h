#pragma once
#include <cstdint>

constexpr int ESP_OK=0, WIFI_IF_STA=0, WIFI_AUTH_OPEN=0, WIFI_AUTH_WPA2_PSK=3;
enum wifi_storage_t { WIFI_STORAGE_FLASH, WIFI_STORAGE_RAM };
struct wifi_config_t {
  struct {
    uint8_t ssid[32], password[64];
    struct { bool capable; } pmf_cfg;
    struct { int authmode; } threshold;
  } sta;
};
inline wifi_storage_t storage=WIFI_STORAGE_FLASH;
inline wifi_config_t runningWifi{}, savedWifi{};
inline bool rejectConnect=false, rejectFlashWrite=false;

inline int esp_wifi_set_storage(wifi_storage_t target) { storage=target; return ESP_OK; }
inline int esp_wifi_set_config(int, const wifi_config_t* config) {
  if(storage==WIFI_STORAGE_FLASH && rejectFlashWrite) return -1;
  runningWifi=*config;
  if(storage==WIFI_STORAGE_FLASH) savedWifi=*config;
  return ESP_OK;
}
inline int esp_wifi_connect() { return rejectConnect?-1:ESP_OK; }
