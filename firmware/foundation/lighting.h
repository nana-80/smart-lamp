#pragma once
#include <stdint.h>
namespace euphoria {
struct Rgb { uint8_t r, g, b; };
enum class Effect : uint8_t { Static = 0, Pulse = 1, Candle = 2, Ocean = 3, Rainbow = 4, Wipe = 5, Breathing = 6, ColourFlow = 7, RgbCycle = 8, SevenColour = 9, Fireplace = 10, Heartbeat = 11, Sunset = 12, Aurora = 13, Lavender = 14, Moonlight = 15, Sunrise = 16, Starlight = 17, RainbowFlow = 18, Running = 19, Meteor = 20, ColourWave = 21, Comet = 22, Scanner = 23, CentreBurst = 24, Sparkle = 25, Twinkle = 26, Fire = 27, OceanWaves = 28 };
struct State { bool power; uint8_t brightness; uint8_t lastNonZeroBrightness; Rgb color; Effect effect; uint16_t periodMs; };
struct Frame { float r, g, b; };
class LightingEngine {
public:
  LightingEngine();
  const State& state() const { return state_; }
  bool restore(const State& state, uint32_t now, uint8_t powerOn=0);
  bool applyScene(const State& scene, uint32_t now);
  bool applyCommand(const State& state, uint32_t now, uint32_t duration=UINT32_MAX);
  bool setBrightness(int value, uint32_t now);
  void setPower(bool on, uint32_t now);
  void setColor(Rgb color, uint32_t now, bool scene = false);
  bool setEffect(Effect effect, int periodMs, uint32_t now);
  void configureTransitions(uint16_t ms) { configuredTransition_=ms; }
  Frame render(uint32_t now, float position = 0) const;
  bool spatialOutput(uint32_t now) const;
private:
  uint16_t configuredTransition_=UINT16_MAX;
  uint16_t transition(uint16_t fallback) const { return configuredTransition_==UINT16_MAX ? fallback : configuredTransition_; }
  State state_;
  Frame start_;
  uint32_t started_, duration_, effectStarted_;
  State previous_{};
  uint32_t previousEffectStarted_ = 0;
  void captureSpatialSource(uint32_t now);
  static Frame targetForState(const State&, uint32_t elapsed, float position);
  void beginTransition(Frame start, uint32_t now, uint32_t duration);
};
const char* effectName(Effect effect);
bool parseEffect(const char* name, Effect& effect);
bool supportsEffect(Effect effect);
void selectProductProfile(bool strip);
bool validEffect(Effect effect, int periodMs);
bool validState(const State& state);
}
