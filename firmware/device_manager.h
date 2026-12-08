#ifndef DEVICE_MANAGER_H
#define DEVICE_MANAGER_H

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <ArduinoJson.h>
#include <vector>

// ==============================
// 💡 Device structure (made global)
// ==============================
struct Device {
  String id;
  String name;
  String ip;
  String roomId; // empty if unassigned
};

// ==============================
// ⚙️ Device Manager Class
// ==============================
class DeviceManager {
public:
  DeviceManager();
  void begin(AsyncWebServer &server); // registers endpoints and loads devices

  // programmatic helpers
  bool addOrUpdateDevice(const String &id, const String &name, const String &ip);
  bool removeDevice(const String &id);
  bool renameDevice(const String &id, const String &name);
  bool linkDeviceToRoom(const String &id, const String &roomId);
  bool unlinkDevice(const String &id);

  // queries
  bool listDevices(JsonArray &outArray);
  bool getDevice(const String &id, JsonObject &outObj);
  const std::vector<Device>& getAllDevices() const;

private:
  static const char *PREF_NS;
  static const char *PREF_KEY;

  std::vector<Device> devices;

  void loadFromPrefs();
  void persistToPrefs();
  int findIndexById(const String &id);
};

#endif // DEVICE_MANAGER_H
