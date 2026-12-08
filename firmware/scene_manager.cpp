#include "scene_manager.h"
#include <Preferences.h>
#include <ArduinoJson.h>
#include "json_utils.h"
#include "hardware_interface.h"
#include "lamp_controller.h"

// External dependencies
extern LampControl lampControl;
extern AsyncWebServer server;

// Define static constants
const char* SceneManager::PREF_NS = "scenes";
const char* SceneManager::PREF_KEY = "scenes_data";

SceneManager::SceneManager() {}

void SceneManager::begin() {
  loadFromPrefs();
  initializeDefaultScenes();
  registerEndpoints();
}

// ---------------- Persistence ----------------

void SceneManager::persistToPrefs() {
  DynamicJsonDocument doc(12 * 1024);
  JsonArray arr = doc.createNestedArray("scenes");
  for (auto &s : scenes) {
    JsonObject so = arr.createNestedObject();
    so["id"] = s.id;
    so["name"] = s.name;
    so["brightness"] = s.brightness;
    so["color"] = s.color;
    JsonArray lampIds = so.createNestedArray("lampIds");
    for (auto &lampId : s.lampIds) {
      lampIds.add(lampId);
    }
  }
  String out;
  serializeJson(doc, out);

  Preferences prefs;
  prefs.begin(SceneManager::PREF_NS, false);
  prefs.putString(SceneManager::PREF_KEY, out);
  prefs.end();
}

void SceneManager::loadFromPrefs() {
  scenes.clear();
  Preferences prefs;
  prefs.begin(SceneManager::PREF_NS, true);
  String json = prefs.getString(SceneManager::PREF_KEY, "");
  prefs.end();
  if (json.length() == 0) return;

  DynamicJsonDocument doc(12 * 1024);
  DeserializationError err = deserializeJson(doc, json);
  if (err) return;

  JsonArray arr = doc["scenes"].as<JsonArray>();
  for (JsonVariant v : arr) {
    JsonObject so = v.as<JsonObject>();
    Scene s;
    s.id = so["id"].as<String>();
    s.name = so["name"].as<String>();
    s.brightness = so["brightness"] | 100;
    s.color = so["color"] | "#FFFFFF";
    
    if (so.containsKey("lampIds")) {
      JsonArray lampIds = so["lampIds"].as<JsonArray>();
      for (JsonVariant lampId : lampIds) {
        s.lampIds.push_back(lampId.as<String>());
      }
    }
    scenes.push_back(s);
  }
}

// ---------------- Core Operations ----------------

bool SceneManager::addScene(const Scene &scene) {
  // Avoid duplicate IDs
  for (auto &s : scenes) if (s.id == scene.id) return false;
  scenes.push_back(scene);
  persistToPrefs();
  return true;
}

// In SceneManager class - add this method
void SceneManager::initializeDefaultScenes() {
  if (scenes.size() == 0) {
    Serial.println("⚡ Initializing default scenes...");
    
    // Sunset
    Scene sunset;
    sunset.id = "sunset";
    sunset.name = "Sunset";
    sunset.color = "#FF6B6B";
    sunset.brightness = 80;
    scenes.push_back(sunset);
    
    // Ocean
    Scene ocean;
    ocean.id = "ocean";
    ocean.name = "Ocean";
    ocean.color = "#4ECDC4";
    ocean.brightness = 70;
    scenes.push_back(ocean);
    
    // Romantic
    Scene romantic;
    romantic.id = "romantic";
    romantic.name = "Romantic";
    romantic.color = "#FF9A8B";
    romantic.brightness = 60;
    scenes.push_back(romantic);
    
    // Purple Dream
    Scene purpleDream;
    purpleDream.id = "purple-dream";
    purpleDream.name = "Purple Dream";
    purpleDream.color = "#667eea";
    purpleDream.brightness = 75;
    scenes.push_back(purpleDream);
    
    // Pink Party
    Scene pinkParty;
    pinkParty.id = "pink-party";
    pinkParty.name = "Pink Party";
    pinkParty.color = "#f093fb";
    pinkParty.brightness = 90;
    scenes.push_back(pinkParty);
    
    // Blue Focus
    Scene blueFocus;
    blueFocus.id = "blue-focus";
    blueFocus.name = "Blue Focus";
    blueFocus.color = "#4facfe";
    blueFocus.brightness = 85;
    scenes.push_back(blueFocus);
    
    // Green Relax
    Scene greenRelax;
    greenRelax.id = "green-relax";
    greenRelax.name = "Green Relax";
    greenRelax.color = "#43e97b";
    greenRelax.brightness = 65;
    scenes.push_back(greenRelax);
    
    // Golden Hour
    Scene goldenHour;
    goldenHour.id = "golden-hour";
    goldenHour.name = "Golden Hour";
    goldenHour.color = "#fa709a";
    goldenHour.brightness = 75;
    scenes.push_back(goldenHour);
    
    // Soft Morning
    Scene softMorning;
    softMorning.id = "soft-morning";
    softMorning.name = "Soft Morning";
    softMorning.color = "#a8edea";
    softMorning.brightness = 50;
    scenes.push_back(softMorning);
    
    persistToPrefs();
    Serial.printf("✅ Initialized %d default scenes\n", scenes.size());
    
    // Log all scenes for verification
    for (auto &scene : scenes) {
      Serial.printf("   - %s: %s (Brightness: %d%%) \n", 
                   scene.id.c_str(), scene.name.c_str(), scene.brightness);
    }
  } else {
    Serial.printf("✅ Already have %d scenes loaded\n", scenes.size());
  }
}

