#include "device_management.h"
#include "json_utils.h"
#include <ArduinoJson.h>
#include <Preferences.h>


std::vector<DeviceSettings> DeviceManagement::devices;

void DeviceManagement::begin() {
    loadDevices();
    Serial.println("DeviceManagement initialized");
}

void DeviceManagement::loadDevices() {
    Preferences prefs;
    prefs.begin("devmgmt", true);
    String json = prefs.getString("dev_json", "");
    prefs.end();
    
    if (json.length() == 0) return;
    
    DynamicJsonDocument doc(2048);
    if (deserializeJson(doc, json)) return;
    
    JsonArray arr = doc.as<JsonArray>();
    for (JsonVariant v : arr) {
        DeviceSettings d;
        d.id = String((const char*)v["id"]);
        d.name = String((const char*)v["name"]);
        d.type = String((const char*)v["type"]);
        d.status = String((const char*)v["status"]);
        devices.push_back(d);
    }
}

void DeviceManagement::saveDevices() {
    DynamicJsonDocument doc(2048);
    JsonArray arr = doc.to<JsonArray>();
    
    for (auto &dev : devices) {
        JsonObject o = arr.createNestedObject();
        o["id"] = dev.id;
        o["name"] = dev.name;
        o["type"] = dev.type;
        o["status"] = dev.status;
    }
    
    String out;
    serializeJson(doc, out);
    
    Preferences prefs;
    prefs.begin("devmgmt", false);
    prefs.putString("dev_json", out);
    prefs.end();
}

void DeviceManagement::registerEndpoints(AsyncWebServer &server) {
    
    // List all paired devices
    server.on("/api/devices/list", HTTP_GET, [](AsyncWebServerRequest *req) {
        DynamicJsonDocument doc(1024);
        JsonArray arr = doc.createNestedArray("devices");
        for (auto &dev : devices) {
            JsonObject o = arr.createNestedObject();
            o["id"] = dev.id;
            o["name"] = dev.name;
            o["type"] = dev.type;
            o["status"] = dev.status;
        }
        String json;
        serializeJson(doc, json);
        req->send(200, "application/json", json);
    });

    // Rename device
    server.on("/api/management/device/rename", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(256);
        deserializeJson(doc, (char*)data);
        String id = doc["id"];
        String newName = doc["newName"];
        for (auto &dev : devices) {
            if (dev.id == id) {
                dev.name = newName;
                saveDevices();
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Device renamed"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Device not found"));
    });

    // Reset (factory reset device)
    server.on("/api/device/reset", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(128);
        deserializeJson(doc, (char*)data);
        String id = doc["id"];
        for (auto &dev : devices) {
            if (dev.id == id) {
                dev.status = "reset";
                saveDevices();
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Device reset"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Device not found"));
    });

    // Remove device
    server.on("/api/device/remove", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(128);
        deserializeJson(doc, (char*)data);
        String id = doc["id"];
        for (size_t i = 0; i < devices.size(); i++) {
            if (devices[i].id == id) {
                devices.erase(devices.begin() + i);
                saveDevices();
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Device removed"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Device not found"));
    });
}
