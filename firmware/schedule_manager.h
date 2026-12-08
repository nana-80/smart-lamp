#pragma once
#include <vector>
#include <map>
#include <Arduino.h>
#include <Preferences.h>
#include "lamp_controller.h"

struct Schedule {
  String id;
  String name;
  String targetType;
  String targetId;
  String timeIn;
  String timeOut;
  bool disableTimeOut = false;
  bool repeatDays[7] = { false, true, true, true, true, true, false };
  uint8_t brightness = 50;
  String color = "#FFD7A6";
  bool active = true;
};

class ScheduleManager {
public:
  ScheduleManager();
  void begin(AsyncWebServer &server);
  void loadFromPrefs();
  void persistToPrefs();
  bool addOrUpdateSchedule(const Schedule &s);
  bool removeSchedule(const String &id);
  Schedule* findScheduleById(const String &id);
  void executeDueSchedules();
  std::vector<Schedule> schedules;
  

private:
  static String generateScheduleId();
  static String convertTo24Hour(const String &input);
  static int parseHHMM(const String &hhmm);
  static bool isNowInRange(int nowMin, int startMin, int endMin, bool disableEnd);
  std::map<String, String> activeScheduleForLamp;
};