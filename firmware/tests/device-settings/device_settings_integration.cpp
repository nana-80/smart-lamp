#include "device_settings.h"
#include <Preferences.h>
#include <algorithm>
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
  wifiRollsBack();
  wifiCommitsOnlyAfterMatchingConfirmation();
  wifiConnectionFailureRestartsOnOldNetwork();
  wifiFlashCommitFailureKeepsPreviousNetwork();
  settingsSurviveRestart();
  restartPreservesState();
  resetAndRecoveryPreserveFactoryIdentity();
  std::cout<<"Device settings integration passed: Wi-Fi trial, rollback, restart, reset and interrupted reset recovery\n";
}
