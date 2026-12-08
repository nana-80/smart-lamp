#pragma once
#include "controller.h"
#include "preferences_store.h"
#include "fastled_sink.h"
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
namespace euphoria {
// Only construct in a verified hardware build; compilation of this class alone does not enable LEDs.
class LightingRuntime {
public:
  LightingRuntime(): controller_(store_,sink_) {}
  bool begin(uint32_t now) { bool loaded=controller_.load(now); sink_.begin(); return loaded; }
  bool tick(uint32_t now) { return controller_.tick(now); }
  Controller& controller() { return controller_; }
private:
  PreferencesStore store_; FastLedSink sink_; Controller controller_;
};
}
#endif
