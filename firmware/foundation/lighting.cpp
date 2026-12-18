#include "lighting.h"
#include <math.h>
#include <string.h>

#if EUPHORIA_UNIFIED
static bool EUPHORIA_STRIP_PROFILE = false;
#elif EUPHORIA_STRIP
constexpr bool EUPHORIA_STRIP_PROFILE = true;
#else
constexpr bool EUPHORIA_STRIP_PROFILE = false;
#endif
namespace euphoria {
void selectProductProfile(bool strip) {
#if EUPHORIA_UNIFIED
  EUPHORIA_STRIP_PROFILE=strip;
#else
  (void)strip;
#endif
}
namespace {
struct EffectInfo { const char* name; uint8_t profiles; };
constexpr EffectInfo effects[] = {
  {"static", 3},
  {"pulse", 1},
  {"candle", 1},
  {"ocean", 1},
  {"rainbow", 2},
  {"wipe", 2},
  {"breathing", 3},
  {"colour-flow", 1},
  {"rgb-cycle", 1},
  {"seven-colour", 1},
  {"fireplace", 1},
  {"heartbeat", 1},
  {"sunset", 1},
  {"aurora", 3},
  {"lavender", 1},
  {"moonlight", 1},
  {"sunrise", 1},
  {"starlight", 1},
  {"rainbow-flow", 2},
  {"running-lights", 2},
  {"meteor", 2},
  {"colour-wave", 2},
  {"comet", 2},
  {"scanner", 2},
  {"centre-burst", 2},
  {"sparkle", 2},
  {"twinkle", 2},
  {"fire", 2},
  {"ocean-waves", 2},
};
bool spatial(Effect effect) {
  if (!EUPHORIA_STRIP_PROFILE) return false;
  return effect == Effect::Ocean || effect == Effect::Aurora ||
    (effectName(effect) && effects[uint8_t(effect)].profiles == 2);
}
float triangle(float phase) {
  return 1.0f - fabsf(2.0f * phase - 1.0f);
}
Frame blend(Frame from, Frame to, float t) {
  return {from.r+(to.r-from.r)*t, from.g+(to.g-from.g)*t, from.b+(to.b-from.b)*t};
}
float wrap(float phase) { return phase - floorf(phase); }
float noise(uint32_t sample) {
  sample = (sample ^ 61u) ^ (sample >> 16);
  sample *= 0x27d4eb2du;
  return float((sample ^ (sample >> 15)) & 255u) / 255.0f;
}
float clamp(float x) { return fminf(1.0f, fmaxf(0.0f,x)); }
float smooth(float x) { x=clamp(x); return x*x*(3-2*x); }
float wave(float phase) { return smooth(triangle(wrap(phase))); }
float variation(uint32_t elapsed,uint32_t interval,uint32_t seed) {
  const uint32_t step=elapsed/interval;
  return noise(seed+step)+(noise(seed+step+1)-noise(seed+step))*smooth(float(elapsed%interval)/interval);
}
Frame palette(const Frame* colors, int count, float phase, float soften=1) {
  const float cursor=wrap(phase)*count;
  const int index=int(cursor) < count ? int(cursor) : count-1;
  const float amount=smooth((cursor-index-1+soften)/soften);
  return blend(colors[index],colors[(index+1)%count],amount);
}
constexpr Frame spectrum[]={{255,0,0},{255,165,0},{0,255,0},{0,210,255},{0,15,255},{210,0,255}};
constexpr Frame aurora[]={{10,210,125},{32,95,225},{165,25,230},{12,174,164}};
constexpr Frame sunset[]={{255,169,53},{255,73,18},{255,65,125},{207,53,110}};
constexpr Frame rgb[]={{255,0,0},{0,255,0},{0,0,255}};
constexpr Frame seven[]={{255,0,0},{255,130,0},{255,225,0},{0,255,30},{0,170,255},{30,0,255},{160,0,255}};
constexpr Frame sea[]={{5,31,120},{10,100,200},{25,210,205},{10,142,145}};
}

const char* effectName(Effect effect) {
  const auto index = uint8_t(effect);
  return index < sizeof(effects)/sizeof(effects[0]) ? effects[index].name : nullptr;
}
bool parseEffect(const char* name, Effect& effect) {
  if (!name) return false;
  for (uint8_t i=0; i<sizeof(effects)/sizeof(effects[0]); ++i) {
    if (strcmp(name,effects[i].name) == 0) { effect=Effect(i); return true; }
  }
  return false;
}
bool supportsEffect(Effect effect) {
  if (!effectName(effect)) return false;
  // Stage C strip settings and scenes can still contain these three IDs.
  if (EUPHORIA_STRIP_PROFILE && (effect==Effect::Pulse || effect==Effect::Candle || effect==Effect::Ocean)) return true;
  return (effects[uint8_t(effect)].profiles & (EUPHORIA_STRIP_PROFILE ? 2 : 1)) != 0;
}
bool validEffect(Effect effect, int periodMs) {
  return effectName(effect) && periodMs >= 1000 && periodMs <= 10000;
}
bool validState(const State& s) {
  return s.brightness <= 100 && s.lastNonZeroBrightness >= 1 &&
    s.lastNonZeroBrightness <= 100 && validEffect(s.effect,s.periodMs);
}
LightingEngine::LightingEngine() : state_{false,50,50,{255,255,255},Effect::Static,2000}, start_{0,0,0}, started_(0), duration_(0), effectStarted_(0) {}
Frame LightingEngine::targetForState(const State& state, uint32_t elapsed, float position) {
  if (!state.power || !state.brightness) return {0,0,0};
  float scale = state.brightness / 100.0f;
  Frame color = {float(state.color.r),float(state.color.g),float(state.color.b)};
  const float phase = float(elapsed % state.periodMs) / state.periodMs;
  switch (state.effect) {
    case Effect::Static: break;
    case Effect::Pulse: scale *= 1.0f - 0.75f * triangle(phase); break;
    case Effect::Candle: {
      const uint32_t interval = state.periodMs / 8;
      const uint32_t sample = elapsed / interval;
      const float t = float(elapsed % interval) / interval;
      const float flame = noise(sample)*(1-t) + noise(sample+1)*t;
      color = blend({255,75,12},{255,184,75},flame);
      scale *= 0.72f + 0.28f * flame;
      break;
    }
    case Effect::Breathing: scale *= 0.12f+0.88f*wave(phase); break;
    case Effect::ColourFlow: color=palette(spectrum,6,phase); break;
    case Effect::RgbCycle: color=palette(rgb,3,phase,0.35f); break;
    case Effect::SevenColour: color=palette(seven,7,phase,0.7f); break;
    case Effect::Fireplace: {
      const float heat=variation(elapsed,state.periodMs/6,459);
      color=blend({255,48,4},{255,151,38},heat);
      scale*=0.48f+0.52f*heat;
      break;
    }
    case Effect::Heartbeat: {
      const float first=smooth(1-fabsf(phase-0.19f)/0.14f);
      const float second=smooth(1-fabsf(phase-0.44f)/0.12f);
      scale*=0.35f+0.65f*fmaxf(first,0.68f*second);
      break;
    }
    case Effect::Sunset: color=palette(sunset,4,phase); break;
    case Effect::Ocean:
    case Effect::OceanWaves:
      color=palette(sea,4,EUPHORIA_STRIP_PROFILE ? position-phase : phase);
      break;
    case Effect::Aurora:
      color=palette(aurora,4,EUPHORIA_STRIP_PROFILE ? position+phase : phase);
      scale*=0.7f+0.3f*wave(phase+(EUPHORIA_STRIP_PROFILE ? position : 0));
      break;
    case Effect::Lavender: color=blend({100,48,209},{240,108,194},wave(phase)); break;
    case Effect::Moonlight:
      color={145,175,255};
      scale*=0.45f+0.25f*variation(elapsed,state.periodMs/2,13);
      break;
    case Effect::Sunrise: {
      const float dawn=smooth(float(elapsed)/(60.0f*state.periodMs));
      scale*=dawn;
      color=blend({255,62,8},{255,219,154},dawn);
      break;
    }
    case Effect::Starlight:
      color={182,205,255};
      scale*=0.32f+0.60f*variation(elapsed,state.periodMs/4,712);
      break;
    case Effect::Rainbow: color=palette(spectrum,6,position); break;
    case Effect::RainbowFlow: color=palette(spectrum,6,position-phase); break;
    case Effect::Running: scale*=0.10f+0.90f*smooth((wave(position*3-phase)-0.48f)*2.1f); break;
    case Effect::Meteor: {
      const float tail=clamp(1-wrap(phase-position)*3.6f);
      scale*=0.05f+0.95f*tail*tail*tail;
      break;
    }
    case Effect::ColourWave:
      color=blend(color,{134,65,240},wave(position-phase));
      scale*=0.50f+0.50f*wave(position*2-phase);
      break;
    case Effect::Wipe:
      scale*=smooth((1.2f*triangle(phase)-0.10f-position)*10);
      break;
    case Effect::Comet: {
      const float tail=clamp(1-wrap(phase-position)*7.0f);
      scale*=0.08f+0.92f*tail;
      color=blend(color,{255,232,215},smooth((tail-0.80f)*5));
      break;
    }
    case Effect::Scanner: scale*=0.06f+0.94f*smooth(1-fabsf(position-triangle(phase))*8); break;
    case Effect::CentreBurst:
      scale*=smooth(1-fabsf(fabsf(position-0.5f)*2-phase*1.25f)*5)*(1-phase);
      break;
    case Effect::Sparkle:
    case Effect::Twinkle: {
      const auto seed=uint32_t(position*65536)*104729u;
      const float envelope=variation(elapsed,state.periodMs/(state.effect==Effect::Sparkle ? 8 : 2),seed);
      scale*=state.effect==Effect::Sparkle ? 0.06f+0.94f*smooth((envelope-0.68f)*3.125f)
        : 0.12f+0.88f*envelope*envelope;
      break;
    }
    case Effect::Fire: {
      const float heat=clamp((1-position)*0.60f+0.55f*variation(elapsed,state.periodMs/8,uint32_t(position*32)*967u));
      color=blend({160,12,0},{255,197,52},heat);
      scale*=0.25f+0.75f*heat;
      break;
    }
  }
  return {color.r*scale,color.g*scale,color.b*scale};
}
bool LightingEngine::spatialOutput(uint32_t now) const {
  return spatial(state_.effect) || (uint32_t(now-started_) < duration_ && spatial(previous_.effect) && previous_.power);
}
Frame LightingEngine::render(uint32_t now, float position) const {
  const Frame target = targetForState(state_,now-effectStarted_,position);
  const uint32_t elapsed = now-started_;
  if (!duration_ || elapsed >= duration_) return target;
  const Frame source = previous_.power && spatial(previous_.effect)
    ? targetForState(previous_,previousEffectStarted_,position) : start_;
  return blend(source,target,float(elapsed)/duration_);
}
void LightingEngine::captureSpatialSource(uint32_t now) {
  previous_=state_;
  previousEffectStarted_=now-effectStarted_;
}
void LightingEngine::beginTransition(Frame start,uint32_t now,uint32_t duration) { start_=start; started_=now; duration_=duration; }
bool LightingEngine::restore(const State& state,uint32_t now,uint8_t powerOn) {
  if (!validState(state)) return false;
  previous_={};
  state_=state;
  if (!supportsEffect(state_.effect)) state_.effect=Effect::Static;
  state_.power=powerOn==1 || (powerOn==2 && state.power);
  if(state_.power && !state_.brightness) state_.brightness=state_.lastNonZeroBrightness;
  effectStarted_=now;
  beginTransition({0,0,0},now,state_.power ? transition(600) : 0);
  return true;
}
bool LightingEngine::applyScene(const State& scene,uint32_t now) {
  if(!validState(scene) || !supportsEffect(scene.effect)) return false; Frame start=render(now); captureSpatialSource(now); state_=scene; effectStarted_=now; beginTransition(start,now,transition(1000)); return true;
}
bool LightingEngine::applyCommand(const State& state,uint32_t now,uint32_t duration) {
  if(!validState(state) || !supportsEffect(state.effect)) return false; Frame start=render(now); captureSpatialSource(now); bool oldPower=state_.power; bool resetEffect=state.effect!=state_.effect || state.periodMs!=state_.periodMs || (!oldPower && state.power);
  state_=state; if(resetEffect) effectStarted_=now;
  beginTransition(start,now,duration==UINT32_MAX ? (oldPower==state.power?150:transition(state.power?600:500)) : duration);
  return true;
}
bool LightingEngine::setBrightness(int value,uint32_t now) {
  if(value<0 || value>100) return false;
  Frame start=render(now); captureSpatialSource(now); state_.brightness=uint8_t(value); if(value>0) state_.lastNonZeroBrightness=uint8_t(value);
  beginTransition(start,now,150); return true;
}
void LightingEngine::setPower(bool on,uint32_t now) {
  if(state_.power==on) return; Frame start=render(now); captureSpatialSource(now); state_.power=on;
  if(on && !state_.brightness) state_.brightness=state_.lastNonZeroBrightness;
  if(on) effectStarted_=now; beginTransition(start,now,transition(on?600:500));
}
void LightingEngine::setColor(Rgb color,uint32_t now,bool scene) {
  Frame start=render(now); captureSpatialSource(now); state_.color=color; beginTransition(start,now,scene?transition(1000):150);
}
bool LightingEngine::setEffect(Effect effect,int periodMs,uint32_t now) {
  if(!supportsEffect(effect) || !validEffect(effect,periodMs)) return false;
  Frame start=render(now); captureSpatialSource(now); state_.effect=effect; state_.periodMs=uint16_t(periodMs); effectStarted_=now; beginTransition(start,now,150); return true;
}
}
