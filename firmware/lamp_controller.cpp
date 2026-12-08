#include "lamp_controller.h"
#include "json_utils.h"
#include "hardware_interface.h"
#include "device_manager.h"
#include <ArduinoJson.h>
#include "schedule_manager.h"
#include "effects_manager.h"


std::vector<Lamp> LampControl::lamps;

void LampControl::begin() {
    Serial.println("LampControl initialized");

    
}

void LampControl::syncFromDevices(const std::vector<Device>& devices) {
    std::vector<Lamp> newLamps;

    for (const auto& d : devices) {
        // Check if this lamp already exists in memory
        auto existing = std::find_if(lamps.begin(), lamps.end(), [&](const Lamp& l) {
            return l.id == d.id;
        });

        Lamp l;
        l.id = d.id;
        l.name = d.name;
        l.room = d.roomId;
        l.isOn = getLampPowerStateLocal();

        // Preserve previous lamp state if it exists
        if (existing != lamps.end()) {
            l.color = existing->color;
            l.brightness = existing->brightness;
        } else {
            // Default for new lamps only
            l.color = "#FFFFFF";
            l.brightness = 50;
        }

        newLamps.push_back(l);
    }

    lamps = newLamps;
    Serial.printf("[LampControl] Synced %d lamps (preserved brightness/color)\n", lamps.size());
}

    Lamp LampControl::findLampById(const String &id) {
        for (auto &lamp : lamps) {
            if (lamp.id == id) return lamp;
        }
        // Return an empty lamp if not found
        return Lamp();
    }

   
void LampControl::handleColorChange() {
  // Stop any active effect when color/scene is manually applied
  if (EffectsManager::isEffectActive()) {
    EffectsManager::pauseEffectVisualOnly();
    Serial.println("🎨 Color change detected - stopping active effect");
  }
}


// In lamp_controller.cpp - keep default value here only
void LampControl::applyLampState(Lamp &lamp, bool fromSchedule /* = false */) {
    static unsigned long lastUpdate = 0;
    unsigned long now = millis();
    
    if (!fromSchedule && now - lastUpdate < 120) {
        Serial.println("⏸️  Debouncing - skipping rapid update");
        return;
    }
    lastUpdate = now;

    Serial.printf("🎯 APPLYING LAMP STATE (%s):\n", fromSchedule ? "SCHEDULE" : "MANUAL");
    
    if (lamp.id == get_device_id()) {
        // FIXED: Only stop effect when power turns off
        if (!lamp.isOn && EffectsManager::isEffectActive()) {
            EffectsManager::pauseEffectVisualOnly();
            Serial.println("💡 Power off - stopping effect");
        }
        
        // Apply power state
        setLampPowerLocal(lamp.isOn);
        
        if (lamp.isOn) {
            setLampBrightnessLocal(lamp.brightness);
            
            if (lamp.color.length() == 7 && lamp.color[0] == '#') {
                long colorValue = strtol(lamp.color.substring(1).c_str(), NULL, 16);
                uint8_t r = (colorValue >> 16) & 0xFF;
                uint8_t g = (colorValue >> 8) & 0xFF;
                uint8_t b = colorValue & 0xFF;
                
                setLampColorLocal(r, g, b);
                
                // FIXED: Only handle color change when NOT in effect mode
                if (!fromSchedule && !EffectsManager::isEffectActive()) {
                    handleColorChange();
                }
            }
        }
    } else {
        Serial.println("❌ This is not the local lamp - skipping hardware control");
    }
}



void LampControl::applyAction(const String &lampId, const String &action) {
    for (auto &lamp : lamps) {
        if (lamp.id == lampId) {
            Serial.printf("Applying action '%s' to lamp '%s'\n", action.c_str(), lampId.c_str());
            if (action == "on") {
                lamp.isOn = true;
            } else if (action == "off") {
                lamp.isOn = false;
            } else if (action == "toggle") {
                lamp.isOn = !lamp.isOn;
            }
            applyLampState(lamp, false);
            return;
        }
    }
}

