#include "persistence.h"
namespace euphoria {
static uint32_t checksum(const uint8_t* p,size_t n) { uint32_t h=2166136261u; while(n--) { h^=*p++; h*=16777619u; } return h; }
bool encodeState(const State& s,uint8_t out[RECORD_SIZE]) {
  if (!validState(s)) return false;
  out[0]='E'; out[1]='U'; out[2]=uint8_t(s.effect)<=uint8_t(Effect::Pulse)?1:3; out[3]=s.power?1:0; out[4]=s.brightness; out[5]=s.lastNonZeroBrightness;
  out[6]=s.color.r; out[7]=s.color.g; out[8]=s.color.b; out[9]=uint8_t(s.effect); out[10]=uint8_t(s.periodMs); out[11]=uint8_t(s.periodMs>>8);
  uint32_t h=checksum(out,12); for(int i=0;i<4;++i) out[12+i]=uint8_t(h>>(8*i)); return true;
}
bool decodeState(const uint8_t* p,size_t n,State& out) {
  if(!p || n!=RECORD_SIZE || p[0]!='E' || p[1]!='U' || (p[2]!=1 && p[2]!=2 && p[2]!=3) || p[3]>1) return false;
  uint32_t h=0; for(int i=0;i<4;++i) h|=uint32_t(p[12+i])<<(8*i); if(h!=checksum(p,12)) return false;
  State candidate={p[3]!=0,p[4],p[5],{p[6],p[7],p[8]},Effect(p[9]),uint16_t(p[10]|(uint16_t(p[11])<<8))};
  if(p[2]==1 && p[9]>uint8_t(Effect::Pulse)) return false;
  if(p[2]==2 && p[9]>uint8_t(Effect::Wipe)) return false;
  if(p[2]==2 && candidate.effect==Effect::Rainbow) candidate.effect=Effect::RainbowFlow;
  if(!validState(candidate)) return false; out=candidate; return true;
}
bool Persistence::load(LightingEngine& engine,uint32_t now,uint8_t powerOn) {
  uint8_t data[RECORD_SIZE]; size_t length=0; State s;
  if(!store_.read(data,sizeof(data),length) || !decodeState(data,length,s)) return false;
  dirty_=false; return engine.restore(s,now,powerOn);
}
bool Persistence::tick(const State& state,uint32_t now) {
  if(!dirty_ || uint32_t(now-changed_)<2000) return true;
  if(!flush(state)) { changed_=now; return false; }
  return true;
}
bool Persistence::flush(const State& state) {
  if(!dirty_) return true;
  uint8_t data[RECORD_SIZE];
  if(!encodeState(state,data) || !store_.write(data,sizeof(data))) return false;
  dirty_=false; return true;
}
}
