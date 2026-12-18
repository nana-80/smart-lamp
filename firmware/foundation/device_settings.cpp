#include "device_settings.h"
#include "schedule_api.h"
#include <Preferences.h>
#include <mbedtls/platform_util.h>
#include <cstring>

#ifndef EUPHORIA_FIRMWARE_VERSION
#define EUPHORIA_FIRMWARE_VERSION "0.5.0-dev.3"
#endif
#if EUPHORIA_STRIP
#define EUPHORIA_PRODUCT_PROFILE "strip"
#elif !defined(EUPHORIA_PRODUCT_PROFILE)
#define EUPHORIA_PRODUCT_PROFILE "lamp"
#endif

namespace euphoria {
namespace {
constexpr const char* settingsNamespace="euph-settings";
constexpr const char* ownershipNamespace="euph-owner";
constexpr const char* powerOptions[]={"off","on","restore"};
constexpr uint32_t wifiTrialMs=90000;

struct Lock {
  explicit Lock(SemaphoreHandle_t handle): handle_(handle) { xSemaphoreTake(handle_,portMAX_DELAY); }
  ~Lock() { xSemaphoreGive(handle_); }
private:
  SemaphoreHandle_t handle_;
};

void writeEffects(JsonDocument& response) {
  auto effects=response.createNestedArray("effects");
  for (uint8_t i=0; effectName(Effect(i)); ++i) {
    if (supportsEffect(Effect(i))) effects.add(effectName(Effect(i)));
  }
}

bool clearNamespace(const char* name) {
  Preferences nvs;
  if (!nvs.begin(name,false)) return false;
  const bool ok=nvs.clear();
  nvs.end();
  return ok;
}

int reject(JsonDocument& out,int status,const char* code,const char* message) {
  out["code"]=code;
  out["message"]=message;
  return status;
}

int acknowledge(JsonDocument& out,int code,const char* commandId,const char* status) {
  out["commandId"]=commandId;
  out["status"]=status;
  return code;
}

bool commandIdValid(const char* id) {
  if (!id || strlen(id)!=36) return false;
  for (unsigned i=0;i<36;++i) {
    const char c=id[i];
    if (i==8||i==13||i==18||i==23) { if (c!='-') return false; }
    else if (!((c>='a'&&c<='f')||(c>='0'&&c<='9'))) return false;
  }
  return true;
}

bool validString(JsonVariantConst value,size_t minimum,size_t maximum) {
  if (!value.is<const char*>()) return false;
  const auto str=value.as<JsonString>();
  return str.size()>=minimum && str.size()<=maximum && !memchr(str.c_str(),0,str.size());
}
}

bool DeviceSettings::begin(const char* stableId) {
  snprintf(id_,sizeof(id_),"euphoria-%s",stableId);
  lock_=xSemaphoreCreateMutex();
  if (!lock_) return false;
  Preferences nvs;
  if (!nvs.begin(settingsNamespace,false)) return false;
  const bool recovery=nvs.getBool("reset-pending",false);
  const uint32_t packed=nvs.getUInt("options",650);
  product_=nvs.getUInt("product-v1",nvs.getUInt("strip-count-v1",0)?2:0);
  nvs.end();
  if (recovery && !resetStorage()) return false;
  if (!recovery && (packed>>16)<=2 && (packed&0xffff)<=3000) {
    powerOn_=packed>>16;
    transitionMs_=packed&0xffff;
  }
  controller_.configureTransitions(transitionMs_);
  selectProductProfile(isStrip());
  return true;
}

void DeviceSettings::writeSettings(JsonObject out) const {
  out["powerOn"]=powerOptions[powerOn_];
  out["transitionMs"]=transitionMs_;
}

bool DeviceSettings::resetStorage() {
  // The journal is cleared last. A reboot during erasure resumes it before control starts.
  if (esp_wifi_set_storage(WIFI_STORAGE_FLASH)!=ESP_OK) return false;
  wifi_config_t empty{};
  if (esp_wifi_set_config(WIFI_IF_STA,&empty)!=ESP_OK) return false;
  if (!clearNamespace("euphoria") || !clearNamespace("euphoria-id") || !clearNamespace(ownershipNamespace)) return false;
  return ScheduleApi::clearStorage() && clearNamespace(settingsNamespace);
}

bool DeviceSettings::startFactoryReset() {
  Preferences nvs;
  if (!nvs.begin(settingsNamespace,false)) return false;
  const bool journaled=nvs.putBool("reset-pending",true)==1;
  nvs.end();
  if (!journaled) return false;
  resetScheduled_=true;
  restartScheduled_=true;
  actionAt_=millis()+700;
  return resetStorage();
}

bool DeviceSettings::requestFactoryReset() {
  if (!lock_) return false;
  Lock lock(lock_);
  if (restartScheduled_) return false;
  return startFactoryReset();
}

void DeviceSettings::clearTrial() {
  trial_=WifiTrial::Idle;
  trialId_[0]=0;
  mbedtls_platform_zeroize(&candidate_,sizeof(candidate_));
}

void DeviceSettings::rollbackWifi() {
  WiFi.disconnect(false,false);
  esp_wifi_set_storage(WIFI_STORAGE_FLASH);
  // The old network is still in flash. Reboot to reload it without rewriting credentials.
  ESP.restart();
}

void DeviceSettings::tick(uint32_t now) {
  if (!lock_) return;
  Lock lock(lock_);
  if (restartScheduled_ && int32_t(now-actionAt_)>=0) {
    ESP.restart();
    return;
  }
  if (trial_==WifiTrial::Queued && int32_t(now-actionAt_)>=0) {
    if (esp_wifi_set_storage(WIFI_STORAGE_RAM)!=ESP_OK) { rollbackWifi(); return; }
    WiFi.disconnect(false,false);
    if (esp_wifi_set_config(WIFI_IF_STA,&candidate_)!=ESP_OK || esp_wifi_connect()!=ESP_OK) {
      rollbackWifi();
      return;
    }
    trial_=WifiTrial::Connecting;
    trialDeadline_=now+wifiTrialMs;
  }
  if (trial_==WifiTrial::Connecting && int32_t(now-trialDeadline_)>=0) rollbackWifi();
}

int DeviceSettings::execute(const char* method,const char* route,const char* commandId,char* body,
                            size_t bodySize,const char* bootId,JsonDocument& response) {
  if (!lock_) return reject(response,503,"settings_unavailable","Device settings are unavailable");
  Lock lock(lock_);
  if (strcmp(method,"GET")==0 && strcmp(route,"/v1/device")==0) {
    const bool strip=isStrip();
    response["id"]=id_;
    response["name"]=strip ? "Euphoria LED Strip" : "Euphoria Lamp";
    response["productType"]=strip?"strip":"lamp";
    response["model"]=ESP.getChipModel();
    response["firmwareVersion"]=EUPHORIA_FIRMWARE_VERSION;
    response["protocolVersion"]="1";
    response["bootId"]=bootId;
    JsonArray capabilities=response.createNestedArray("capabilities");
    for (auto capability: {"settings","wifi-change","restart","factory-reset","guarded-state-v1"}) capabilities.add(capability);
#if EUPHORIA_STRIP
    if (strip) {
    capabilities.add("strip-count-v1");
    auto limits=response.createNestedObject("strip");
    limits["min"]=1;
    limits["max"]=EUPHORIA_LED_COUNT;
    // A write can survive a failed readback. Never confirm a stale active
    // count until the NVS value and the configured driver agree again.
    uint32_t persisted=0;
    limits["count"]=stripStore_.read(persisted) && persisted==stripConfig_.count() ? persisted : 0;
    limits["restartRequired"]=false;
    }
#if EUPHORIA_UNIFIED
    capabilities.add("product-select-v1");
#endif
#endif
    writeEffects(response);
    writeSettings(response.createNestedObject("settings"));
    auto network=response.createNestedObject("network");
    network["ssid"]=WiFi.SSID();
    network["ipAddress"]=WiFi.localIP().toString();
    network["trialId"]=trial_==WifiTrial::Connecting ? trialId_ : nullptr;
    return 200;
  }
  if (strcmp(method,"GET")==0 && strcmp(route,"/v1/effects")==0) {
    writeEffects(response);
    return 200;
  }
  if (!commandIdValid(commandId)) return reject(response,400,"invalid_command","Invalid command ID");
  if (restartScheduled_) return reject(response,409,"restart_pending","The light is restarting");
  StaticJsonDocument<512> input;
  if (bodySize && (deserializeJson(input,body,bodySize) || !input.is<JsonObject>())) {
    return reject(response,400,"invalid_body","Invalid request");
  }
  if (strcmp(route,"/v1/device/wifi/confirm")==0 && strcmp(method,"POST")==0) {
    auto id=input["trialId"].as<const char*>();
    if (input.size()!=1 || !validString(input["trialId"],36,36) || !commandIdValid(id)) return reject(response,400,"invalid_trial","Invalid Wi-Fi trial");
    if (committedTrial_[0] && strcmp(id,committedTrial_)==0) return acknowledge(response,200,commandId,"wifi-committed");
    char ssid[33]={};
    memcpy(ssid,candidate_.sta.ssid,32);
    if (trial_!=WifiTrial::Connecting || strcmp(id,trialId_)!=0 || WiFi.status()!=WL_CONNECTED || WiFi.SSID()!=ssid) {
      return reject(response,409,"wifi_not_ready","The requested network is not connected");
    }
    if (esp_wifi_set_storage(WIFI_STORAGE_FLASH)!=ESP_OK || esp_wifi_set_config(WIFI_IF_STA,&candidate_)!=ESP_OK) {
      esp_wifi_set_storage(WIFI_STORAGE_RAM);
      return reject(response,503,"wifi_save_failed","The network could not be saved");
    }
    memcpy(committedTrial_,trialId_,sizeof(committedTrial_));
    clearTrial();
    return acknowledge(response,200,commandId,"wifi-committed");
  }
  if (trial_!=WifiTrial::Idle) {

    return reject(response,409,"wifi_trial_active","A Wi-Fi change is in progress");
  }
  if (strcmp(route,"/v1/device/settings")==0 && strcmp(method,"PUT")==0) {
#if EUPHORIA_UNIFIED
    if (input.containsKey("productType")) {
      const char* selected=input["productType"].as<const char*>();
      if(input.size()!=1 || !selected || (strcmp(selected,"lamp") && strcmp(selected,"strip")))
        return reject(response,400,"invalid_product","Choose lamp or strip");
      const uint32_t choice=!strcmp(selected,"strip")?2:1;
      if(product_ && product_!=choice) return reject(response,409,"product_locked","Reset this light before changing its product type");
      Preferences nvs;
      if(!nvs.begin(settingsNamespace,false)) return reject(response,503,"product_storage","Retry product setup");
      if(product_!=choice && nvs.putUInt("product-v1",choice)!=sizeof(uint32_t)) return reject(response,503,"product_storage","Retry product setup");
      if(nvs.getUInt("product-v1",0)!=choice) return reject(response,503,"product_storage","Retry product setup");
      product_=choice;
      selectProductProfile(isStrip());
      if(sink_) {
        sink_->configureProduct(isStrip());
        sink_->resize(isStrip()?stripConfig_.count():EUPHORIA_LED_COUNT);
      }
      response["productType"]=selected;
      return 200;
    }
#endif
#if EUPHORIA_STRIP
    if (input.containsKey("ledCount")) {
      if(!isStrip()) return reject(response,400,"invalid_product","LED count is configured for strips");
      if (!sink_ || input.size()!=1 || !input["ledCount"].is<uint32_t>() ||
          !validStripCount(input["ledCount"].as<uint32_t>(),{1,EUPHORIA_LED_COUNT}))
        return reject(response,400,"invalid_count","Invalid LED count");
      const uint32_t count=input["ledCount"];
      uint32_t persisted=0;
      if ((!stripStore_.read(persisted) || persisted!=count || stripConfig_.count()!=count) &&
          !stripConfig_.save(count))
        return reject(response,503,"count_unconfirmed","Retry LED configuration");
      sink_->resize(count);
      response["ledCount"]=count;
      response["restartRequired"]=false;
      return 200;
    }
#endif
    const char* mode=input["powerOn"].as<const char*>();
    if (input.size()!=2 || !validString(input["powerOn"],2,7) || !input["transitionMs"].is<int>()) return reject(response,400,"invalid_settings","Invalid device settings");
    const int duration=input["transitionMs"];
    uint8_t choice=0;
    while (choice<3 && strcmp(mode,powerOptions[choice])!=0) ++choice;
    if (choice==3 || duration<0 || duration>3000) return reject(response,400,"invalid_settings","Invalid device settings");
    Preferences nvs;
    if (!nvs.begin(settingsNamespace,false) || nvs.putUInt("options",(uint32_t(choice)<<16)|duration)!=sizeof(uint32_t)) {
      return reject(response,503,"settings_save_failed","Device settings could not be saved");
    }
    powerOn_=choice;
    transitionMs_=duration;
    controller_.configureTransitions(transitionMs_);
    writeSettings(response.to<JsonObject>());
    return 200;
  }
  if (strcmp(route,"/v1/device/wifi")==0 && strcmp(method,"POST")==0) {
    if (input.size()!=2 || !validString(input["ssid"],1,32) || !validString(input["password"],0,64))
      return reject(response,400,"invalid_wifi","Invalid Wi-Fi network name or password length");
    const auto ssid=input["ssid"].as<JsonString>(), password=input["password"].as<JsonString>();
    if (password.size() && password.size()<8) return reject(response,400,"invalid_wifi","A secured network needs a password of at least eight bytes");
    memset(&candidate_,0,sizeof(candidate_));
    memcpy(candidate_.sta.ssid,ssid.c_str(),ssid.size());
    memcpy(candidate_.sta.password,password.c_str(),password.size());
    candidate_.sta.pmf_cfg.capable=true;
    candidate_.sta.threshold.authmode=password.size() ? WIFI_AUTH_WPA2_PSK : WIFI_AUTH_OPEN;
    memcpy(trialId_,commandId,sizeof(trialId_));
    committedTrial_[0]=0;
    trial_=WifiTrial::Queued;
    actionAt_=millis()+700;
    return acknowledge(response,202,commandId,"accepted");
  }
  if (bodySize) return reject(response,400,"invalid_body","This operation has no request body");
  if (strcmp(route,"/v1/device/restart")==0 && strcmp(method,"POST")==0) {
    if (!controller_.flush()) return reject(response,503,"state_save_failed","The current light state could not be saved");
    restartScheduled_=true;
    actionAt_=millis()+700;
    return acknowledge(response,202,commandId,"accepted");
  }
  if (strcmp(route,"/v1/device/factory-reset")==0 && strcmp(method,"POST")==0) {
    if (!startFactoryReset()) return reject(response,503,"reset_incomplete","Reset could not be confirmed");
    return acknowledge(response,200,commandId,"reset-confirmed");
  }
  return reject(response,400,"unknown_operation","Unsupported operation");
}
}
