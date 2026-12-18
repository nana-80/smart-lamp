#include "device_settings.h"
#include "schedule_api.h"
#include <Preferences.h>
#include <algorithm>
#include <array>
#include <cassert>
#include <cstring>
#include <iostream>
#include <string>

using namespace euphoria;

namespace {
constexpr auto target="123456abcdef";
constexpr auto command="550e8400-e29b-41d4-a716-446655440000";
constexpr auto otherCommand="550e8400-e29b-41d4-a716-446655440001";

class MemoryState final : public StateStore {
public:
  bool read(uint8_t*,size_t,size_t&) override { return false; }
  bool write(const uint8_t* data,size_t size) override {
    if(failWrite) return false;
    State state;
    assert(decodeState(data,size,state));
    lastPower=state.power;
    ++writes;
    return true;
  }
  bool failWrite=false, lastPower=false;
  unsigned writes=0;
};

class NullSink final : public LedSink {
public:
  void write(OutputRgb) override {}
};

void scheduleSurvivesRestartAndRunsOvernight() {
  MemoryState store;
  NullSink leds;
  Controller controller(store,leds);
  StateService state(controller);
  DeviceSettings settings(controller);
  assert(settings.begin(target));
  assert(ScheduleApi::clearStorage());
  ScheduleApi schedule;
  assert(schedule.begin());
  StaticJsonDocument<1024> response;
  constexpr char definition[]=R"({"enabled":true,"warm":true,"days":1,"on":{"minute":1439,"fadeSeconds":30},"off":{"minute":1,"fadeSeconds":30},"validUntil":1800000000,"offsets":[[1704067200,0]]})";
  assert(schedule.execute("PUT","overnight",definition,strlen(definition),&settings,response)==200);
  response.clear();
  assert(schedule.execute("PUT","overlap",definition,strlen(definition),&settings,response)==409);
  ScheduleApi rebooted;
  assert(rebooted.begin());
  assert(rebooted.execute("GET","overnight",nullptr,0,&settings,response)==200);
  assert(response["off"]["fadeSeconds"]==30);
  response.clear();
  DynamicJsonDocument inventory(4096);
  assert(rebooted.execute("GET","__inventory",nullptr,0,&settings,inventory)==200);
  assert(inventory["entries"].size()==1);
  assert(inventory["entries"][0]["id"]=="overnight");
  assert(inventory["entries"][0]["off"]["fadeSeconds"]==30);
  assert(rebooted.execute("DELETE","__inventory",nullptr,0,&settings,response)==400);
  constexpr int64_t tuesday=1704153600;
  StateSnapshot snapshot;
  assert(!rebooted.tick(state,0,tuesday-61,snapshot));
  assert(rebooted.tick(state,1000,tuesday-60,snapshot) && snapshot.state.power);
  assert(!rebooted.tick(state,90000,tuesday+29,snapshot));
  assert(rebooted.tick(state,91000,tuesday+30,snapshot) && !snapshot.state.power);
  assert(!rebooted.tick(state,92000,tuesday+30,snapshot));
  assert(settings.requestFactoryReset());
  ScheduleApi erased;
  assert(erased.begin());
  assert(erased.execute("GET","overnight",nullptr,0,nullptr,response)==404);
}

void staleGuardCannotOverwriteLaterState() {
  MemoryState store;
  NullSink leds;
  Controller controller(store,leds);
  StateService state(controller);
  StateSnapshot snapshot;
  StateCommand older{}, newer{};
  strcpy(older.id,command);
  strcpy(newer.id,otherCommand);
  strcpy(older.expectedBoot,"boot-one");
  strcpy(newer.expectedBoot,"boot-one");
  older.fields=newer.fields=SetBrightness;
  older.brightness=22;
  newer.brightness=77;
  assert(state.apply(newer,10,snapshot,"boot-one")==CommandResult::Applied);
  assert(state.apply(older,20,snapshot,"boot-one")==CommandResult::StaleState);
  assert(state.snapshot().state.brightness==77);
  assert(state.apply(newer,30,snapshot,"boot-one")==CommandResult::Duplicate);
  older.expectedRevision=state.snapshot().revision;
  assert(state.apply(older,40,snapshot,"boot-two")==CommandResult::StaleState);
  assert(state.apply(older,50,snapshot,"boot-one")==CommandResult::Applied);
  assert(snapshot.state.brightness==22);
}

class DurableState final : public StateStore {
public:
  bool read(uint8_t* out,size_t capacity,size_t& length) override {
    if (!present || capacity<bytes.size()) return false;
    length=bytes.size();
    memcpy(out,bytes.data(),length);
    return true;
  }
  bool write(const uint8_t* in,size_t length) override {
    if (length!=bytes.size()) return false;
    memcpy(bytes.data(),in,length);
    present=true;
    ++writes;
    return true;
  }
  unsigned writes=0;
private:
  bool present=false;
  std::array<uint8_t,RECORD_SIZE> bytes={};
};

void effectSurvivesCommittedPowerLoss() {
  DurableState flash;
  NullSink leds;
  Controller running(flash,leds);
#if EUPHORIA_STRIP
  const Effect selected=Effect::Meteor;
#else
  const Effect selected=Effect::Sunset;
#endif
  const State on={true,66,66,{255,100,30},selected,4300};
  assert(running.applyCommand(on,100));
  assert(running.tick(2099) && flash.writes==0);
  assert(running.tick(2100) && flash.writes==1);
  assert(running.tick(6000) && flash.writes==1);

  Controller restored(flash,leds);
  assert(restored.load(0,2));
  assert(restored.state().power && restored.state().effect==selected);
  assert(restored.state().brightness==66 && restored.state().periodMs==4300);
  Controller forcedOff(flash,leds);
  assert(forcedOff.load(0,0));
  assert(!forcedOff.state().power && forcedOff.state().effect==selected);
}

struct Fixture {
  MemoryState memory;
  NullSink sink;
  Controller controller{memory,sink};
  DeviceSettings settings{controller};
  StaticJsonDocument<1024> response;

