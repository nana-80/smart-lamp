#include "secure_ble.h"
#include <string.h>

namespace euphoria {
const char* const PROVISIONING_SERVICE_UUID = "e7f10001-7d8b-4f45-9b42-236837c40100";
bool validProvisioningSecret(const char* secret) {
  if (!secret || strnlen(secret, 65) != 64) return false;
  for (size_t i = 0; i < 64; ++i) {
    const char c = secret[i];
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
  }
  return true;
}
}

#if defined(EUPHORIA_ENABLE_BLE_PROVISIONING) && EUPHORIA_ENABLE_BLE_PROVISIONING
#include <WiFi.h>
#include <esp32-hal-bt.h>
#include <wifi_provisioning/manager.h>
#include <wifi_provisioning/scheme_ble.h>
#include "device_identity.h"
#include <ArduinoJson.h>
#include <mbedtls/md.h>
namespace euphoria {
static const char* enrollmentSecret=nullptr;
static esp_err_t enrollmentRequest(uint32_t, const uint8_t* input, ssize_t inputLength, uint8_t** output, ssize_t* outputLength, void* context) {
  DeviceIdentity* identity=static_cast<DeviceIdentity*>(context);
  if(!identity || !enrollmentSecret || !input || inputLength<4 || inputLength>7 || memcmp(input,"v1:",3)!=0 || !output || !outputLength) return ESP_FAIL;
  size_t offset=0; for(ssize_t i=3;i<inputLength;i++) { if(input[i]<'0' || input[i]>'9') return ESP_FAIL; offset=offset*10+(input[i]-'0'); }
  if(!identity->createIfMissing()) return ESP_FAIL;
  DynamicJsonDocument document(3072);
  document["version"]=1; document["hostname"]=identity->hostname(); document["certificate"]=identity->certificate(); document["token"]=identity->token();
  mbedtls_md_context_t mac; mbedtls_md_init(&mac); unsigned char digest[32];
  int rc=mbedtls_md_setup(&mac,mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),1);
  if(!rc) rc=mbedtls_md_hmac_starts(&mac,reinterpret_cast<const unsigned char*>(enrollmentSecret),64);
  const char* fields[]={identity->hostname(),identity->certificate(),identity->token()};
  for(size_t i=0;!rc && i<3;i++) { if(i) rc=mbedtls_md_hmac_update(&mac,reinterpret_cast<const unsigned char*>("\n"),1); if(!rc) rc=mbedtls_md_hmac_update(&mac,reinterpret_cast<const unsigned char*>(fields[i]),strlen(fields[i])); }
  if(!rc) rc=mbedtls_md_hmac_finish(&mac,digest); mbedtls_md_free(&mac); if(rc) return ESP_FAIL;
  char tag[65]; const char* hex="0123456789abcdef"; for(size_t i=0;i<32;i++){tag[2*i]=hex[digest[i]>>4];tag[2*i+1]=hex[digest[i]&15];} tag[64]='\0'; memset(digest,0,sizeof(digest)); document["mac"]=tag;
  size_t length=measureJson(document); if(!length || length>3071) return ESP_FAIL;
  if(offset>=length) return ESP_FAIL;
  char* encoded=static_cast<char*>(malloc(length+1)); if(!encoded) return ESP_ERR_NO_MEM;
  serializeJson(document,encoded,length+1); size_t chunk=min(size_t(128),length-offset);
  *output=static_cast<uint8_t*>(malloc(chunk+1)); if(!*output) {free(encoded);return ESP_ERR_NO_MEM;}
  (*output)[0]=offset+chunk<length ? '1' : '0'; memcpy(*output+1,encoded+offset,chunk);
  memset(encoded,0,length); free(encoded); *outputLength=chunk+1; return ESP_OK;
}
static portMUX_TYPE failureLock = portMUX_INITIALIZER_UNLOCKED;
static bool resetPending = false;
static uint32_t failureAt = 0;
static void provisionEvent(void*, wifi_prov_cb_event_t event, void*) {
  if (event != WIFI_PROV_CRED_FAIL) return;
  const uint32_t now = millis();
  portENTER_CRITICAL(&failureLock); failureAt = now; resetPending = true; portEXIT_CRITICAL(&failureLock);
}
bool SecureBleProvisioning::begin(const char* serviceName, const char* secret, DeviceIdentity* identity) {
  if (initialised_ || !serviceName || strnlen(serviceName, 33) == 0 ||
      strnlen(serviceName, 33) > 32 || !validProvisioningSecret(secret)) return false;
  // Link Arduino's Bluetooth HAL so its strong btInUse() prevents initArduino
  // from irreversibly releasing controller memory before the BLE manager starts.
  // The manager itself initialises and enables the controller.
  (void)btStarted();
  if (!WiFi.mode(WIFI_STA)) return false;
  wifi_prov_mgr_config_t config = {};
  config.scheme = wifi_prov_scheme_ble;
  config.scheme_event_handler = WIFI_PROV_EVENT_HANDLER_NONE;
  config.app_event_handler.event_cb = provisionEvent;
  config.app_event_handler.user_data = nullptr;
  if (wifi_prov_mgr_init(config) != ESP_OK) return false;
  enrollmentSecret=secret;
  initialised_ = true;
  bool provisioned = false;
  // ESP-IDF expects UUID bytes least-significant first.
  uint8_t serviceUuid[16] = {0x00,0x01,0xc4,0x37,0x68,0x23,0x42,0x9b,0x45,0x4f,0x8b,0x7d,0x01,0x00,0xf1,0xe7};
  if ((identity && wifi_prov_mgr_endpoint_create("euphoria-id") != ESP_OK) ||
      wifi_prov_scheme_ble_set_service_uuid(serviceUuid) != ESP_OK ||
      wifi_prov_mgr_is_provisioned(&provisioned) != ESP_OK || provisioned ||
      wifi_prov_mgr_start_provisioning(WIFI_PROV_SECURITY_1, secret, serviceName, nullptr) != ESP_OK ||
      (identity && wifi_prov_mgr_endpoint_register("euphoria-id",enrollmentRequest,identity) != ESP_OK)) {
    wifi_prov_mgr_deinit(); enrollmentSecret=nullptr; initialised_ = false; return false;
  }
  return true;
}
void SecureBleProvisioning::tick() {
  if (!initialised_) return;
  bool due = false; const uint32_t now = millis();
  portENTER_CRITICAL(&failureLock);
  if (resetPending && uint32_t(now - failureAt) >= 15000) { resetPending = false; due = true; }
  portEXIT_CRITICAL(&failureLock);
  if (due) wifi_prov_mgr_reset_sm_state_on_failure();
}
void SecureBleProvisioning::stop() {
  if (!initialised_) return;
  wifi_prov_mgr_stop_provisioning();
  wifi_prov_mgr_deinit();
  enrollmentSecret=nullptr;
  initialised_ = false;
  portENTER_CRITICAL(&failureLock); resetPending = false; portEXIT_CRITICAL(&failureLock);
}
}
#endif
