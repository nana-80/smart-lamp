#ifndef DEVICE_MANAGEMENT_H
#define DEVICE_MANAGEMENT_H

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <vector>

struct DeviceSettings {
  String id;
  String name;
  String type;
  String status;
};

class DeviceManagement {
public:
  static std::vector<DeviceSettings> devices;

  static void begin();
  static void saveDevices();
  static void loadDevices();
  static void registerEndpoints(AsyncWebServer &server);
};

extern AsyncWebServer server;

#endif
