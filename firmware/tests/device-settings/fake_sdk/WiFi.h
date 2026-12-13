#pragma once
#include <cstdint>
#include <string>

inline uint32_t clockMs=0;
inline unsigned reboots=0;
inline std::string connectedSsid;
inline uint32_t millis() { return clockMs; }

constexpr int WL_CONNECTED=3;
struct TestWifi {
  int status() const { return connectedSsid.empty()?0:WL_CONNECTED; }
  std::string SSID() const { return connectedSsid; }
  struct Address { std::string toString() const { return "192.0.2.2"; } };
  Address localIP() const { return {}; }
  bool disconnect(bool, bool) { connectedSsid.clear(); return true; }
};
struct TestEsp {
  const char* getChipModel() const { return "ESP32"; }
  void restart() { ++reboots; }
};
inline TestWifi WiFi;
inline TestEsp ESP;
