// Integration test runtime: USB setup code, BLE enrollment, HTTPS/WSS and mDNS.
// No LED pins are driven. Production ownership and hardware configuration remain separate.
#include <Arduino.h>
#include <WiFi.h>
#include <esp_system.h>
#include <mbedtls/sha256.h>
#include <mbedtls/x509_crt.h>
#include <mbedtls/pk.h>
#include "../provisioning/device_identity.h"
#include "../provisioning/secure_ble.h"
#include "../provisioning/control_verifier.h"
#include "../provisioning/mdns_advertiser.h"
#include "../foundation/preferences_store.h"
#include "../foundation/preferences_scenes.h"
#include "../foundation/state_https_server.h"
using namespace euphoria;
class NullSink final : public LedSink { public: void write(OutputRgb) override {} };
static NullSink sink; static PreferencesStore store; static PreferencesSceneStore sceneStore;
static Controller controller(store,sink); static SceneRepository scenes(sceneStore); static StateService state(controller);
static SceneApi sceneApi(scenes,state); static ControlVerifier verifier; static StateHttpsServer server(state,verifier,&sceneApi);
static DeviceIdentity identity; static SecureBleProvisioning ble; static MdnsAdvertiser mdns;
static char secret[65]={}, service[24]={}, stableId[13]={}, bootId[17]={};
static size_t length=0; static bool started=false, serverStarted=false, sceneReady=false;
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
  if(esp_read_mac(mac,ESP_MAC_WIFI_STA)!=ESP_OK || !stableIdFromMac(mac,stableId)) { Serial.println("TEST_ERROR: identity unavailable"); return; }
  snprintf(service,sizeof(service),"Euphoria-%s",stableId);
  snprintf(bootId,sizeof(bootId),"%08x%08x",esp_random(),esp_random());
  controller.load(millis()); sceneReady=scenes.load();
  WiFi.mode(WIFI_STA);
  if(identity.load() && WiFi.SSID().length()>0) { WiFi.begin(); started=true; Serial.println("TEST_RECONNECTING"); }
  else Serial.println("TEST_WAITING_FOR_SETUP_CODE");
}
void loop() {
  if(started) ble.tick();
#if defined(EUPHORIA_IDENTITY_TEST) && EUPHORIA_IDENTITY_TEST
  if(started && Serial.available() && Serial.read()=='!') testIdentity();
#endif
  while(!started && Serial.available()) {
    char c=char(Serial.read()); if(c=='\r') continue;
    if(c=='\n') {
      secret[length]='\0';
      if(length==64 && validProvisioningSecret(secret) && ble.begin(service,secret,&identity)) { started=true; Serial.println("TEST_BLE_READY"); }
      else { memset(secret,0,sizeof(secret)); Serial.println("TEST_SETUP_FAILED"); }
      length=0;
    } else if(length<64) secret[length++]=c;
    else { memset(secret,0,sizeof(secret)); length=0; }
  }
  if(WiFi.status()==WL_CONNECTED && !serverStarted && sceneReady && identity.configured()) {
    uint8_t digest[32];
    if(!mbedtls_sha256_ret(reinterpret_cast<const uint8_t*>(identity.token()),64,digest,0) && verifier.configure(digest) &&
       server.start(reinterpret_cast<const uint8_t*>(identity.certificate()),strlen(identity.certificate())+1,
                    reinterpret_cast<const uint8_t*>(identity.privateKey()),strlen(identity.privateKey())+1,bootId,8443)) {
      serverStarted=true; if(mdns.start(stableId,ProductType::Lamp,8443,true)) Serial.println("TEST_HTTPS_READY");
      else Serial.println("TEST_MDNS_FAILED");
    } else Serial.println("TEST_HTTPS_FAILED");
    memset(digest,0,sizeof(digest));
  }
  if(WiFi.status()!=WL_CONNECTED && serverStarted) { mdns.stop(); server.stop(); serverStarted=false; }
  delay(20);
}
