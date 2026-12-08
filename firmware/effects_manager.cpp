// EffectsManager.cpp - Clean, non-blocking effects manager with pause vs hard-stop
#include "effects_manager.h"
#include "hardware_interface.h"
#include "lamp_controller.h"
#include "json_utils.h"
#include <ArduinoJson.h>
#include <Preferences.h>
#include <FastLED.h>
#include <map>
#include <functional>

// extern LEDs from hardware_interface
extern CRGB leds[NUM_LEDS];

// --- Static member definitions ---
bool EffectsManager::effectActive = false;
String EffectsManager::currentEffect = "";
EffectConfig EffectsManager::currentConfig = {};
unsigned long EffectsManager::lastFrameTime = 0;
std::map<String, std::function<void()>> EffectsManager::effects;

byte* EffectsManager::heat = nullptr;
uint8_t EffectsManager::gHue = 0;
uint16_t EffectsManager::effectPosition = 0;

// -----------------------------------------------------------------------------
// Helpers - small non-blocking effect implementations (expand as needed)
// -----------------------------------------------------------------------------
static void fillAllHue(uint8_t hue) {
  for (int i = 0; i < NUM_LEDS; ++i) leds[i] = CHSV(hue, 255, 255);
}

void EffectsManager::rainbowEffect() {
  static unsigned long lastHueUpdate = 0;
  unsigned long now = millis();
  
  if (now - lastHueUpdate >= 20) {
    fill_rainbow(leds, NUM_LEDS, gHue, 7);
    gHue++;
    lastHueUpdate = now;
  }
}

void EffectsManager::staticColorEffect() {
  fill_solid(leds, NUM_LEDS, CHSV(currentConfig.hue, 255, 255));
}

void EffectsManager::pulseEffect() {
  static unsigned long lastPulseUpdate = 0;
  unsigned long now = millis();
  
  if (now - lastPulseUpdate >= 16) {
    uint8_t pulse = beatsin8(currentConfig.speed/2, 50, 255);
    fill_solid(leds, NUM_LEDS, CHSV(currentConfig.hue, 255, pulse));
    lastPulseUpdate = now;
  }
}

void EffectsManager::colorWipeEffect() {
  static uint8_t wipePosition = 0;
  static unsigned long lastWipeTime = 0;
  unsigned long now = millis();
  
  if (now - lastWipeTime >= (1000 / currentConfig.speed)) {
    leds[wipePosition] = CHSV(gHue, 255, 255);
    wipePosition = (wipePosition + 1) % NUM_LEDS;
    lastWipeTime = now;
  }
  
  static unsigned long lastHueTime = 0;
  if (now - lastHueTime >= 2000) {
    gHue += 32;
    lastHueTime = now;
  }
}

void EffectsManager::colorFadeEffect() {
  static unsigned long lastFadeTime = 0;
  unsigned long now = millis();
  
  if (now - lastFadeTime >= 30) {
    fill_solid(leds, NUM_LEDS, CHSV(gHue, 255, 255));
    gHue++;
    lastFadeTime = now;
  }
}

void EffectsManager::twinkleEffect() {
  static unsigned long lastTwinkleTime = 0;
  static unsigned long lastHueTime = 0;
  unsigned long now = millis();
  
  if (now - lastTwinkleTime >= (1000 / currentConfig.speed)) {
    fadeToBlackBy(leds, NUM_LEDS, 10);
    int pos = random16(NUM_LEDS);
    leds[pos] = CHSV(gHue + random8(64), 255, 255);
    lastTwinkleTime = now;
  }
  
  if (now - lastHueTime >= 100) {
    gHue++;
    lastHueTime = now;
  }
}

void EffectsManager::sparkleEffect() {
  static unsigned long lastSparkleTime = 0;
  unsigned long now = millis();
  
  if (now - lastSparkleTime >= (1000 / currentConfig.speed)) {
    fadeToBlackBy(leds, NUM_LEDS, 20);
    if (random8() < currentConfig.speed) {
      int pos = random16(NUM_LEDS);
      leds[pos] = CRGB::White;
    }
    lastSparkleTime = now;
  }
}

