#pragma once
#include "output.h"
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
#if (!defined(EUPHORIA_DRIVER_COMPILE_ONLY) && (!defined(EUPHORIA_WIRING_VERIFIED) || EUPHORIA_WIRING_VERIFIED != 1)) || !defined(EUPHORIA_LED_PIN) || !defined(EUPHORIA_LED_COUNT) || !defined(EUPHORIA_MAX_MILLIAMPS)
#error LED output requires explicitly verified wiring, pin, LED count and current limit
#endif
#include <FastLED.h>
namespace euphoria {
class FastLedSink final : public LedSink {
public:
  void begin();
  void write(OutputRgb color) override;
#if EUPHORIA_STRIP
  void resize(uint32_t count);
  void configureProduct(bool strip) { strip_=strip; }
  void writeFrame(const LightingEngine& engine,uint32_t now) override;
private:
  CLEDController* driver_ = nullptr;
  uint32_t active_ = 0;
  bool strip_ = true;
  OutputRgb last_{};
#endif
private: CRGB leds_[EUPHORIA_LED_COUNT];
};
}
#endif
