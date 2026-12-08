#ifndef SCENE_MANAGER_H
#define SCENE_MANAGER_H

#include <Arduino.h>
#include <vector>
#include <WString.h>
#include <ESPAsyncWebServer.h>

struct Scene {
  String id;
  String name;
  String color;
  int brightness;
  std::vector<String> lampIds;
};

class SceneManager {
public:
  SceneManager();
  void begin();
  
  // Core operations
  bool addScene(const Scene &scene);
  bool updateScene(const String &id, const Scene &scene);
  bool deleteScene(const String &id);
  bool activateScene(const String &sceneId, const String &targetLampId);
  
  // Getters
  std::vector<Scene>& getAllScenes() { return scenes; }
  
private:
  std::vector<Scene> scenes;
  
  void persistToPrefs();
  void loadFromPrefs();
  void initializeDefaultScenes();
  bool applySceneToLamp(const Scene &scene, const String &lampId);
  void registerEndpoints();
  
  static const char* PREF_NS;
  static const char* PREF_KEY;
};

extern SceneManager sceneManager;

#endif