void EffectsManager::scannerEffect() {
  static unsigned long lastScannerTime = 0;
  static unsigned long lastHueTime = 0;
  unsigned long now = millis();
  
  if (now - lastScannerTime >= (1000 / currentConfig.speed / 10)) {
    fadeToBlackBy(leds, NUM_LEDS, 10);
    int pos = beatsin16(currentConfig.speed/10, 0, NUM_LEDS-1);
    leds[pos] = CHSV(gHue, 255, 255);
    lastScannerTime = now;
  }
  
  if (now - lastHueTime >= 50) {
    gHue++;
    lastHueTime = now;
  }
}

void EffectsManager::waveEffect() {
  static unsigned long lastWaveTime = 0;
  static unsigned long lastHueTime = 0;
  unsigned long now = millis();
  
  if (now - lastWaveTime >= 30) {
    for (int i = 0; i < NUM_LEDS; i++) {
      uint8_t level = cubicwave8((i * 20) + effectPosition);
      leds[i] = CHSV(gHue, 255, level);
    }
    effectPosition += currentConfig.speed/2;
    lastWaveTime = now;
  }
  
  if (now - lastHueTime >= 50) {
    gHue++;
    lastHueTime = now;
  }
}

void EffectsManager::meteorEffect() {
  static unsigned long lastMeteorTime = 0;
  unsigned long now = millis();
  
  if (now - lastMeteorTime >= 30) {
    fadeToBlackBy(leds, NUM_LEDS, 30);
    for(int j = 0; j < 8; j++) {
      if( random8() < 80) {
        leds[(effectPosition + j) % NUM_LEDS] = CHSV(gHue--, 255, 255);
      }
    }
    effectPosition = (effectPosition + 1) % NUM_LEDS;
    lastMeteorTime = now;
  }
}

void EffectsManager::fireEffect() {
  static unsigned long lastFireTime = 0;
  unsigned long now = millis();
  
  if (now - lastFireTime >= 30) {
    // Cool down every cell
    for (int i = 0; i < NUM_LEDS; i++) {
      heat[i] = qsub8(heat[i], random8(0, 20));
    }
    
    // Heat from bottom to top
    for (int k = NUM_LEDS - 1; k >= 2; k--) {
      heat[k] = (heat[k - 1] + heat[k - 2] + heat[k - 2]) / 3;
    }
    
    // Random sparks
    if (random8() < currentConfig.speed/2) {
      int y = random8(7);
      heat[y] = qadd8(heat[y], random8(160, 255));
    }
    
    // Convert heat to LED colors
    for (int j = 0; j < NUM_LEDS; j++) {
      leds[j] = HeatColor(heat[j]);
    }
    lastFireTime = now;
  }
}

void EffectsManager::breatheEffect() {
  static unsigned long lastBreatheTime = 0;
  unsigned long now = millis();
  
  if (now - lastBreatheTime >= 16) {
    uint8_t breathe = beatsin8(currentConfig.speed/10, 50, 255);
    fill_solid(leds, NUM_LEDS, CHSV(currentConfig.hue, 255, breathe));
    lastBreatheTime = now;
  }
}

void EffectsManager::chaseEffect() {
  static unsigned long lastChaseTime = 0;
  static unsigned long lastHueTime = 0;
  unsigned long now = millis();
  
  if (now - lastChaseTime >= (1000 / currentConfig.speed)) {
    fadeToBlackBy(leds, NUM_LEDS, 100);
    uint8_t pos = beatsin8(currentConfig.speed/10, 0, NUM_LEDS-1);
    leds[pos] = CHSV(gHue, 255, 255);
    lastChaseTime = now;
  }
  
  if (now - lastHueTime >= 100) {
    gHue += 32;
    lastHueTime = now;
  }
}

void EffectsManager::cometEffect() {
  static unsigned long lastCometTime = 0;
  static unsigned long lastHueTime = 0;
  unsigned long now = millis();
  
  if (now - lastCometTime >= 50) {
    fadeToBlackBy(leds, NUM_LEDS, 50);
    leds[effectPosition] = CHSV(gHue, 255, 255);
    effectPosition = (effectPosition + 1) % NUM_LEDS;
    lastCometTime = now;
  }
  
  if (now - lastHueTime >= 50) {
    gHue++;
    lastHueTime = now;
  }
}

