#pragma once
#include "lighting.h"
namespace euphoria {
struct OutputRgb { uint8_t r,g,b; };
OutputRgb gammaCorrect(Frame frame);
class LedSink { public: virtual ~LedSink() {} virtual void write(OutputRgb color)=0;
  virtual void writeFrame(const LightingEngine& engine,uint32_t now) { write(gammaCorrect(engine.render(now))); } };
class OutputDriver {
public: explicit OutputDriver(LedSink& sink):sink_(sink) {} void present(const LightingEngine& engine,uint32_t now) { sink_.writeFrame(engine,now); }
private: LedSink& sink_;
};
}
