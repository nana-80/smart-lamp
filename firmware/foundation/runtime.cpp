#include "runtime.h"
#if defined(EUPHORIA_ENABLE_LEDS) && EUPHORIA_ENABLE_LEDS
// Include the integrated runtime in the compile check without constructing it or driving pins.
static_assert(sizeof(euphoria::LightingRuntime)>0, "Lighting runtime must compile");
#endif