void EffectsManager::confettiEffect() {
  static unsigned long lastConfettiTime = 0;
  static unsigned long lastHueTime = 0;
  unsigned long now = millis();
  
  if (now - lastConfettiTime >= (1000 / currentConfig.speed)) {
    fadeToBlackBy(leds, NUM_LEDS, 10);
    int pos = random16(NUM_LEDS);
    leds[pos] = CHSV(gHue + random8(64), 255, 255);
    lastConfettiTime = now;
  }
  
  if (now - lastHueTime >= 30) {
    gHue++;
    lastHueTime = now;
  }
}

void EffectsManager::thunderstormEffect() {
  static uint8_t lastFlash = 0;
  static unsigned long lastStormTime = 0;
  unsigned long now = millis();
  
  if (now - lastStormTime >= 50) {
    fadeToBlackBy(leds, NUM_LEDS, 5);
    
    if (random8() < 10) {
      // Flash!
      fill_solid(leds, NUM_LEDS, CRGB::White);
      lastFlash = 0;
    } else if (lastFlash < 5) {
      // Fade out flash
      fill_solid(leds, NUM_LEDS, CRGB::Blue);
      lastFlash++;
    } else {
      fill_solid(leds, NUM_LEDS, CRGB::Blue);
    }
    lastStormTime = now;
  }
}

void EffectsManager::oceanEffect() {
  static unsigned long lastOceanTime = 0;
  unsigned long now = millis();
  
  if (now - lastOceanTime >= 30) {
    for (int i = 0; i < NUM_LEDS; i++) {
      leds[i] = ColorFromPalette(OceanColors_p, effectPosition + (i * 2), 255, LINEARBLEND);
    }
    effectPosition += currentConfig.speed/20;
    lastOceanTime = now;
  }
}

void EffectsManager::sunriseEffect() {
  static unsigned long lastSunriseTime = 0;
  unsigned long now = millis();
  
  if (now - lastSunriseTime >= 50) {
    for (int i = 0; i < NUM_LEDS; i++) {
      leds[i] = ColorFromPalette(HeatColors_p, effectPosition + i, 255, LINEARBLEND);
    }
    effectPosition = (effectPosition + 1) % 256;
    lastSunriseTime = now;
  }
}

void EffectsManager::candleEffect() {
  static unsigned long lastCandleTime = 0;
  unsigned long now = millis();
  
  if (now - lastCandleTime >= random8(50, 200)) {
    for (int i = 0; i < NUM_LEDS; i++) {
      int flicker = random8(100, 255);
      leds[i] = CRGB(255, flicker/2, 0);
    }
    lastCandleTime = now;
  }
}

void EffectsManager::policeEffect() {
  static bool policeState = false;
  static unsigned long lastPoliceTime = 0;
  unsigned long now = millis();
  
  if (now - lastPoliceTime >= (1000 / currentConfig.speed)) {
    fill_solid(leds, NUM_LEDS, policeState ? CRGB::Red : CRGB::Blue);
    policeState = !policeState;
    lastPoliceTime = now;
  }
}

// -----------------------------------------------------------------------------
// Persistence helpers
// -----------------------------------------------------------------------------
void EffectsManager::saveToPreferences() {
  Preferences prefs;
  if (!prefs.begin("effects", false)) {
    Serial.println("[Effects] prefs open (write) failed");
    return;
  }
  prefs.putBool("active", effectActive);
  prefs.putString("effect", currentEffect.c_str());
  prefs.putInt("speed", currentConfig.speed);
  prefs.putInt("brightness", currentConfig.brightness);
  prefs.putInt("hue", currentConfig.hue);
  prefs.end();
  Serial.printf("[Effects] Saved prefs: active=%s effect=%s\n", effectActive ? "true":"false", currentEffect.c_str());
}

void EffectsManager::loadFromPreferences() {
  Preferences prefs;
  if (!prefs.begin("effects", true)) {
    Serial.println("[Effects] prefs open (read) failed");
    return;
  }
  effectActive = prefs.getBool("active", false);
  currentEffect = String(prefs.getString("effect", ""));
  currentConfig.speed = prefs.getInt("speed", 50);
  currentConfig.brightness = prefs.getInt("brightness", 80);
  currentConfig.hue = prefs.getInt("hue", 0);
  prefs.end();
  Serial.printf("[Effects] Loaded prefs: active=%s effect=%s speed=%d bright=%d hue=%d\n",
                effectActive ? "true":"false", currentEffect.c_str(), currentConfig.speed, currentConfig.brightness, currentConfig.hue);
}

