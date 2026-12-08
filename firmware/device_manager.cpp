#include "device_manager.h"
#include "json_utils.h"
#include "hardware_interface.h"
#include <WiFi.h>
#include "lamp_controller.h"
#include <Preferences.h>



const char *DeviceManager::PREF_NS = "devmgr";
const char *DeviceManager::PREF_KEY = "devices_json";

DeviceManager::DeviceManager() {}





void DeviceManager::begin(AsyncWebServer &server) {
  //Preferences prefs;
  //prefs.begin("devmgr", false);
  //prefs.clear();   // ⚠️ wipes stored devices
  //prefs.end();  

  loadFromPrefs();
  server.on("/api/discover", HTTP_GET, [this](AsyncWebServerRequest *request){
    DynamicJsonDocument doc(256);
    doc["type"] = "AkroLamp";
    doc["model"] = "SmartLamp_V1";
    doc["version"] = "1.0.0";
    doc["id"] = get_device_id();

  
    String deviceName = "Smart Lamp";
    int idx = findIndexById(get_device_id());
    if (idx >= 0) deviceName = devices[idx].name;

    doc["name"] = deviceName;
    doc["ip"] = WiFi.localIP().toString();

    String out;
    serializeJson(doc, out);
    request->send(200, "application/json", out);
  });

  
 // POST /api/device/add  JSON { "id":"...","name":"..." }
  server.on("/api/device/add", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t, size_t) {
      String body;
      for (size_t i = 0; i < len; i++) body += (char)data[i];

      DynamicJsonDocument doc(256);
      DeserializationError err = deserializeJson(doc, body);
      if (err) {
        request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
        return;
      }

      String id = doc["id"] | "";
      String name = doc["name"] | "";
      if (id == "" || name == "") {
        request->send(400, "application/json", "{\"error\":\"Missing fields\"}");
        return;
      }

      int idx = findIndexById(id);
      if (idx >= 0) {
        // Already exists
        request->send(200, "application/json", "{\"status\":\"exists\",\"message\":\"Device already added\"}");
        return;
      }

      bool ok = addOrUpdateDevice(id, name, WiFi.localIP().toString());
      if (ok) {
        request->send(200, "application/json", "{\"status\":\"success\",\"message\":\"Device added successfully\"}");
      } else {
        request->send(500, "application/json", "{\"error\":\"Failed to add device\"}");
      }
  });



 
  // POST /api/device/rename  JSON { "id":"...","name":"..." }
  server.on("/api/device/rename", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
        [this](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
          String body;
          for (size_t i = 0; i < len; i++) body += (char)data[i];
          Serial.println("[DeviceManager] Received rename request:");
          Serial.println(body);

          DynamicJsonDocument doc(256);
          DeserializationError err = deserializeJson(doc, body);
          if (err) {
            Serial.printf("JSON parse error: %s\n", err.c_str());
            request->send(400, "application/json", "{\"error\":\"Invalid JSON\"}");
            return;
          }

          // Extract fields safely
          const char* idChar = doc["id"];
          const char* nameChar = doc["name"];
          if (!idChar || !nameChar) {
            request->send(400, "application/json", "{\"error\":\"Missing id or name\"}");
            return;
          }

          String id = String(idChar);
          String name = String(nameChar);
          Serial.printf("Parsed id=%s, name=%s\n", id.c_str(), name.c_str());

          // Try rename
          bool ok = renameDevice(id, name);
          if (ok) {
            request->send(200, "application/json", "{\"status\":\"success\",\"message\":\"Device renamed\"}");
            LampControl::syncFromDevices(getAllDevices());
          } else {
            request->send(404, "application/json", "{\"error\":\"Device not found\"}");
          }
        }
      );


  // POST /api/device/unlink  JSON { "id":"..." }
  server.on("/api/device/unlink", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t, size_t) {
      DynamicJsonDocument doc(256);
      if (deserializeJson(doc, data, len)) { request->send(400, "application/json", "{\"error\":\"Invalid json\"}"); return; }
      String id = doc["id"] | "";
      if (id=="") { request->send(400, "application/json", "{\"error\":\"Missing id\"}"); return; }
      bool ok = unlinkDevice(id);
      request->send(ok?200:404, "application/json", ok? "{\"status\":\"success\",\"message\":\"Device unlinked\"}":"{\"error\":\"Device not found or not linked\"}");
  });

  // POST /api/device/remove  JSON { "id":"..." }
  server.on("/api/device/remove", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t, size_t) {
      DynamicJsonDocument doc(256);
      if (deserializeJson(doc, data, len)) { request->send(400, "application/json", "{\"error\":\"Invalid json\"}"); return; }
      String id = doc["id"] | "";
      if (id=="") { request->send(400, "application/json", "{\"error\":\"Missing id\"}"); return; }
      bool ok = removeDevice(id);
      request->send(ok?200:404, "application/json", ok? "{\"status\":\"success\",\"message\":\"Device removed\"}":"{\"error\":\"Device not found\"}");
  });

  // GET /api/device/test?id=...
  server.on("/api/device/test", HTTP_GET, [this](AsyncWebServerRequest *request){
    if (!request->hasParam("id")) { request->send(400, "application/json", "{\"error\":\"Missing id\"}"); return; }
    String id = request->getParam("id")->value();
    // if local, toggle or ping local lamp
    if (id == get_device_id()) {
      // quick blink to show test (apply small effect)
      setLampPowerLocal(false); delay(150); setLampPowerLocal(true);
      request->send(200, "application/json", "{\"status\":\"success\",\"message\":\"Test applied locally\"}");
      return;
    }
    // otherwise return remote id (hub can use this)
    DynamicJsonDocument doc(256);
    JsonArray arr = doc.createNestedArray("remote_ids");
    arr.add(id);
    String out; serializeJson(doc, out);
    request->send(200, "application/json", out);
  });


}