bool SceneManager::updateScene(const String &id, const Scene &scene) {
  for (auto &s : scenes) {
    if (s.id == id) {
      s = scene;
      persistToPrefs();
      return true;
    }
  }
  return false;
}

bool SceneManager::deleteScene(const String &id) {
  for (auto it = scenes.begin(); it != scenes.end(); ++it) {
    if (it->id == id) {
      scenes.erase(it);
      persistToPrefs();
      return true;
    }
  }
  return false;
}

// ---------------- Scene Activation ----------------

bool SceneManager::activateScene(const String &sceneId, const String &targetLampId) {
  Serial.printf("🎭 ACTIVATE SCENE - Scene: %s, Target Lamp: %s\n", sceneId.c_str(), targetLampId.c_str());
  
  // Find the scene
  Scene* scene = nullptr;
  for (auto &s : scenes) {
    if (s.id == sceneId) {
      scene = &s;
      break;
    }
  }
  
  if (!scene) {
    Serial.printf("❌ Scene not found: %s\n", sceneId.c_str());
    return false;
  }

  Serial.printf("✅ Scene found: %s (Color: %s, Brightness: %d)\n", 
                scene->name.c_str(), scene->color.c_str(), scene->brightness);

  // Apply scene to specific lamp
  bool success = applySceneToLamp(*scene, targetLampId);
  
  if (success) {
    Serial.printf("✅ Scene applied successfully to lamp: %s\n", targetLampId.c_str());
  } else {
    Serial.printf("❌ Failed to apply scene to lamp: %s\n", targetLampId.c_str());
  }
  
  return success;
}

bool SceneManager::applySceneToLamp(const Scene &scene, const String &lampId) {
  // Find the lamp in LampControl (using same lamp IDs)
  Lamp lamp = lampControl.findLampById(lampId);
  
  if (lamp.id.length() == 0) {
    Serial.printf("❌ Lamp not found for scene application: %s\n", lampId.c_str());
    return false;
  }

  Serial.printf("💡 Applying scene to lamp: %s (%s)\n", lampId.c_str(), lamp.name.c_str());
  
  // Update lamp state with scene settings
  lamp.isOn = true; // Scenes typically turn lamp on
  lamp.brightness = scene.brightness;
  lamp.color = scene.color;
  
  // Apply the state using LampControl's method
  lampControl.applyLampState(lamp, false);
  
  Serial.printf("✅ Scene applied - Lamp: %s, Color: %s, Brightness: %d\n", 
                lampId.c_str(), scene.color.c_str(), scene.brightness);
  
  return true;
}

// ---------------- HTTP Endpoints ----------------