  Fixture() {
    flash.clear();
    failedErase.clear();
    clockMs=reboots=0;
    storage=WIFI_STORAGE_FLASH;
    rejectConnect=rejectFlashWrite=false;
    savedWifi=runningWifi={};
    memcpy(savedWifi.sta.ssid,"Original",8);
    runningWifi=savedWifi;
    connectedSsid="Original";
    flash["euphoria"]["state-v1"]=1;
    flash["euphoria"]["scenes-v1"]=1;
    flash["euph-owner"]["owned"]=1;
    flash["euphoria-id"]["identity"]=1;
    flash["euph-factory"]["certificate"]=1;
    flash["other-user-data"]["untouched"]=1;
    assert(settings.begin(target));
  }

  int call(const char* method,const char* route,std::string body={},const char* id=command) {
    response.clear();
    return settings.execute(method,route,id,body.data(),body.size(),"boot-1",response);
  }

  void advance(uint32_t time) { clockMs=time; settings.tick(time); }
  bool status(const char* expected) const {
    return response["status"].as<std::string>()==expected;
  }
};

void wifiRollsBack() {
  Fixture f;
  assert(f.call("POST","/v1/device/wifi",R"({"ssid":"New","password":"password123"})")==202);
  f.advance(699);
  assert(storage==WIFI_STORAGE_FLASH);
  f.advance(700);
  assert(storage==WIFI_STORAGE_RAM);
  assert(memcmp(runningWifi.sta.ssid,"New",4)==0);
  assert(memcmp(savedWifi.sta.ssid,"Original",9)==0);
  // A candidate connection without application confirmation still expires.
  connectedSsid="New";
  f.advance(90699);
  assert(reboots==0);
  f.advance(90700);
  assert(reboots==1);
  assert(memcmp(savedWifi.sta.ssid,"Original",9)==0);
  assert(flash.at("euph-owner").at("owned")==1);
  assert(flash.at("euphoria-id").at("identity")==1);
}

void wifiCommitsOnlyAfterMatchingConfirmation() {
  Fixture f;
  const std::string confirmation=std::string(R"({"trialId":")")+command+R"("})";
  assert(f.call("POST","/v1/device/wifi",R"({"ssid":"New","password":"password123"})")==202);
  f.advance(700);
  assert(f.call("POST","/v1/device/wifi/confirm",confirmation,otherCommand)==409);
  connectedSsid="New";
  assert(f.call("POST","/v1/device/wifi/confirm",std::string(R"({"trialId":")")+otherCommand+R"("})",otherCommand)==409);
  assert(memcmp(savedWifi.sta.ssid,"Original",9)==0);
  assert(f.call("POST","/v1/device/wifi/confirm",confirmation,otherCommand)==200);
  assert(f.status("wifi-committed"));
  assert(memcmp(savedWifi.sta.ssid,"New",4)==0);
  assert(f.call("POST","/v1/device/wifi/confirm",confirmation,otherCommand)==200);
  f.advance(90700);
  assert(reboots==0);
}

void wifiConnectionFailureRestartsOnOldNetwork() {
  Fixture f;
  rejectConnect=true;
  assert(f.call("POST","/v1/device/wifi",R"({"ssid":"New","password":"password123"})")==202);
  f.advance(700);
  assert(reboots==1 && memcmp(savedWifi.sta.ssid,"Original",9)==0);
}

void wifiFlashCommitFailureKeepsPreviousNetwork() {
  Fixture f;
  const std::string confirmation=std::string(R"({"trialId":")")+command+R"("})";
  assert(f.call("POST","/v1/device/wifi",R"({"ssid":"New","password":"password123"})")==202);
  f.advance(700);
  connectedSsid="New";
  rejectFlashWrite=true;
  assert(f.call("POST","/v1/device/wifi/confirm",confirmation,otherCommand)==503);
  assert(memcmp(savedWifi.sta.ssid,"Original",9)==0);
  f.advance(90700);
  assert(reboots==1);
  assert(memcmp(savedWifi.sta.ssid,"Original",9)==0);
}

void settingsSurviveRestart() {
  Fixture f;
  assert(f.call("PUT","/v1/device/settings",R"({"powerOn":"restore","transitionMs":700})")==200);
  assert(f.response["transitionMs"].as<int>()==700);
  DeviceSettings rebooted(f.controller);
  assert(rebooted.begin(target));
  assert(rebooted.powerOn()==2);
}

void restartPreservesState() {
  Fixture f;
  f.controller.power(true,0);
  f.memory.failWrite=true;
  assert(f.call("POST","/v1/device/restart")==503);
  assert(reboots==0);
  f.memory.failWrite=false;
  assert(f.call("POST","/v1/device/restart")==202 && f.status("accepted"));
  assert(f.memory.writes==1 && f.memory.lastPower);
  f.advance(699);
  assert(reboots==0);
  f.advance(700);
  assert(reboots==1 && flash.at("euph-owner").at("owned")==1);
}

void resetAndRecoveryPreserveFactoryIdentity() {
  Fixture f;
  failedErase="euphoria-id";
  assert(f.call("POST","/v1/device/factory-reset")==503);
  assert(!f.status("reset-confirmed"));
  assert(flash.at("euph-settings").at("reset-pending")==1);
  f.advance(700);
  assert(reboots==1);
  failedErase.clear();
  DeviceSettings recovered(f.controller);
  assert(recovered.begin(target));
  assert(!flash.count("euphoria-id") && !flash.count("euph-owner") && !flash.count("euph-settings") && !flash.count("euphoria"));
  assert(savedWifi.sta.ssid[0]==0 && flash.count("euph-factory") && flash.count("other-user-data"));

  Fixture clean;
  assert(clean.call("POST","/v1/device/factory-reset")==200 && clean.status("reset-confirmed"));
  assert(!flash.count("euph-owner") && !flash.count("euphoria"));
  assert(flash.count("euph-factory") && flash.count("other-user-data"));
}
}

int main() {
  effectSurvivesCommittedPowerLoss();
  {
    Fixture f;
    constexpr auto route="/v1/device/settings";
#if EUPHORIA_STRIP
    FastLedSink leds;
    leds.begin();
    f.settings.attachStrip(leds);
    leds.write({80,10,0});
    assert(FastLED.driver.data[0].r==0);
    assert(f.call("GET","/v1/device")==200 && f.response["strip"]["count"]==0);
    for (auto bad : {R"({"ledCount":0})",R"({"ledCount":11})",R"({"ledCount":1.5})",
                     R"({"ledCount":"5"})",R"({"ledCount":5,"powerOn":"on"})"})
      assert(f.call("PUT",route,bad)==400);
    assert(f.call("PUT",route,R"({"ledCount":9})","bad")==400);
    assert(f.call("PUT",route,R"({"ledCount":9})")==200 && f.response["ledCount"]==9);
    assert(FastLED.driver.length==9 && FastLED.driver.data[8].r==80);
    assert(f.call("PUT",route,R"({"ledCount":2})")==200);
    assert(FastLED.lastClear==9 && FastLED.driver.length==2 && FastLED.driver.data[8].r==0);
    assert(f.call("GET","/v1/device")==200 && f.response["strip"]["count"]==2);
    assert(f.call("PUT",route,R"({"ledCount":10})")==200 && FastLED.driver.data[9].r==80);
    DeviceSettings reboot(f.controller);
    FastLedSink fresh;
    fresh.begin();
    assert(reboot.begin(target));
    reboot.attachStrip(fresh);
    fresh.write({30,0,0});
    assert(FastLED.driver.length==10 && FastLED.driver.data[9].r==30);
    assert(f.call("POST","/v1/device/factory-reset")==200 && !flash.count("euph-settings"));
#else
    assert(f.call("PUT",route,R"({"ledCount":5})")==400);
    assert(f.call("GET","/v1/device")==200 && !f.response.containsKey("strip"));
#endif
  }
  {
    Fixture f;
    assert(f.call("GET","/v1/effects")==200);
    assert(f.response["effects"][0]=="static");
    for (uint8_t i=0; effectName(Effect(i)); ++i) {
      Effect parsed{};
      assert(parseEffect(effectName(Effect(i)),parsed) && parsed==Effect(i));
      if (!supportsEffect(parsed)) continue;
      LightingEngine sample;
      State on{true,100,100,{255,140,80},parsed,1000};
      assert(sample.restore(on,0,2));
      for (uint32_t time : {999u,1080u,1190u,1493u,2137u,800000u}) {
        for (float position : {0.0f,0.333f,0.50001f,0.9990234f}) {
          const Frame frame=sample.render(time,position);
          assert(frame.r>=0 && frame.r<=255 && frame.g>=0 && frame.g<=255 && frame.b>=0 && frame.b<=255);
        }
      }
      uint8_t bytes[RECORD_SIZE];
      State decoded{};
      assert(encodeState(on,bytes) && decodeState(bytes,sizeof(bytes),decoded) && decoded.effect==parsed);
      sample.setPower(false,800000);
      const Frame off=sample.render(800600,0.333f);
      assert(off.r==0 && off.g==0 && off.b==0);
    }
    LightingEngine engine;
    State legacy{true,80,80,{255,20,10},Effect::Pulse,2000};
    uint8_t record[RECORD_SIZE];
    State restored{};
    assert(encodeState(legacy,record) && record[2]==1);
    assert(decodeState(record,sizeof(record),restored) && restored.effect==Effect::Pulse);
    assert(engine.restore(restored,0,2));
    assert(engine.render(1000).r < engine.render(2000).r);
    assert(engine.setEffect(Effect::Candle,3000,2000));
    assert(encodeState(engine.state(),record) && record[2]==3);
    assert(decodeState(record,sizeof(record),restored) && restored.effect==Effect::Candle);
    // Version 2 stored the moving rainbow under the original Rainbow ID.
    legacy.effect=Effect::Rainbow;
    assert(encodeState(legacy,record));
    record[2]=2;
    uint32_t legacyChecksum=2166136261u;
    for (size_t i=0; i<12; ++i) legacyChecksum=(legacyChecksum^record[i])*16777619u;
    for (int i=0; i<4; ++i) record[12+i]=uint8_t(legacyChecksum>>(8*i));
    assert(decodeState(record,sizeof(record),restored) && restored.effect==Effect::RainbowFlow);
#if EUPHORIA_STRIP
    assert(f.response["effects"].size()==19);
    assert(engine.setEffect(Effect::Rainbow,2000,3000));
    assert(engine.spatialOutput(3500));
    assert(engine.render(3500,0).r != engine.render(3500,0.25f).r);
    FastLedSink pixels;
    pixels.begin();
    pixels.resize(10);
    pixels.writeFrame(engine,3500);
    for (uint32_t i=0; i<10; ++i) {
      const auto expected=gammaCorrect(engine.render(3500,i*0.1f));
      assert(FastLED.driver.data[i].r==expected.r);
      assert(FastLED.driver.data[i].g==expected.g);
      assert(FastLED.driver.data[i].b==expected.b);
    }
    engine.setPower(false,3500);
    assert(engine.spatialOutput(3600));
    const auto dark=engine.render(4100,0.25f);
    assert(dark.r==0 && dark.g==0 && dark.b==0);
#else
    assert(f.response["effects"].size()==16);
    assert(!engine.setEffect(Effect::Rainbow,2000,3000));
#endif
  }
  wifiRollsBack();
  wifiCommitsOnlyAfterMatchingConfirmation();
  wifiConnectionFailureRestartsOnOldNetwork();
  wifiFlashCommitFailureKeepsPreviousNetwork();
  settingsSurviveRestart();
  restartPreservesState();
  resetAndRecoveryPreserveFactoryIdentity();
  scheduleSurvivesRestartAndRunsOvernight();
  staleGuardCannotOverwriteLaterState();
  std::cout<<"Device settings integration passed: Wi-Fi trial, rollback, restart, reset and interrupted reset recovery\n";
  return 0;
}
