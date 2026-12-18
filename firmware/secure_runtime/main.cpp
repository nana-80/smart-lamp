#include <esp_bt.h>
// Integration runtime: BOOT-gated authenticated BLE enrollment, HTTPS/WSS and mDNS.
// LED output is enabled only in builds with a verified hardware profile.
#include <Arduino.h>
#include <WiFi.h>
#include <Preferences.h>
#include <esp_system.h>
#include <mbedtls/sha256.h>
#include <mbedtls/x509_crt.h>
#include <mbedtls/pk.h>
#include <new>
#include "../provisioning/device_identity.h"
#include "../provisioning/boot_pairing_window.h"
#include "../provisioning/secure_ble.h"
#include "../provisioning/control_verifier.h"
#include "../provisioning/mdns_advertiser.h"
#include "../foundation/preferences_store.h"
#include "../foundation/preferences_scenes.h"
#include "../foundation/state_https_server.h"
using namespace euphoria;
#include "../foundation/fastled_sink.h"
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
static FastLedSink sink;
#else
class NullSink final : public LedSink { public: void write(OutputRgb) override {} };
static NullSink sink;
#endif
static PreferencesStore store; static PreferencesSceneStore sceneStore;
static Controller controller(store,sink); static SceneRepository scenes(sceneStore); static StateService state(controller);
static SceneApi sceneApi(scenes,state); static ControlVerifier verifier;
static DeviceSettings settings(controller); static ScheduleApi schedules;
static StateHttpsServer server(state,verifier,&sceneApi,&settings,&schedules);
static DeviceIdentity identity; static SecureBleProvisioning ble; static MdnsAdvertiser mdns;
static char service[24]={}, stableId[13]={}, bleId[13]={}, bootId[17]={};
static bool started=false, serverStarted=false, sceneReady=false, clockStarted=false;
static bool advertisedStrip=false;
// GPIO0 and active-low polarity verified on the development board.
static constexpr int bootPin=0;
alignas(BootPairingWindow) static unsigned char bootStorage[sizeof(BootPairingWindow)];
static BootPairingWindow* bootWindow=nullptr;
static bool owned=false;
static uint32_t diagnosticsAt=0;
#if EUPHORIA_STRIP
#define EUPHORIA_PRODUCT_PROFILE "strip"
#elif !defined(EUPHORIA_PRODUCT_PROFILE)
#define EUPHORIA_PRODUCT_PROFILE "lamp"
#endif
#if defined(EUPHORIA_IDENTITY_TEST) && EUPHORIA_IDENTITY_TEST
static void testIdentity() {
  static DeviceIdentity testIdentityStore("identity-test");
  bool ok=testIdentityStore.createIfMissing(); mbedtls_x509_crt cert; mbedtls_pk_context key;
  mbedtls_x509_crt_init(&cert); mbedtls_pk_init(&key);
  if(ok) ok=mbedtls_x509_crt_parse(&cert,reinterpret_cast<const uint8_t*>(testIdentityStore.certificate()),strlen(testIdentityStore.certificate())+1)==0;
  if(ok) ok=mbedtls_pk_parse_key(&key,reinterpret_cast<const uint8_t*>(testIdentityStore.privateKey()),strlen(testIdentityStore.privateKey())+1,nullptr,0)==0;
  if(ok) ok=mbedtls_pk_check_pair(&cert.pk,&key)==0 && cert.subject_alt_names.buf.len>0;
  static DeviceIdentity reloaded("identity-test"); if(ok) ok=reloaded.load() && strcmp(testIdentityStore.certificate(),reloaded.certificate())==0 && strcmp(testIdentityStore.token(),reloaded.token())==0;
  mbedtls_pk_free(&key); mbedtls_x509_crt_free(&cert); Serial.println(ok?"TEST_IDENTITY_PASS":"TEST_IDENTITY_FAIL");
}
#endif
void setup() {
  Serial.begin(115200); uint8_t mac[6];
  WiFi.onEvent([](arduino_event_id_t event, arduino_event_info_t info) {
    if (event==ARDUINO_EVENT_WIFI_STA_DISCONNECTED)
      Serial.printf("DIAG ms=%lu wifi=disconnected reason=%u\n",static_cast<unsigned long>(millis()),info.wifi_sta_disconnected.reason);
    else if (event==ARDUINO_EVENT_WIFI_STA_GOT_IP)
      Serial.printf("DIAG ms=%lu wifi=got_ip\n",static_cast<unsigned long>(millis()));
    else if (event==ARDUINO_EVENT_WIFI_STA_LOST_IP)
      Serial.printf("DIAG ms=%lu wifi=lost_ip\n",static_cast<unsigned long>(millis()));
  });
  pinMode(bootPin, INPUT_PULLUP);
  bootWindow = new (bootStorage) BootPairingWindow(millis(), digitalRead(bootPin)==LOW);
  if(esp_read_mac(mac,ESP_MAC_WIFI_STA)!=ESP_OK || !stableIdFromMac(mac,stableId)) { Serial.println("TEST_ERROR: identity unavailable"); return; }
  // Android uses the lowercase DNS identity for discovery and enrollment.
  for(size_t i=0;i<12;i++) {
    const char c=stableId[i];
    bleId[i]=(c>='A' && c<='F') ? c-'A'+'a' : c;
  }
  snprintf(service,sizeof(service),"Euphoria-%s",bleId);
  snprintf(bootId,sizeof(bootId),"%08x%08x",esp_random(),esp_random());
  Serial.printf("DIAG ms=%lu boot=%s reset_reason=%d\n",static_cast<unsigned long>(millis()),bootId,static_cast<int>(esp_reset_reason()));
  if (!DeviceIdentity::protectedStorageAvailable()) { bootWindow=nullptr; return; }
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
  sink.begin();
#endif
  WiFi.mode(WIFI_STA);
  if(!settings.begin(bleId)) { bootWindow=nullptr; return; }
#if EUPHORIA_STRIP
  settings.attachStrip(sink);
#endif
  controller.load(millis(),settings.powerOn()); sceneReady=scenes.load();
  schedules.begin();
  Preferences ownership;
  if(ownership.begin("euph-owner",true)) {
    owned=ownership.getBool("owned",false);
    ownership.end();
  }
  identity.load();
  if(owned) {
    // Owned devices use local TLS and do not open a Bluetooth pairing window.
    esp_bt_mem_release(ESP_BT_MODE_BTDM);
    WiFi.begin();
    Serial.println("TEST_RECONNECTING");
  }
  else Serial.println("TEST_HOLD_BOOT_TO_PAIR");
}
void loop() {
  if (!bootWindow) { delay(20); return; }
  // GPIO0 held during reboot selects the serial bootloader. Wait for release.
  if(settings.resetting() && digitalRead(bootPin)==LOW) { delay(20); return; }
  settings.tick(millis());
  if(settings.resetting()) { delay(20); return; }
  if (bootWindow) {
    if(bootWindow->isOpen() && ble.finished()) {
      bootWindow->close(); ble.stop();
      Serial.println("TEST_PAIRING_FINISHED");
      // The acknowledgement has been sent. Start local TLS on a clean boot.
      ESP.restart();
      return;
    }
    const auto event=bootWindow->update(millis(), digitalRead(bootPin)==LOW, owned, true);
    if(event==BootPairingWindow::Event::Opened) {
      if(ble.begin(service,bleId,&identity)) { started=true; Serial.println("TEST_BLE_READY"); }
      else { bootWindow->close(); Serial.println("TEST_BLE_START_FAILED"); }
    } else if(event==BootPairingWindow::Event::FactoryReset) {
      ble.stop(); started=false;
      Serial.println(settings.requestFactoryReset() ? "TEST_FACTORY_RESET_CONFIRMED" : "TEST_FACTORY_RESET_FAILED");
    } else if(event==BootPairingWindow::Event::Expired) {
      ble.stop(); started=false;
      Preferences ownership;
      if(ownership.begin("euph-owner",true)) {
        owned=ownership.getBool("owned",false);
        ownership.end();
      }
      Serial.println("TEST_PAIRING_WINDOW_EXPIRED");
    }
  }
  if(started) ble.tick();
#if defined(EUPHORIA_IDENTITY_TEST) && EUPHORIA_IDENTITY_TEST
  if(started && Serial.available() && Serial.read()=='!') testIdentity();
#endif
  if(owned && WiFi.status()==WL_CONNECTED && !clockStarted) {
    configTime(0,0,"pool.ntp.org","time.nist.gov");
    clockStarted=true;
  }
  if(owned && WiFi.status()==WL_CONNECTED && !serverStarted && sceneReady && identity.configured()) {
    uint8_t digest[32];
    if(!mbedtls_sha256_ret(reinterpret_cast<const uint8_t*>(identity.token()),64,digest,0) && verifier.configure(digest) &&
       server.start(reinterpret_cast<const uint8_t*>(identity.certificate()),strlen(identity.certificate())+1,
                    reinterpret_cast<const uint8_t*>(identity.privateKey()),strlen(identity.privateKey())+1,bootId,8443)) {
      advertisedStrip=settings.isStrip();
      serverStarted=true; Serial.printf("DIAG ms=%lu server=started\n",static_cast<unsigned long>(millis())); if(mdns.start(stableId,advertisedStrip ? ProductType::Strip : ProductType::Lamp,8443,true)) Serial.println("TEST_HTTPS_READY");
      else Serial.println("TEST_MDNS_FAILED");
    } else Serial.println("TEST_HTTPS_FAILED");
    memset(digest,0,sizeof(digest));
  }
  if(WiFi.status()!=WL_CONNECTED && serverStarted) { Serial.printf("DIAG ms=%lu server=stopping wifi=%d\n",static_cast<unsigned long>(millis()),static_cast<int>(WiFi.status())); mdns.stop(); server.stop(); serverStarted=false; }
  if(serverStarted && advertisedStrip!=settings.isStrip()) {
    mdns.stop();
    advertisedStrip=settings.isStrip();
    mdns.start(stableId,advertisedStrip?ProductType::Strip:ProductType::Lamp,8443,true);
  }
  if (serverStarted) server.tickOutput(controller);
  else if (bootWindow) {
    if (owned) server.tickSchedules();
    controller.tick(millis());
  }
  if (uint32_t(millis()-diagnosticsAt)>=30000) {
    diagnosticsAt=millis();
    Serial.printf("DIAG ms=%lu wifi=%d rssi=%ld server=%d heap=%lu min_heap=%lu largest_heap_block=%lu\n",
      static_cast<unsigned long>(diagnosticsAt),static_cast<int>(WiFi.status()),
      static_cast<long>(WiFi.status()==WL_CONNECTED ? WiFi.RSSI() : 0),serverStarted,
      static_cast<unsigned long>(ESP.getFreeHeap()),static_cast<unsigned long>(ESP.getMinFreeHeap()),
      static_cast<unsigned long>(ESP.getMaxAllocHeap()));
  }
  delay(20);
}
