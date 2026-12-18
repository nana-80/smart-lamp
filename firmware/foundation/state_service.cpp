#include "state_service.h"
#include <string.h>
namespace euphoria {
bool validCommandId(const char* id) {
  if(!id || strnlen(id,37)!=36) return false;
  for(int i=0;i<36;i++) { char c=id[i]; if(i==8 || i==13 || i==18 || i==23) { if(c!='-') return false; } else if(!((c>='0'&&c<='9')||(c>='a'&&c<='f'))) return false; }
  return id[14]>='1' && id[14]<='8' && (id[19]=='8' || id[19]=='9' || id[19]=='a' || id[19]=='b');
}
static bool same(const StateCommand& a,const StateCommand& b) {
  if(a.fields!=b.fields || a.sceneTransition!=b.sceneTransition) return false;
  if(strcmp(a.expectedBoot,b.expectedBoot) || (a.expectedBoot[0] && a.expectedRevision!=b.expectedRevision)) return false;
  if((a.fields&SetPower) && a.power!=b.power) return false;
  if((a.fields&SetBrightness) && a.brightness!=b.brightness) return false;
  if((a.fields&SetColor) && (a.color.r!=b.color.r || a.color.g!=b.color.g || a.color.b!=b.color.b)) return false;
  if((a.fields&SetEffect) && (a.effect!=b.effect || a.periodMs!=b.periodMs)) return false;
  return true;
}
bool StateService::hasCommandId(const char* id) const { if(!validCommandId(id)) return false; for(size_t i=0;i<count_;i++) if(strcmp(history_[i].command.id,id)==0) return true; return false; }
bool StateService::applySchedule(bool on,bool warm,uint32_t now,uint32_t duration,StateSnapshot& response) {
  if(revision_==UINT32_MAX) return false;
  State next=controller_.state();
  next.power=on;
  if(on) {
    next.brightness=next.lastNonZeroBrightness;
    next.color=warm ? Rgb{255,182,109} : Rgb{199,222,255};
    next.effect=Effect::Static;
  }
  if(!controller_.applyCommand(next,now,duration)) return false;
  ++revision_;
  response=snapshot();
  return true;
}
CommandResult StateService::apply(const StateCommand& c,uint32_t now,StateSnapshot& response,const char* bootId) {
  if(!validCommandId(c.id) || !c.fields || (c.fields&~uint8_t(15))) return CommandResult::Invalid;
  if((c.fields&SetBrightness) && (c.brightness<0 || c.brightness>100)) return CommandResult::Invalid;
  if((c.fields&SetEffect) && (!supportsEffect(c.effect) || !validEffect(c.effect,c.periodMs))) return CommandResult::Invalid;
  for(size_t i=0;i<count_;i++) if(strcmp(history_[i].command.id,c.id)==0) { if(!same(history_[i].command,c)) return CommandResult::Conflict; response=history_[i].response; return CommandResult::Duplicate; }
  if(c.expectedBoot[0] && (!bootId || strcmp(c.expectedBoot,bootId) || c.expectedRevision!=revision_))
    return CommandResult::StaleState;
  if(revision_==UINT32_MAX) return CommandResult::RevisionExhausted;
  State next=controller_.state();
  if(c.fields&SetBrightness) { next.brightness=uint8_t(c.brightness); if(c.brightness>0) next.lastNonZeroBrightness=uint8_t(c.brightness); }
  if(c.fields&SetPower) { next.power=c.power; if(next.power && !next.brightness && !(c.fields&SetBrightness)) next.brightness=next.lastNonZeroBrightness; }
  if(c.fields&SetColor) next.color=c.color;
  if(c.fields&SetEffect) { next.effect=c.effect; next.periodMs=uint16_t(c.periodMs); }
  if(!(c.sceneTransition ? controller_.applyScene(next,now) : controller_.applyCommand(next,now))) return CommandResult::Invalid;
  ++revision_; response=snapshot(); history_[next_]={c,response}; next_=(next_+1)%8; if(count_<8) ++count_; return CommandResult::Applied;
}
}
