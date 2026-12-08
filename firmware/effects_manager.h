#pragma once
#include <Arduino.h>
#include <FastLED.h>
#include <map>
#include <functional>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>

struct EffectConfig {
  String name;
  int speed = 50;
  int brightness = 80;
  uint8_t hue = 0;
  bool enabled = true;
};

class EffectsManager {
private:
  static bool effectActive;
  static String currentEffect;
  static EffectConfig currentConfig;
  static unsigned long lastUpdate;
  static unsigned long lastFrameTime;
  static std::map<String, std::function<void()>> effects;
  
  // Effect variables
  static byte* heat;
  static uint8_t gHue;
  static uint16_t effectPosition;

public:
  static void begin();
  static void registerEndpoints(AsyncWebServer& server);
  static void applyEffect(const String& effectName, const EffectConfig& config);
  static void stopEffect();
  static bool isEffectActive() { return effectActive; }
  static void update();
  static void pauseEffectVisualOnly();
  static void stopEffectHard();
  
private:
  static void registerEffects();
  
  // Effect function declarations - MAKE SURE THESE MATCH YOUR .cpp FILE
  static void rainbowEffect();
  static void pulseEffect();
  static void colorWipeEffect();  // Make sure this matches exactly
  static void colorFadeEffect();
  static void staticColorEffect();
  static void twinkleEffect();
  static void sparkleEffect();
  static void scannerEffect();
  static void waveEffect();
  static void meteorEffect();
  static void fireEffect();
  static void breatheEffect();
  static void chaseEffect();
  static void cometEffect();
  static void confettiEffect();
  static void thunderstormEffect();
  static void oceanEffect();
  static void sunriseEffect();
  static void candleEffect();
  static void policeEffect();
  
  // Helper functions
  static void saveToPreferences();
  static void loadFromPreferences();
  static void handleGetEffects(AsyncWebServerRequest* request);
  static void handleActivateEffect(AsyncWebServerRequest* request, uint8_t* data, size_t len);
};