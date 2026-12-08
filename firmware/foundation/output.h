#pragma once
#include "lighting.h"
namespace euphoria {
struct OutputRgb { uint8_t r,g,b; };
OutputRgb gammaCorrect(Frame frame);
class LedSink { public: virtual ~LedSink() {} virtual void write(OutputRgb color)=0; };
class OutputDriver {
public: explicit OutputDriver(LedSink& sink):sink_(sink) {} void present(const LightingEngine& engine,uint32_t now) { sink_.write(gammaCorrect(engine.render(now))); }
private: LedSink& sink_;
};
}
