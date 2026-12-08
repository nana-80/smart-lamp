#pragma once
#include "lighting.h"
#include "output.h"
#include "persistence.h"
namespace euphoria {
class Controller {
public:
  Controller(StateStore& store,LedSink& sink): persistence_(store), output_(sink) {}
  bool load(uint32_t now) { return persistence_.load(engine_,now); }
  bool applyCommand(const State& state,uint32_t now) { if(!engine_.applyCommand(state,now)) return false; persistence_.changed(now); return true; }
  bool applyScene(const State& state,uint32_t now) { if(!engine_.applyScene(state,now)) return false; persistence_.changed(now); return true; }
  bool brightness(int value,uint32_t now) { if(!engine_.setBrightness(value,now)) return false; persistence_.changed(now); return true; }
  void power(bool on,uint32_t now) { if(engine_.state().power!=on) { engine_.setPower(on,now); persistence_.changed(now); } }
  void color(Rgb value,uint32_t now,bool scene=false) { engine_.setColor(value,now,scene); persistence_.changed(now); }
  bool effect(Effect value,int period,uint32_t now) { if(!engine_.setEffect(value,period,now)) return false; persistence_.changed(now); return true; }
  bool tick(uint32_t now) { output_.present(engine_,now); return persistence_.tick(engine_.state(),now); }
  const State& state() const { return engine_.state(); }
private: LightingEngine engine_; Persistence persistence_; OutputDriver output_;
};
}
