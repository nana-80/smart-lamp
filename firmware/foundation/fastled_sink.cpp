#include "fastled_sink.h"
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
static_assert(EUPHORIA_LED_COUNT > 0 && EUPHORIA_LED_COUNT <= 1024, "Invalid LED count");
static_assert(EUPHORIA_MAX_MILLIAMPS > 0, "Current limit must be verified");
namespace euphoria {
void FastLedSink::begin() {
#ifdef EUPHORIA_DRIVER_COMPILE_ONLY
  return; // Dummy configuration must never drive hardware.
#endif
  FastLED.addLeds<WS2812B,EUPHORIA_LED_PIN,GRB>(leds_,EUPHORIA_LED_COUNT);
  FastLED.setMaxPowerInVoltsAndMilliamps(5,EUPHORIA_MAX_MILLIAMPS);
  FastLED.clear(true);
}
void FastLedSink::write(OutputRgb color) {
#ifdef EUPHORIA_DRIVER_COMPILE_ONLY
  (void)color; return;
#endif
  fill_solid(leds_,EUPHORIA_LED_COUNT,CRGB(color.r,color.g,color.b));
  FastLED.show();
}
}
#endif