void LampControl::registerEndpoints(AsyncWebServer &server) {
    
   
    // Get all lamps
       // Get all lamps
        server.on("/api/lamps", HTTP_GET, [](AsyncWebServerRequest *req) {
            DynamicJsonDocument doc(2048);
            JsonArray arr = doc.createNestedArray("lamps");

            for (auto &lamp : lamps) {
                // ✅ CRITICAL: Always read actual hardware state for local lamp
                if (lamp.id == get_device_id()) {
                    lamp.isOn = getLampPowerStateLocal(); // Get real hardware state
                }
                
                JsonObject obj = arr.createNestedObject();
                obj["id"] = lamp.id;
                obj["name"] = lamp.name;
                obj["color"] = lamp.color;
                obj["brightness"] = lamp.brightness;
                obj["isOn"] = lamp.isOn; // This now has actual hardware state
                obj["room"] = lamp.room;
            }

            String json;
            serializeJson(doc, json);
            req->send(200, "application/json", json);
        });


        // Get details of one lamp
        server.on("/api/lamp", HTTP_GET, [](AsyncWebServerRequest *req) {
            if (!req->hasParam("id")) {
                req->send(400, "application/json", JsonUtils::makeError("Missing lamp ID"));
                return;
            }
            String id = req->getParam("id")->value();
            DynamicJsonDocument doc(512);

            for (auto &lamp : lamps) {
                if (lamp.id == id) {
                    // ✅ CRITICAL: Read ACTUAL hardware state for local lamp
                    if (lamp.id == get_device_id()) {
                        lamp.isOn = getLampPowerStateLocal(); // Get real hardware state
                    }
                    
                    doc["id"] = lamp.id;
                    doc["name"] = lamp.name;
                    doc["color"] = lamp.color;
                    doc["brightness"] = lamp.brightness;
                    doc["isOn"] = lamp.isOn; // This now has actual hardware state
                    doc["room"] = lamp.room;

                    String json;
                    serializeJson(doc, json);
                    req->send(200, "application/json", json);
                    return;
                }
            }
            req->send(404, "application/json", JsonUtils::makeError("Lamp not found"));
        });

    
  
       //Toggle light on and off
    server.on("/api/lamp/toggle", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
        [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
            DynamicJsonDocument doc(256);
            DeserializationError err = deserializeJson(doc, (char*)data);
            if (err) {
                req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
                return;
            }

            String id = doc["id"];
            bool isOn = doc["isOn"];  // ✅ Change 'state' to 'isOn'
            
            Serial.printf("🔄 TOGGLE REQUEST - ID: %s, Requested isOn: %s\n", 
                        id.c_str(), isOn ? "ON" : "OFF");

            for (auto &lamp : lamps) {
                if (lamp.id == id) {
                    Serial.printf("💡 Before toggle - Lamp isOn: %s\n", lamp.isOn ? "ON" : "OFF");
                    
                    lamp.isOn = isOn;  // ✅ Change 'state' to 'isOn'
                    applyLampState(lamp, false);
                    
                    // Read back actual hardware state
                    bool actualIsOn = getLampPowerStateLocal();  // ✅ Better variable name
                    Serial.printf("⚡ After applyLampState - Hardware isOn: %s\n", actualIsOn ? "ON" : "OFF");
                    
                    // Update lamp with actual hardware state
                    lamp.isOn = actualIsOn;  // ✅ Change 'actualState' to 'actualIsOn'

                    DynamicJsonDocument res(256);
                    res["status"] = "success";
                    res["message"] = "Lamp toggled";
                    res["isOn"] = actualIsOn; // ✅ Consistent

                    String json;
                    serializeJson(res, json);
                    req->send(200, "application/json", json);
                    return;
                }
            }

            req->send(404, "application/json", JsonUtils::makeError("Lamp not found"));
        });

    // Update color, brightness, or scene
        server.on("/api/lamp/update", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
        [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
            Serial.printf("📡 POST /api/lamp/update called\n");
            
            String body;
            for (size_t i = 0; i < len; i++) body += (char)data[i];
            Serial.printf("📦 Raw data: %s\n", body.c_str());
            
            DynamicJsonDocument doc(512);
            DeserializationError error = deserializeJson(doc, (char*)data);
            
            if (error) {
                Serial.printf("❌ JSON parse error: %s\n", error.c_str());
                req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
                return;
            }
            
            String id = doc["id"] | "";
            int brightness = doc["brightness"] | -1;
            String scene = doc["scene"] | "";
            String colorValue = "";

            // Handle color field - check what format we're receiving
            if (doc.containsKey("color")) {
                if (doc["color"].is<const char*>()) {
                    // It's a string (hex format)
                    colorValue = doc["color"].as<const char*>();
                    Serial.printf("🎨 Received color as string: %s\n", colorValue.c_str());
                } else if (doc["color"].is<JsonArray>()) {
                    // It's an RGB array - convert to hex
                    JsonArray colorArray = doc["color"];
                    if (colorArray.size() == 3) {
                        uint8_t r = colorArray[0];
                        uint8_t g = colorArray[1];
                        uint8_t b = colorArray[2];
                        char hexBuffer[8];
                        snprintf(hexBuffer, sizeof(hexBuffer), "#%02X%02X%02X", r, g, b);
                        colorValue = String(hexBuffer);
                        Serial.printf("🎨 Converted RGB array to hex: [%d,%d,%d] -> %s\n", r, g, b, colorValue.c_str());
                    }
                }
            }

            

            Serial.printf("🔍 Final parsed values - ID: %s, Color: %s, Brightness: %d\n", 
                        id.c_str(), colorValue.c_str(), brightness);
            
            for (auto &lamp : lamps) {
                if (lamp.id == id) {
                    Serial.printf("✅ Updating lamp: %s\n", id.c_str());
                    
                    if (colorValue != "") {
                        lamp.color = colorValue;
                        Serial.printf("   - Color stored as: %s\n", lamp.color.c_str());
                    }
                    if (brightness >= 0) {
                        lamp.brightness = brightness;
                        Serial.printf("   - Brightness stored as: %d\n", brightness);
                    }
                    if (scene != "") {
                        lamp.scene = scene;
                    }
                    
                    applyLampState(lamp, false);
                    req->send(200, "application/json", JsonUtils::makeResponse("success", "Lamp updated"));
                    return;
                }
            }
            
            Serial.printf("❌ Lamp not found: %s\n", id.c_str());
            req->send(404, "application/json", JsonUtils::makeError("Lamp not found"));
        });
}