// -----------------------------------------------------------------------------
// Manage effect lifecycle
// -----------------------------------------------------------------------------
void EffectsManager::applyEffect(const String& effectName, const EffectConfig& config) {
  if (effects.find(effectName) == effects.end()) {
    Serial.printf("[Effects] Unknown effect '%s'\n", effectName.c_str());
    return;
  }

  Serial.printf("[Effects] Activating: %s\n", effectName.c_str());
  effectActive = true;
  currentEffect = effectName;
  currentConfig = config;

  // reset internal effect state
  gHue = 0;
  effectPosition = 0;
  if (heat) memset(heat, 0, NUM_LEDS);

  // apply brightness (hardware function)
  setLampBrightnessLocal(config.brightness);

  saveToPreferences();
}

void EffectsManager::pauseEffectVisualOnly() {
  // Pause visuals but keep effectActive/currentEffect so it can resume later
  Serial.println("[Effects] Visual pause (remembering effect)");
  // Turn LEDs off visually, but do NOT clear currentEffect or effectActive flag
  fill_solid(leds, NUM_LEDS, CRGB::Black);
  FastLED.show();
  // Do NOT save an "off" state here - we still want to remember the effect
}

void EffectsManager::stopEffectHard() {
  Serial.printf("[Effects] Hard stop (clearing): %s\n", currentEffect.c_str());
  effectActive = false;
  currentEffect = "";
  // turn off LEDs
  fill_solid(leds, NUM_LEDS, CRGB::Black);
  FastLED.show();
  // Persist cleared state
  saveToPreferences();
}

// Convenience wrapper used by REST endpoints (keeps API naming)
void EffectsManager::stopEffect() {
  stopEffectHard();
}

// -----------------------------------------------------------------------------
// Core update loop — call frequently (e.g., from main loop())
// -----------------------------------------------------------------------------
void EffectsManager::update() {
  // If no effect configured, nothing to do
  if (!effectActive || currentEffect.length() == 0) return;

  // If lamp is off, only perform a visual pause (do not change saved state)
  if (!getLampPowerStateLocal()) {
    // If LEDs already black we can skip doing anything
    static bool pausedShown = false;
    if (!pausedShown) {
      fill_solid(leds, NUM_LEDS, CRGB::Black);
      FastLED.show();
      pausedShown = true;
    }
    return;
  }

  // Lamp is ON and effectActive = true => run effect frames
  unsigned long now = millis();
  const unsigned long FRAME_MS = 8; // ~60fps upper limit
  if (now - lastFrameTime < FRAME_MS) return;
  lastFrameTime = now;

  // run chosen effect
  auto it = effects.find(currentEffect);
  if (it != effects.end()) {
    it->second();
    FastLED.show();
  } else {
    // fallback: static color from config
    staticColorEffect();
    FastLED.show();
  }
}

// -----------------------------------------------------------------------------
// Initialization & registration
// -----------------------------------------------------------------------------
void EffectsManager::registerEffects() {
  // Color Effects
  effects["rainbow"] = [](){ EffectsManager::rainbowEffect(); };
  effects["pulse"] = [](){ EffectsManager::pulseEffect(); };
  effects["colorwipe"] = [](){ EffectsManager::colorWipeEffect(); };
  effects["colorfade"] = [](){ EffectsManager::colorFadeEffect(); };
  effects["static"] = [](){ EffectsManager::staticColorEffect(); };
  
  // Pattern Effects
  effects["twinkle"] = [](){ EffectsManager::twinkleEffect(); };
  effects["sparkle"] = [](){ EffectsManager::sparkleEffect(); };
  effects["scanner"] = [](){ EffectsManager::scannerEffect(); };
  effects["wave"] = [](){ EffectsManager::waveEffect(); };
  effects["meteor"] = [](){ EffectsManager::meteorEffect(); };
  
  // Dynamic Effects
  effects["fire"] = [](){ EffectsManager::fireEffect(); };
  effects["breathe"] = [](){ EffectsManager::breatheEffect(); };
  effects["chase"] = [](){ EffectsManager::chaseEffect(); };
  effects["comet"] = [](){ EffectsManager::cometEffect(); };
  effects["confetti"] = [](){ EffectsManager::confettiEffect(); };
  
  // Ambient Effects
  effects["thunderstorm"] = [](){ EffectsManager::thunderstormEffect(); };
  effects["ocean"] = [](){ EffectsManager::oceanEffect(); };
  effects["sunrise"] = [](){ EffectsManager::sunriseEffect(); };
  effects["candle"] = [](){ EffectsManager::candleEffect(); };
  effects["police"] = [](){ EffectsManager::policeEffect(); };
}

