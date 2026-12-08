#ifndef ROOM_MANAGER_H
#define ROOM_MANAGER_H

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <vector>

struct Room {
  String name;
  String icon;
  std::vector<String> lampIds;
};

class RoomManager {
public:
  static std::vector<Room> rooms;

  static void begin();
  static void saveRooms();
  static void loadRooms();
  static void applyActionToRoom(const String &roomName, const String &action);
  static void registerEndpoints(AsyncWebServer &server);
};

extern AsyncWebServer server;

#endif
