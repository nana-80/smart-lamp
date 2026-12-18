#include "fastled_sink.h"
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
static_assert(EUPHORIA_LED_COUNT > 0 && EUPHORIA_LED_COUNT <= 1024, "Invalid LED count");
static_assert(EUPHORIA_MAX_MILLIAMPS > 0, "Current limit must be verified");
namespace euphoria {
void FastLedSink::begin() {
#ifdef EUPHORIA_DRIVER_COMPILE_ONLY
  return; // Dummy configuration must never drive hardware.
#endif
#if EUPHORIA_STRIP
  driver_ = &
#endif
  FastLED.addLeds<WS2812B,EUPHORIA_LED_PIN,GRB>(leds_,EUPHORIA_LED_COUNT);
  FastLED.setMaxPowerInVoltsAndMilliamps(5,EUPHORIA_MAX_MILLIAMPS);
  FastLED.clear(true);
}
#if EUPHORIA_STRIP
// Called on the HTTPS task, serialized with tickOutput. Boot clears the
// entire capacity, including any tail left lit by an interrupted resize.
void FastLedSink::writeFrame(const LightingEngine& engine,uint32_t now) {
  if (!strip_ || !active_ || !engine.spatialOutput(now)) {
    write(gammaCorrect(engine.render(now)));
    return;
  }
  const float spacing = 1.0f / active_;
  for (uint32_t i=0; i<active_; ++i) {
    const auto pixel = gammaCorrect(engine.render(now,i*spacing));
    leds_[i] = CRGB(pixel.r,pixel.g,pixel.b);
  }
  FastLED.show();
}
void FastLedSink::resize(uint32_t count) {
  if (!driver_ || count > EUPHORIA_LED_COUNT || active_ == count) return;
  FastLED.clear(true);
  driver_->setLeds(leds_, count?count:1);
  active_ = count;
  write(last_);
}
#endif
void FastLedSink::write(OutputRgb color) {
#ifdef EUPHORIA_DRIVER_COMPILE_ONLY
  (void)color; return;
#endif
#if EUPHORIA_STRIP
  last_ = color;
  if (!active_) return;
  fill_solid(leds_,active_,CRGB(color.r,color.g,color.b));
#else
  fill_solid(leds_,EUPHORIA_LED_COUNT,CRGB(color.r,color.g,color.b));
#endif
  FastLED.show();
}
}
#endif