void EffectsManager::begin() {
  Serial.println("[Effects] init");
  heat = new byte[NUM_LEDS];
  memset(heat, 0, NUM_LEDS);

  registerEffects();
  loadFromPreferences();

  if (effectActive && currentEffect.length()) {
    Serial.printf("[Effects] Restoring effect on boot: %s\n", currentEffect.c_str());
  } else {
    Serial.println("[Effects] No active effect to restore");
  }
}

// -----------------------------------------------------------------------------
// REST endpoints
// -----------------------------------------------------------------------------
void EffectsManager::handleGetEffects(AsyncWebServerRequest* request) {
  DynamicJsonDocument doc(4096);
  JsonArray arr = doc.createNestedArray("effects");
  for (const auto &kv : effects) {
    JsonObject o = arr.createNestedObject();
    o["name"] = kv.first;
    o["active"] = (effectActive && currentEffect == kv.first);
  }
  doc["activeEffect"] = effectActive ? currentEffect : "";
  doc["totalEffects"] = effects.size();
  String out; serializeJson(doc, out);
  request->send(200, "application/json", out);
}

void EffectsManager::handleActivateEffect(AsyncWebServerRequest* request, uint8_t* data, size_t len) {
  DynamicJsonDocument doc(512);
  DeserializationError err = deserializeJson(doc, (char*)data);
  if (err) { request->send(400, "application/json", JsonUtils::makeError("Invalid JSON")); return; }

  String effectName = doc["effect"] | "";
  if (effectName.length() == 0 || effects.find(effectName) == effects.end()) {
    request->send(400, "application/json", JsonUtils::makeError("Invalid effect"));
    return;
  }

  EffectConfig cfg;
  cfg.name = effectName;
  cfg.speed = doc["speed"] | 50;
  cfg.brightness = doc["brightness"] | 80;
  cfg.hue = doc["hue"] | 0;

  applyEffect(effectName, cfg);

  DynamicJsonDocument res(256);
  res["status"] = "success";
  res["effect"] = effectName;
  String out; serializeJson(res, out);
  request->send(200, "application/json", out);
}

void EffectsManager::registerEndpoints(AsyncWebServer& server) {
  server.on("/api/effects", HTTP_GET, [](AsyncWebServerRequest* req){
    EffectsManager::handleGetEffects(req);
  });

  server.on("/api/effect/activate", HTTP_POST, [](AsyncWebServerRequest* req){}, NULL,
    [](AsyncWebServerRequest* req, uint8_t* data, size_t len, size_t, size_t){
      EffectsManager::handleActivateEffect(req, data, len);
    });

  // Pause visuals (keep config saved so it can be resumed later)
  server.on("/api/effect/pause", HTTP_POST, [](AsyncWebServerRequest* req){}, NULL,
    [](AsyncWebServerRequest* req, uint8_t* data, size_t len, size_t, size_t){
      // Pause visuals only
      EffectsManager::pauseEffectVisualOnly();
      req->send(200, "application/json", JsonUtils::makeResponse("success", "Effect paused visually"));
    });

  // Hard stop (clear remembered effect)
  server.on("/api/effect/stop", HTTP_POST, [](AsyncWebServerRequest* req){}, NULL,
    [](AsyncWebServerRequest* req, uint8_t* data, size_t len, size_t, size_t){
      EffectsManager::stopEffectHard();
      req->send(200, "application/json", JsonUtils::makeResponse("success", "Effect stopped and cleared"));
    });

  // Status
  server.on("/api/effect/status", HTTP_GET, [](AsyncWebServerRequest* req){
    DynamicJsonDocument doc(256);
    doc["active"] = effectActive;
    doc["currentEffect"] = effectActive ? currentEffect : "";
    String out; serializeJson(doc, out);
    req->send(200, "application/json", out);
  });
}