// ----------------- storage & helpers -----------------

void DeviceManager::loadFromPrefs() {
  devices.clear();
  Preferences prefs;
  prefs.begin(PREF_NS, true);
  String json = prefs.getString(PREF_KEY, "");
  prefs.end();
  if (json.length() == 0) return;
  DynamicJsonDocument doc(2048);
  if (deserializeJson(doc, json)) return;
  JsonArray arr = doc.as<JsonArray>();
  for (JsonVariant v : arr) {
    Device d;
    d.id = String((const char*)v["id"]);
    d.name = String((const char*)v["name"]);
    d.ip = String((const char*)v["ip"]);
    d.roomId = String((const char*)v["roomId"]);
    devices.push_back(d);
  }
}

void DeviceManager::persistToPrefs() {
  DynamicJsonDocument doc(2048);
  JsonArray arr = doc.to<JsonArray>();
  for (auto &d : devices) {
    JsonObject o = arr.createNestedObject();
    o["id"] = d.id;
    o["name"] = d.name;
    o["ip"] = d.ip;
    o["roomId"] = d.roomId;
  }
  String out; serializeJson(doc, out);
  Preferences prefs;
  prefs.begin(PREF_NS, false);
  prefs.putString(PREF_KEY, out);
  prefs.end();
}

int DeviceManager::findIndexById(const String &id) {
  for (size_t i = 0; i < devices.size(); ++i) if (devices[i].id == id) return (int)i;
  return -1;
}

bool DeviceManager::addOrUpdateDevice(const String &id, const String &name, const String &ip) {
  int idx = findIndexById(id);
  if (idx >= 0) {
    devices[idx].name = name;
    devices[idx].ip = ip;
  } else {
    Device d; d.id = id; d.name = name; d.ip = ip; d.roomId = "";
    devices.push_back(d);
  }
  persistToPrefs();
  return true;
}

bool DeviceManager::removeDevice(const String &id) {
  int idx = findIndexById(id);
  if (idx < 0) return false;
  devices.erase(devices.begin() + idx);
  persistToPrefs();
  extern LampControl lampControl;
  lampControl.syncFromDevices(devices);
  return true;
}

bool DeviceManager::renameDevice(const String &id, const String &name) {
  int idx = findIndexById(id);
  if (idx < 0) return false;
  devices[idx].name = name;
  persistToPrefs();
  return true;
}

bool DeviceManager::linkDeviceToRoom(const String &id, const String &roomId) {
  int idx = findIndexById(id);
  if (idx < 0) return false;
  devices[idx].roomId = roomId;
  persistToPrefs();
  return true;
}

bool DeviceManager::unlinkDevice(const String &id) {
  int idx = findIndexById(id);
  if (idx < 0) return false;
  devices[idx].roomId = "";
  persistToPrefs();
  return true;
}

bool DeviceManager::listDevices(JsonArray &outArray) {
  for (auto &d : devices) {
    JsonObject o = outArray.createNestedObject();
    o["id"] = d.id;
    o["name"] = d.name;
    o["ip"] = d.ip;
    o["roomId"] = d.roomId;
  }
  return true;
}

bool DeviceManager::getDevice(const String &id, JsonObject &outObj) {
  int idx = findIndexById(id);
  if (idx < 0) return false;
  outObj["id"] = devices[idx].id;
  outObj["name"] = devices[idx].name;
  outObj["ip"] = devices[idx].ip;
  outObj["roomId"] = devices[idx].roomId;
  return true;
}

const std::vector<Device>& DeviceManager::getAllDevices() const {
    return devices;
}

