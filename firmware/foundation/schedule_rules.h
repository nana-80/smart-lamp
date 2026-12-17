#pragma once
#include <stdint.h>

namespace euphoria {
struct ScheduleAction {
  int16_t minute; // -1 disables the action
  uint16_t fadeSeconds;
};
struct ScheduleWindow {
  int32_t start;
  int32_t end;
};
constexpr int32_t scheduleDay = 86400;
constexpr int32_t scheduleWeek = 7 * scheduleDay;

inline ScheduleWindow scheduleWindow(int day, ScheduleAction action, bool on, bool overnight) {
  const int32_t time = (day + (!on && overnight ? 1 : 0)) * scheduleDay + action.minute * 60;
  return on ? ScheduleWindow{time, time + action.fadeSeconds} :
    ScheduleWindow{time - action.fadeSeconds, time};
}
inline bool scheduleOverlap(ScheduleWindow a, ScheduleWindow b) {
  for (int32_t shift = -scheduleWeek; shift <= scheduleWeek; shift += scheduleWeek) {
    const int32_t start = b.start + shift, end = b.end + shift;
    if (a.start < end && start < a.end) return true;
  }
  return false;
}
}
