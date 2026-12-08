// USB-assisted BLE/Wi-Fi provisioning test. No LED pins are configured.
// The 64-character random PoP is entered over USB and is never echoed or stored.
// This is a test image, not a release or production ownership mechanism.
#include <Arduino.h>
#include <WiFi.h>
#include <esp_system.h>
#include "../provisioning/secure_ble.h"

static euphoria::SecureBleProvisioning provisioner;
static char secret[65] = {};
static size_t length = 0;
static bool started = false;
static char serviceName[24] = {};

void setup() {
  Serial.begin(115200);
  uint8_t mac[6] = {};
  if (esp_read_mac(mac, ESP_MAC_WIFI_STA) != ESP_OK) { Serial.println("TEST_ERROR: identity unavailable"); return; }
  snprintf(serviceName, sizeof(serviceName), "Euphoria-%02X%02X%02X%02X%02X%02X", mac[0],mac[1],mac[2],mac[3],mac[4],mac[5]);
  WiFi.onEvent([](WiFiEvent_t event, WiFiEventInfo_t) {
    if (event == ARDUINO_EVENT_WIFI_STA_GOT_IP) Serial.println("TEST_WIFI_CONNECTED");
    else if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) Serial.println("TEST_WIFI_DISCONNECTED");
  });
  Serial.println("TEST_WAITING_FOR_SETUP_CODE");
}

void loop() {
  if (started) provisioner.tick();
  while (!started && Serial.available() > 0) {
    char c = static_cast<char>(Serial.read());
    if (c == '\r') continue;
    if (c == '\n') {
      secret[length] = '\0';
      if (length == 64 && euphoria::validProvisioningSecret(secret) && serviceName[0] &&
          provisioner.begin(serviceName, secret)) {
        started = true;
        Serial.println("TEST_BLE_READY");
      } else {
        volatile char* wipe = secret; for (size_t i=0;i<sizeof(secret);i++) wipe[i]=0;
        Serial.println("TEST_SETUP_FAILED");
      }
      length=0;
    } else if (length < 64) secret[length++] = c;
    else { volatile char* wipe=secret; for(size_t i=0;i<sizeof(secret);i++) wipe[i]=0; length=0; }
  }
  delay(20);
}
