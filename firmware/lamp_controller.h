#ifndef LAMP_CONTROLLER_H
#define LAMP_CONTROLLER_H

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <vector>
#include "device_manager.h"   
#include "json_utils.h"

struct Lamp {
  String id;
  String name;
  String color;
  int brightness;
  bool isOn;
  String scene;
  String room;
};

class LampControl {
public:
  static std::vector<Lamp> lamps;
  static void begin();
  static void handleColorChange(); 
  static Lamp findLampById(const String &id);
  static void applyLampState(Lamp &lamp, bool fromSchedule); 
  static void applyAction(const String &lampId, const String &action);
  static void registerEndpoints(AsyncWebServer &server);
  static void syncFromDevices(const std::vector<Device>& devices);
  
};

extern AsyncWebServer server;

#endif