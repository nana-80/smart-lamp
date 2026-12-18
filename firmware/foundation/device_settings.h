#pragma once

#include <ArduinoJson.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include <atomic>
#include <freertos/semphr.h>
#include "controller.h"
#if EUPHORIA_STRIP
#include "preferences_strip_count.h"
#include "fastled_sink.h"
#endif

namespace euphoria {
class DeviceSettings {
public:
  explicit DeviceSettings(Controller& controller): controller_(controller) {}
#if EUPHORIA_STRIP
  void attachStrip(FastLedSink& sink) {
    sink_ = &sink;
    sink.configureProduct(isStrip());
    if (stripConfig_.load() && isStrip()) sink.resize(stripConfig_.count());
    if (!isStrip()) sink.resize(EUPHORIA_LED_COUNT);
  }
#endif
  bool begin(const char* stableId);
  bool isStrip() const {
#if EUPHORIA_UNIFIED
    return product_==2;
#elif EUPHORIA_STRIP
    return true;
#else
    return false;
#endif
  }
  uint8_t powerOn() const { return powerOn_; }
  void tick(uint32_t now);
  bool resetting() const { return resetScheduled_; }
  bool requestFactoryReset();
  int execute(const char* method, const char* route, const char* commandId, char* body,
              size_t bodySize, const char* bootId, JsonDocument& response);
private:
  enum class WifiTrial { Idle, Queued, Connecting };
  Controller& controller_;
  uint32_t product_=0;
#if EUPHORIA_STRIP
  FastLedSink* sink_ = nullptr;
  PreferencesStripCount stripStore_;
  StripConfig stripConfig_{stripStore_, {1,EUPHORIA_LED_COUNT}};
#endif
  SemaphoreHandle_t lock_=nullptr;
  uint8_t powerOn_=0;
  uint16_t transitionMs_=650;
  uint32_t trialDeadline_=0, actionAt_=0;
  bool restartScheduled_=false;
  std::atomic<bool> resetScheduled_{false};
  WifiTrial trial_=WifiTrial::Idle;
  wifi_config_t candidate_{};
  char id_[22]={};
  char trialId_[37]={}, committedTrial_[37]={};
  void writeSettings(JsonObject out) const;
  bool resetStorage();
  bool startFactoryReset();
  void clearTrial();
  void rollbackWifi();
};
}
