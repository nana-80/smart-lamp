#pragma once
#include <stdint.h>
namespace euphoria {
struct Rgb { uint8_t r, g, b; };
enum class Effect : uint8_t { Static = 0, Pulse = 1 };
struct State { bool power; uint8_t brightness; uint8_t lastNonZeroBrightness; Rgb color; Effect effect; uint16_t periodMs; };
struct Frame { float r, g, b; };
class LightingEngine {
public:
  LightingEngine();
  const State& state() const { return state_; }
  bool restore(const State& state, uint32_t now, uint8_t powerOn=0);
  bool applyScene(const State& scene, uint32_t now);
  bool applyCommand(const State& state, uint32_t now);
  bool setBrightness(int value, uint32_t now);
  void setPower(bool on, uint32_t now);
  void setColor(Rgb color, uint32_t now, bool scene = false);
  bool setEffect(Effect effect, int periodMs, uint32_t now);
  void configureTransitions(uint16_t ms) { configuredTransition_=ms; }
  Frame render(uint32_t now) const;
private:
  uint16_t configuredTransition_=UINT16_MAX;
  uint16_t transition(uint16_t fallback) const { return configuredTransition_==UINT16_MAX ? fallback : configuredTransition_; }
  State state_;
  Frame start_;
  uint32_t started_, duration_, effectStarted_;
  Frame targetForState(uint32_t now) const;
  void beginTransition(Frame start, uint32_t now, uint32_t duration);
};
bool validState(const State& state);
}
