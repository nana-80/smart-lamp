#include "wifi_manager.h"
#include "web_server.h"
#include "lamp_controller.h"
#include "room_manager.h"
#include "schedule_manager.h"
#include "scene_manager.h"
#include "effects_manager.h"
#include "device_manager.h"
#include "device_management.h"
#include "hardware_interface.h"
#include <LittleFS.h>

// Global instances
WebServerHandler webServer;
DeviceManager deviceManager;
SceneManager sceneManager;
extern ScheduleManager scheduleManager;

void setup() {
  Serial.begin(115200);
  Serial.println("\n\n=== SmartLamp Starting ===");
  
  // 1. Initialize LittleFS
  if (!LittleFS.begin(true)) {
    Serial.println("[LittleFS] Failed to mount filesystem");
  } else {
    Serial.println("[LittleFS] Filesystem mounted");
  }
  
  // 2. Initialize WiFi (now handles AP mode if not configured)
  setupWiFi();
  
  // 3. Initialize hardware interface
  hardware_init();
  
  // 4. Initialize all managers (they load their data from Preferences)
  LampControl::begin();
  RoomManager::begin();
  scheduleManager.begin(server);
  sceneManager.begin();
  EffectsManager::begin();
  DeviceManagement::begin();
  deviceManager.begin(server);
  LampControl::syncFromDevices(deviceManager.getAllDevices());

  // 5. Register all endpoints with the global server
  LampControl::registerEndpoints(server);
  RoomManager::registerEndpoints(server);
  EffectsManager::registerEndpoints(server);
  DeviceManagement::registerEndpoints(server);
  
  // 6. Start the web server (this calls server.begin())
  webServer.begin();
  
  Serial.println("=== SmartLamp Ready ===");
  
  // Print connection info
  if (isWiFiConnected()) {
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
    
   
  } else {
    Serial.print("AP Mode SSID: ");
    Serial.println(getAPSSID());
    Serial.print("AP IP Address: ");
    Serial.println(WiFi.softAPIP());
  }
}

void loop() {
  // Handle WiFi reconnection if needed
  handleWiFiLoop();
  
  // Check and execute scheduled tasks
  scheduleManager.executeDueSchedules();
  
  // Handle effect execution
  EffectsManager::update();
  
  delay(0); // Small yield to ESP32
}