// Link-size fixture only. Never flash: it has no provisioned identity or LED driver.
#include <Arduino.h>
#include "../foundation/preferences_store.h"
#include "../foundation/preferences_scenes.h"
#include "../foundation/state_https_server.h"
#include "../provisioning/secure_ble.h"
#include "../provisioning/device_identity.h"
using namespace euphoria;
class NullSink : public LedSink { public: void write(OutputRgb) override {} };
static PreferencesStore store;
static PreferencesSceneStore sceneStore;
static NullSink sink;
static Controller controller(store, sink);
static SceneRepository scenes(sceneStore);
static StateService state(controller);
static SceneApi sceneApi(scenes, state);
static ControlVerifier verifier;
static StateHttpsServer server(state, verifier, &sceneApi);
static SecureBleProvisioning ble;
static DeviceIdentity identity;
volatile bool measureLinkage = false;
static char secret[65];
static uint8_t cert[512], key[512];
static char bootId[65];
void setup() {
  // Keep the BLE and HTTPS handlers in the link without starting either service.
  if (measureLinkage) {
    Serial.readBytes(secret, 64);
    Serial.readBytes(bootId, 64);
    const size_t certLength = Serial.readBytes(reinterpret_cast<char*>(cert), sizeof(cert));
    const size_t keyLength = Serial.readBytes(reinterpret_cast<char*>(key), sizeof(key));
    ble.begin(bootId, secret, &identity);
    server.start(cert, certLength, key, keyLength, bootId, 443);
    ble.stop();
    server.stop();
  }
}
void loop() { delay(1000); }
