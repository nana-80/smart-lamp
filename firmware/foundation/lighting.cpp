#include "lighting.h"
namespace euphoria {
bool validState(const State& s) { return s.brightness <= 100 && s.lastNonZeroBrightness >= 1 && s.lastNonZeroBrightness <= 100 && (s.effect == Effect::Static || s.effect == Effect::Pulse) && s.periodMs >= 1000 && s.periodMs <= 10000; }
LightingEngine::LightingEngine() : state_{false,50,50,{255,255,255},Effect::Static,2000}, start_{0,0,0}, started_(0), duration_(0), effectStarted_(0) {}
Frame LightingEngine::targetForState(uint32_t now) const {
  float scale = state_.power ? state_.brightness / 100.0f : 0.0f;
  if (state_.effect == Effect::Pulse && state_.power) {
    float phase = float((now-effectStarted_) % state_.periodMs) / state_.periodMs;
    scale *= 1.0f - 0.75f * (phase < 0.5f ? phase*2.0f : (1.0f-phase)*2.0f);
  }
  return {state_.color.r*scale,state_.color.g*scale,state_.color.b*scale};
}
Frame LightingEngine::render(uint32_t now) const {
  Frame target = targetForState(now); uint32_t elapsed=now-started_;
  if (!duration_ || elapsed >= duration_) return target;
  float t=float(elapsed)/duration_;
  return {start_.r+(target.r-start_.r)*t,start_.g+(target.g-start_.g)*t,start_.b+(target.b-start_.b)*t};
}
void LightingEngine::beginTransition(Frame start,uint32_t now,uint32_t duration) { start_=start; started_=now; duration_=duration; }
bool LightingEngine::restore(const State& state,uint32_t now,uint8_t powerOn) {
  if (!validState(state)) return false;
  state_=state;
  state_.power=powerOn==1 || (powerOn==2 && state.power);
  if(state_.power && !state_.brightness) state_.brightness=state_.lastNonZeroBrightness;
  effectStarted_=now;
  beginTransition({0,0,0},now,state_.power ? transition(600) : 0);
  return true;
}
bool LightingEngine::applyScene(const State& scene,uint32_t now) {
  if(!validState(scene)) return false; Frame start=render(now); state_=scene; effectStarted_=now; beginTransition(start,now,transition(1000)); return true;
}
bool LightingEngine::applyCommand(const State& state,uint32_t now) {
  if(!validState(state)) return false; Frame start=render(now); bool oldPower=state_.power; bool resetEffect=state.effect!=state_.effect || state.periodMs!=state_.periodMs || (!oldPower && state.power);
  state_=state; if(resetEffect) effectStarted_=now; beginTransition(start,now,oldPower==state.power?150:transition(state.power?600:500)); return true;
}
bool LightingEngine::setBrightness(int value,uint32_t now) {
  if(value<0 || value>100) return false;
  Frame start=render(now); state_.brightness=uint8_t(value); if(value>0) state_.lastNonZeroBrightness=uint8_t(value);
  beginTransition(start,now,150); return true;
}
void LightingEngine::setPower(bool on,uint32_t now) {
  if(state_.power==on) return; Frame start=render(now); state_.power=on;
  if(on && !state_.brightness) state_.brightness=state_.lastNonZeroBrightness;
  if(on) effectStarted_=now; beginTransition(start,now,transition(on?600:500));
}
void LightingEngine::setColor(Rgb color,uint32_t now,bool scene) {
  Frame start=render(now); state_.color=color; beginTransition(start,now,scene?transition(1000):150);
}
bool LightingEngine::setEffect(Effect effect,int periodMs,uint32_t now) {
  if((effect!=Effect::Static && effect!=Effect::Pulse) || periodMs<1000 || periodMs>10000) return false;
  Frame start=render(now); state_.effect=effect; state_.periodMs=uint16_t(periodMs); effectStarted_=now; beginTransition(start,now,150); return true;
}
}
