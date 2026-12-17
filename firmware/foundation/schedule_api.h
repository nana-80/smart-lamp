#pragma once
#include "schedule_rules.h"
#include "state_service.h"
#include <ArduinoJson.h>

namespace euphoria {
class DeviceSettings;
class ScheduleApi {
public:
  bool begin();
  static bool clearStorage();
  int execute(const char* method, const char* id, const char* body, size_t length,
              const DeviceSettings* settings, JsonDocument& response);
  bool tick(StateService& state, uint32_t now, int64_t utc, StateSnapshot& result);
private:
  struct Offset { uint32_t at; int16_t minutes; };
  struct Entry {
    char id[65];
    ScheduleAction on, off;
    uint8_t days, count;
    bool enabled, warm;
    uint32_t validUntil;
    Offset offsets[10];
  };
  static constexpr size_t capacity = 8;
  struct Table { uint32_t version; Entry entries[capacity]; };
  Table table_{1,{}};
  struct Cursor { int64_t last[2]; };
  Cursor cursors_[capacity]{};
  int64_t previousUtc_=0;
  bool ready_=false;
  static bool parse(JsonObjectConst object, Entry& entry);
  static void write(const Entry& entry, JsonDocument& response);
  static bool conflicts(const Entry& a, const Entry& b, bool sameEntry);
};
}