void SceneManager::registerEndpoints() {
  // List all scenes
  server.on("/api/scenes", HTTP_GET, [this](AsyncWebServerRequest *req){
    Serial.println("📋 GET /api/scenes");
    
    DynamicJsonDocument doc(4096);
    JsonArray arr = doc.createNestedArray("scenes");
    
    for (auto &scene : scenes) {
      JsonObject obj = arr.createNestedObject();
      obj["id"] = scene.id;
      obj["name"] = scene.name;
      obj["color"] = scene.color;
      obj["brightness"] = scene.brightness;
      
      JsonArray lampIds = obj.createNestedArray("lampIds");
      for (auto &lampId : scene.lampIds) {
        lampIds.add(lampId);
      }
    }
    
    String json;
    serializeJson(doc, json);
    req->send(200, "application/json", json);
  });

  // Add scene
  server.on("/api/scene/add", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *req, uint8_t* data, size_t len, size_t, size_t){
      Serial.println("➕ POST /api/scene/add");
      
      DynamicJsonDocument doc(2048);
      DeserializationError err = deserializeJson(doc, data, len);
      if (err) {
        req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
        return;
      }
      
      Scene scene;
      scene.id = doc["id"] | String(millis());
      scene.name = doc["name"] | "Unnamed Scene";
      scene.brightness = doc["brightness"] | 100;
      scene.color = doc["color"] | "#FFFFFF";
      
      if (doc.containsKey("lampIds")) {
        JsonArray lampIds = doc["lampIds"].as<JsonArray>();
        for (JsonVariant lampId : lampIds) {
          scene.lampIds.push_back(lampId.as<String>());
        }
      }
      
      bool success = addScene(scene);
      if (success) {
        req->send(200, "application/json", JsonUtils::makeResponse("success", "Scene added"));
      } else {
        req->send(400, "application/json", JsonUtils::makeError("Scene ID already exists"));
      }
  });

  // Update scene
  server.on("/api/scene/update", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *req, uint8_t* data, size_t len, size_t, size_t){
      Serial.println("✏️ POST /api/scene/update");
      
      DynamicJsonDocument doc(2048);
      DeserializationError err = deserializeJson(doc, data, len);
      if (err) {
        req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
        return;
      }
      
      String id = doc["id"] | "";
      if (id.length() == 0) {
        req->send(400, "application/json", JsonUtils::makeError("Missing scene ID"));
        return;
      }
      
      Scene scene;
      scene.id = id;
      scene.name = doc["name"] | "Unnamed Scene";
      scene.brightness = doc["brightness"] | 100;
      scene.color = doc["color"] | "#FFFFFF";
      
      if (doc.containsKey("lampIds")) {
        JsonArray lampIds = doc["lampIds"].as<JsonArray>();
        for (JsonVariant lampId : lampIds) {
          scene.lampIds.push_back(lampId.as<String>());
        }
      }
      
      bool success = updateScene(id, scene);
      if (success) {
        req->send(200, "application/json", JsonUtils::makeResponse("success", "Scene updated"));
      } else {
        req->send(404, "application/json", JsonUtils::makeError("Scene not found"));
      }
  });

  // Delete scene
  server.on("/api/scene/delete", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *req, uint8_t* data, size_t len, size_t, size_t){
      Serial.println("🗑️ POST /api/scene/delete");
      
      DynamicJsonDocument doc(512);
      DeserializationError err = deserializeJson(doc, data, len);
      if (err) {
        req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
        return;
      }
      
      String id = doc["id"] | "";
      if (id.length() == 0) {
        req->send(400, "application/json", JsonUtils::makeError("Missing scene ID"));
        return;
      }
      
      bool success = deleteScene(id);
      if (success) {
        req->send(200, "application/json", JsonUtils::makeResponse("success", "Scene deleted"));
      } else {
        req->send(404, "application/json", JsonUtils::makeError("Scene not found"));
      }
  });

  // Activate scene on specific lamp
  server.on("/api/scene/activate", HTTP_POST, [](AsyncWebServerRequest *request){}, NULL,
    [this](AsyncWebServerRequest *req, uint8_t* data, size_t len, size_t, size_t){
      Serial.println("🎭 POST /api/scene/activate");
      
      DynamicJsonDocument doc(512);
      DeserializationError err = deserializeJson(doc, data, len);
      if (err) {
        req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
        return;
      }
      
      String sceneId = doc["sceneId"] | "";
      String lampId = doc["lampId"] | "";
      
      if (sceneId.length() == 0 || lampId.length() == 0) {
        req->send(400, "application/json", JsonUtils::makeError("Missing sceneId or lampId"));
        return;
      }
      
      bool success = activateScene(sceneId, lampId);
      if (success) {
        req->send(200, "application/json", JsonUtils::makeResponse("success", "Scene activated"));
      } else {
        req->send(404, "application/json", JsonUtils::makeError("Scene or lamp not found"));
      }
  });
}