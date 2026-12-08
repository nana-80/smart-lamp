#include "output.h"
#include <math.h>
namespace euphoria {
static uint8_t channel(float value) {
  if(!isfinite(value) || value<=0) return 0; if(value>=255) return 255;
  return uint8_t(lroundf(powf(value/255.0f,2.2f)*255.0f));
}
OutputRgb gammaCorrect(Frame f) { return {channel(f.r),channel(f.g),channel(f.b)}; }
}
