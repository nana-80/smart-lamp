#include "schedule_api.h"
#include "device_settings.h"
#include <Preferences.h>
#include <string.h>
#include <time.h>

namespace euphoria {
namespace {
constexpr char storage[]="euph-schedules";
constexpr uint32_t earliestUtc=1704067200;
SemaphoreHandle_t storageLock=nullptr;
struct Lock {
  Lock() { xSemaphoreTake(storageLock,portMAX_DELAY); }
  ~Lock() { xSemaphoreGive(storageLock); }
};
bool initLock() {
  if (!storageLock) storageLock=xSemaphoreCreateMutex();
  return storageLock!=nullptr;
}
bool validId(const char* id) {
  const size_t length=strnlen(id,65);
  return length && length<=64 && strspn(id,"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-")==length;
}
bool readAction(JsonObjectConst object, ScheduleAction& action) {
  if (object.size()!=2 || !object["minute"].is<int>() || !object["fadeSeconds"].is<int>()) return false;
  const int minute=object["minute"], fade=object["fadeSeconds"];
  if (minute<-1 || minute>=1440 || (minute==-1 && fade!=0)) return false;
  switch (fade) {
    case 0: case 30: case 60: case 300: case 600: case 900: case 1200: case 1800: case 3600: break;
    default: return false;
  }
  action={int16_t(minute),uint16_t(fade)};
  return true;
}
}

bool ScheduleApi::begin() {
  if (!initLock()) return false;
  Lock lock;
  Preferences nvs;
  if (!nvs.begin(storage,false)) return false;
  ready_=!nvs.isKey("table") ||
    (nvs.getBytesLength("table")==sizeof(table_) && nvs.getBytes("table",&table_,sizeof(table_))==sizeof(table_) && table_.version==1);
  return ready_;
}

bool ScheduleApi::clearStorage() {
  if (!initLock()) return false;
  Lock lock;
  Preferences nvs;
  return nvs.begin(storage,false) && nvs.clear();
}

bool ScheduleApi::parse(JsonObjectConst object, Entry& entry) {
  if (object.size()!=7 || !object["enabled"].is<bool>() || !object["warm"].is<bool>() ||
      !object["days"].is<uint8_t>() || !object["validUntil"].is<uint32_t>() ||
      !readAction(object["on"],entry.on) || !readAction(object["off"],entry.off) ||
      (entry.on.minute<0 && entry.off.minute<0) || entry.on.minute==entry.off.minute) return false;
  entry.days=object["days"];
  entry.enabled=object["enabled"];
  entry.warm=object["warm"];
  entry.validUntil=object["validUntil"];
  if (!entry.days || entry.days>127) return false;
  const auto offsets=object["offsets"].as<JsonArrayConst>();
  if (!offsets.size() || offsets.size()>10) return false;
  uint32_t prior=earliestUtc-1;
  for (auto value:offsets) {
    const auto pair=value.as<JsonArrayConst>();
    if (pair.size()!=2 || !pair[0].is<uint32_t>() || !pair[1].is<int>()) return false;
    const uint32_t at=pair[0];
    const int minutes=pair[1];
    if (at<=prior || at>=entry.validUntil || minutes<-720 || minutes>840) return false;
    entry.offsets[entry.count++]={at,int16_t(minutes)};
    prior=at;
  }
  return true;
}

void ScheduleApi::write(const Entry& entry, JsonDocument& response) {
  response["enabled"]=entry.enabled;
  response["warm"]=entry.warm;
  response["days"]=entry.days;
  response["validUntil"]=entry.validUntil;
  auto offsets=response.createNestedArray("offsets");
  for (size_t i=0;i<entry.count;++i) {
    auto pair=offsets.createNestedArray();
    pair.add(entry.offsets[i].at);
    pair.add(entry.offsets[i].minutes);
  }
  for (bool on:{true,false}) {
    auto action=response.createNestedObject(on?"on":"off");
    const auto value=on?entry.on:entry.off;
    action["minute"]=value.minute;
    action["fadeSeconds"]=value.fadeSeconds;
  }
}

bool ScheduleApi::conflicts(const Entry& a,const Entry& b,bool sameEntry) {
  if (!a.enabled || !b.enabled) return false;
  for (int first=0;first<14;++first) {
    const bool onA=first%2==0;
    const auto x=onA?a.on:a.off;
    if (x.minute<0 || !(a.days & (1<<(first/2)))) continue;
    const auto windowA=scheduleWindow(first/2,x,onA,a.on.minute>=0 && a.off.minute<a.on.minute);
    for (int second=sameEntry?first+1:0;second<14;++second) {
      const bool onB=second%2==0;
      const auto y=onB?b.on:b.off;
      if (y.minute<0 || !(b.days & (1<<(second/2)))) continue;
      const auto windowB=scheduleWindow(second/2,y,onB,b.on.minute>=0 && b.off.minute<b.on.minute);
      const auto timeA=(onA?windowA.start:windowA.end)+scheduleWeek;
      const auto timeB=(onB?windowB.start:windowB.end)+scheduleWeek;
      if (timeA%scheduleWeek==timeB%scheduleWeek || scheduleOverlap(windowA,windowB)) return true;
    }
  }
  return false;
}

int ScheduleApi::execute(const char* method,const char* id,const char* body,size_t length,
                         const DeviceSettings* settings,JsonDocument& response) {
  if (!ready_) return 503;
  if (!validId(id)) return 400;
  Lock lock;
  if (settings && settings->resetting()) return 503;
  if (!strcmp(id,"__inventory")) {
    if (strcmp(method,"GET")) return 400;
    const auto now=time(nullptr);
    response["utc"]=now>=earliestUtc?uint32_t(now):0;
    auto entries=response.createNestedArray("entries");
    for (const auto& entry:table_.entries) {
      if (!entry.id[0]) continue;
      auto item=entries.createNestedObject();
      item["id"]=entry.id;
      item["enabled"]=entry.enabled;
      item["days"]=entry.days;
      for (bool on:{true,false}) {
        auto action=item.createNestedObject(on?"on":"off");
        const auto value=on?entry.on:entry.off;
        action["minute"]=value.minute;
        action["fadeSeconds"]=value.fadeSeconds;
      }
    }
    return 200;
  }
  size_t found=capacity, freeSlot=capacity;
  for (size_t i=0;i<capacity;++i) {
    if (!strcmp(table_.entries[i].id,id)) found=i;
    if (!table_.entries[i].id[0] && freeSlot==capacity) freeSlot=i;
  }
  if (!strcmp(method,"GET")) {
    if (found==capacity) return 404;
    write(table_.entries[found],response);
    return 200;
  }
  Entry entry{};
  if (!strcmp(method,"PUT")) {
    StaticJsonDocument<1024> input;
    if (!length || deserializeJson(input,body,length) || !parse(input.as<JsonObjectConst>(),entry)) return 400;
    if (conflicts(entry,entry,true)) return 409;
    for (size_t i=0;i<capacity;++i)
      if (i!=found && table_.entries[i].id[0] && conflicts(entry,table_.entries[i],false)) return 409;
    if (found==capacity) found=freeSlot;
    if (found==capacity) return 409;
    strcpy(entry.id,id);
  } else if (length) return 400;
  else if (found==capacity) return 204; // Idempotent delete.

  Entry before=table_.entries[found];
  if (memcmp(&entry,&before,sizeof(entry))!=0) {
    table_.entries[found]=entry;
    Preferences nvs;
    if (!nvs.begin(storage,false) || nvs.putBytes("table",&table_,sizeof(table_))!=sizeof(table_)) {
      table_.entries[found]=before;
      return 503;
    }
    if (!entry.id[0] || strcmp(before.id,entry.id)) cursors_[found]={};
  }
  if (!entry.id[0]) return 204;
  write(entry,response);
  return 200;
}

bool ScheduleApi::tick(StateService& state,uint32_t now,int64_t utc,StateSnapshot& result) {
  if (!ready_ || utc==previousUtc_) return false;
  const int64_t previous=previousUtc_;
  previousUtc_=utc;
  if (utc<earliestUtc || utc<previous || utc-previous>5) return false;
  bool changed=false;
  for (size_t i=0;i<capacity;++i) {
    const auto& entry=table_.entries[i];
    if (!entry.id[0] || !entry.enabled || utc<entry.offsets[0].at || utc>=entry.validUntil) continue;
    for (bool on:{true,false}) {
      const auto action=on?entry.on:entry.off;
      if (action.minute<0) continue;
      // Fade-out starts before its configured finish, potentially on the previous day.
      const auto finish=utc+(!on?action.fadeSeconds:0);
      if (finish>=entry.validUntil) continue;
      int offset=entry.offsets[0].minutes;
      for (size_t j=1;j<entry.count && finish>=entry.offsets[j].at;++j) offset=entry.offsets[j].minutes;
      const auto wall=finish+offset*60;
      const auto remainder=wall%scheduleDay-action.minute*60;
      if (remainder<0 || remainder>=utc-previous) continue;
      const auto day=wall/scheduleDay-(!on && entry.on.minute>=0 && entry.off.minute<entry.on.minute ? 1 : 0);
      if (!(entry.days&(1<<((day+3)%7)))) continue;
      auto& last=cursors_[i].last[on?0:1];
      if (day<=last) continue;
      last=day;
      changed=state.applySchedule(on,entry.warm,now,uint32_t(action.fadeSeconds)*1000,result) || changed;
    }
  }
  return changed;
}
}
