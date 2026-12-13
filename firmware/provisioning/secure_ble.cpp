#include "secure_ble.h"
#include <string.h>
#if defined(EUPHORIA_ENABLE_BLE_PROVISIONING) && EUPHORIA_ENABLE_BLE_PROVISIONING
#include <Arduino.h>
#include <ArduinoJson.h>
#include <BLEDevice.h>
#include <WiFi.h>
#include <Preferences.h>
#include <esp_wifi.h>
#include <mbedtls/platform_util.h>
#include "device_identity.h"
#include "secure_enrollment_session.h"
#endif

namespace euphoria {
const char* const PROVISIONING_SERVICE_UUID = "e7f10001-7d8b-4f45-9b42-236837c40100";
bool validProvisioningSecret(const char* secret) {
  if (!secret || strnlen(secret,65)!=64) return false;
  for(size_t i=0;i<64;++i) if(!((secret[i]>='0'&&secret[i]<='9')||(secret[i]>='a'&&secret[i]<='f'))) return false;
  return true;
}
#if defined(EUPHORIA_ENABLE_BLE_PROVISIONING) && EUPHORIA_ENABLE_BLE_PROVISIONING
namespace {
constexpr char characteristicId[]="e7f10002-7d8b-4f45-9b42-236837c40100";
constexpr size_t capacity=4120;
enum class Phase { Hello, Ready, Scanning, Joining, AwaitCommit, Done };
struct Transport final : BLEServerCallbacks, BLECharacteristicCallbacks {
  FactoryIdentity factory;
  SecureEnrollmentSession session{factory};
  DeviceIdentity* identity=nullptr;
  BLEServer* server=nullptr;
  SemaphoreHandle_t lock=xSemaphoreCreateMutex();
  bool active=false, connected=false, disconnected=false;
  uint16_t connection=0;
  Phase phase=Phase::Hello;
  uint32_t deadline=0, replyAt=0;
  char id[13]={}, ssid[33]={}, password[65]={};
  uint8_t input[capacity], response[capacity], plain[4096];
  size_t inputSize=0, expected=0, outputSize=0, sent=0;
  void onConnect(BLEServer* source, esp_ble_gatts_cb_param_t* event) override {
    xSemaphoreTake(lock,portMAX_DELAY);
    const bool accept=active&&!connected&&!disconnected;
    if(accept){ connected=true; connection=event->connect.conn_id; }
    xSemaphoreGive(lock);
    if(!accept) source->disconnect(event->connect.conn_id);
  }
  void onDisconnect(BLEServer*,esp_ble_gatts_cb_param_t* event) override {
    xSemaphoreTake(lock,portMAX_DELAY);
    if(connected && event->disconnect.conn_id==connection) disconnected=true;
    xSemaphoreGive(lock);
  }
  void onWrite(BLECharacteristic* characteristic,esp_ble_gatts_cb_param_t* event) override {
    auto chunk=characteristic->getValue();
    xSemaphoreTake(lock,portMAX_DELAY);
    if(active&&connected&&!disconnected && event->write.conn_id==connection && chunk.size()>=2 && chunk.size()<=20) {
      if(chunk[0]==0 && sent==outputSize && inputSize==0 && chunk.size()==3) {
        expected=(uint8_t(chunk[1])<<8)|uint8_t(chunk[2]); outputSize=sent=0;
        if(expected>capacity) disconnected=true;
      } else if(chunk[0]==1 && expected>inputSize && chunk.size()-1<=expected-inputSize) {
        memcpy(input+inputSize,chunk.data()+1,chunk.size()-1); inputSize+=chunk.size()-1;
      } else disconnected=true;
    }
    xSemaphoreGive(lock);
  }
  void onRead(BLECharacteristic* characteristic,esp_ble_gatts_cb_param_t* event) override {
    uint8_t packet[20]={};
    size_t length=1;
    xSemaphoreTake(lock,portMAX_DELAY);
    if(active&&connected&&!disconnected && event->read.conn_id==connection && sent<outputSize) {
      const size_t count=std::min(size_t(19),outputSize-sent);
      packet[0]=sent+count==outputSize?2:1;
      memcpy(packet+1,response+sent,count); sent+=count; length+=count;
      if(phase==Phase::Done && sent==outputSize) replyAt=millis();
    }
    characteristic->setValue(packet,length);
    xSemaphoreGive(lock);
  }
  void reset() {
    if(phase==Phase::Joining || phase==Phase::AwaitCommit) WiFi.disconnect(false,false);
    if(phase==Phase::Scanning) WiFi.scanDelete();
    session.close(); mbedtls_platform_zeroize(password,sizeof(password)); memset(ssid,0,sizeof(ssid));
    mbedtls_platform_zeroize(plain,sizeof(plain));
    phase=Phase::Hello; inputSize=expected=outputSize=sent=0; replyAt=0;
  }
  bool seal(size_t size) { return session.sealFrame(active,plain,size,response,sizeof(response),&outputSize); }
  bool status(char value) { plain[0]=value; return seal(1); }
  bool process() {
    if(phase==Phase::Hello) {
      if(inputSize!=64) return false;
      EnrollmentHello hello{};
      if(!session.begin(active,false,id,input,input+32,hello)) return false;
      const char* cert=factory.certificate(); const size_t size=strlen(cert);
      memcpy(response,hello.nonce,32); memcpy(response+32,hello.publicKey,32);
      response[64]=hello.signatureLength;
      memcpy(response+65,hello.signature,hello.signatureLength);
      memcpy(response+65+hello.signatureLength,cert,size);
      outputSize=65+hello.signatureLength+size; phase=Phase::Ready; return true;
    }
    size_t size=0;
    if(!session.openFrame(active,input,inputSize,plain,sizeof(plain),&size) || !size) return false;
    if(phase==Phase::Ready && size==1 && plain[0]=='S') {
      WiFi.scanNetworks(true,true); phase=Phase::Scanning; return true;
    }
    if(phase==Phase::Ready && size>=3 && plain[0]=='J') {
      const size_t name=plain[1], pass=plain[2];
      if(!name||name>32||pass>64||size!=3+name+pass||memchr(plain+3,0,name+pass)) return false;
      memcpy(ssid,plain+3,name); memcpy(password,plain+3+name,pass);
      if(esp_wifi_set_storage(WIFI_STORAGE_RAM)!=ESP_OK) return false;
      WiFi.begin(ssid,password); deadline=millis()+25000; phase=Phase::Joining; return true;
    }
    if(phase==Phase::AwaitCommit && size==1 && plain[0]=='A' && WiFi.status()==WL_CONNECTED) {
      if(!DeviceIdentity::protectedStorageAvailable()) return false;
      wifi_config_t config{};
      if(esp_wifi_get_config(WIFI_IF_STA,&config)!=ESP_OK ||
         esp_wifi_set_storage(WIFI_STORAGE_FLASH)!=ESP_OK) return false;
      const bool stored=esp_wifi_set_config(WIFI_IF_STA,&config)==ESP_OK;
      mbedtls_platform_zeroize(&config,sizeof(config));
      if(!stored) return false;
      Preferences prefs;
      if(!prefs.begin("euph-owner",false)) return false;
      const bool saved=prefs.putBool("owned",true)==1; prefs.end();
      mbedtls_platform_zeroize(password,sizeof(password));
      if(!saved) return false;
      phase=Phase::Done; deadline=millis()+3000; return status('A');
    }
    return false;
  }
  bool poll() {
    if(phase==Phase::Scanning) {
      const int count=WiFi.scanComplete();
      if(count==WIFI_SCAN_RUNNING) return true;
      if(count<0){phase=Phase::Ready;return status('E');}
      DynamicJsonDocument doc(3200);
      JsonArray networks=doc.to<JsonArray>();
      for(int i=0;i<count && networks.size()<20;++i) {
        const String name=WiFi.SSID(i); if(!name.length()) continue;
        auto row=networks.createNestedObject();
        row["ssid"]=name; row["rssi"]=WiFi.RSSI(i); row["security"]=WiFi.encryptionType(i);
      }
      WiFi.scanDelete(); phase=Phase::Ready;
      plain[0]='S'; return !doc.overflowed()&&seal(1+serializeJson(doc,reinterpret_cast<char*>(plain+1),sizeof(plain)-1));
    }
    if(phase==Phase::Joining) {
      if(WiFi.status()==WL_CONNECTED && WiFi.SSID()==ssid) {
        if(!identity->createIfMissing()) return false;
        DynamicJsonDocument doc(512);
        doc["version"]=2; doc["hostname"]=identity->hostname();
        doc["token"]=identity->token(); doc["certificate"]=identity->certificate();
        const size_t size=serializeJson(doc,reinterpret_cast<char*>(plain),sizeof(plain));
        phase=Phase::AwaitCommit; return !doc.overflowed()&&seal(size);
      }
      if(int32_t(millis()-deadline)>=0) {
        WiFi.disconnect(false,false); mbedtls_platform_zeroize(password,sizeof(password)); memset(ssid,0,sizeof(ssid));
        phase=Phase::Ready; return status('E');
      }
    }
    return true;
  }
};
Transport* transport=nullptr;
}
bool SecureBleProvisioning::begin(const char* name,const char* deviceId,DeviceIdentity* identity) {
  if(!name||!deviceId||strlen(deviceId)!=12||!identity) return false;
  if(!transport) transport=new Transport;
  auto& t=*transport;
  if(t.active) return false;
  if(!t.factory.loadLocal(*identity)) return false;
  if(!t.server) {
    BLEDevice::init(name);
    t.server=BLEDevice::createServer();
    t.server->setCallbacks(&t);
    auto* service=t.server->createService(PROVISIONING_SERVICE_UUID);
    service->createCharacteristic(characteristicId,BLECharacteristic::PROPERTY_READ|BLECharacteristic::PROPERTY_WRITE)->setCallbacks(&t);
    service->start();
    // Place the service in the primary packet and the full name in the scan response.
    BLEAdvertisementData advertisement;
    advertisement.setFlags(0x06);
    advertisement.setCompleteServices(BLEUUID(PROVISIONING_SERVICE_UUID));
    BLEAdvertisementData response;
    response.setName(name);
    BLEDevice::getAdvertising()->setAdvertisementData(advertisement);
    BLEDevice::getAdvertising()->setScanResponseData(response);
    BLEDevice::getAdvertising()->setScanResponse(true);
  }
  xSemaphoreTake(t.lock,portMAX_DELAY);
  memcpy(t.id,deviceId,13); t.identity=identity; t.active=true;
  xSemaphoreGive(t.lock);
  BLEDevice::startAdvertising(); return true;
}
void SecureBleProvisioning::tick() {
  if(!transport) return;
  auto& t=*transport;
  xSemaphoreTake(t.lock,portMAX_DELAY);
  if(t.active && t.connected && !t.disconnected) {
    bool ok=true;
    if(t.expected && t.inputSize==t.expected) {
      ok=t.process(); t.inputSize=t.expected=0;
      mbedtls_platform_zeroize(t.plain,sizeof(t.plain));
    }
    if(ok && !t.outputSize) { ok=t.poll(); mbedtls_platform_zeroize(t.plain,sizeof(t.plain)); }
    if(!ok) t.disconnected=true;
  }
  if(t.disconnected && t.phase!=Phase::Done && t.active) {
    t.reset(); t.factory.clear(); t.active=false;
    const auto id=t.connection; t.connected=false; t.disconnected=false;
    xSemaphoreGive(t.lock);
    BLEDevice::getAdvertising()->stop(); t.server->disconnect(id);
    return;
  }
  xSemaphoreGive(t.lock);
}
bool SecureBleProvisioning::finished() const {
  if(!transport) return false;
  auto& t=*transport; xSemaphoreTake(t.lock,portMAX_DELAY);
  const bool done=t.phase==Phase::Done && (t.disconnected || (t.outputSize==t.sent && uint32_t(millis()-t.replyAt)>=300) || int32_t(millis()-t.deadline)>=0);
  xSemaphoreGive(t.lock); return done;
}
void SecureBleProvisioning::stop() {
  if(!transport) return;
  auto& t=*transport; BLEDevice::getAdvertising()->stop();
  xSemaphoreTake(t.lock,portMAX_DELAY);
  const bool connected=t.connected; const auto id=t.connection;
  t.active=false; t.connected=false; t.disconnected=false; t.reset(); t.factory.clear();
  xSemaphoreGive(t.lock);
  if(connected) t.server->disconnect(id);
}
#endif
}
