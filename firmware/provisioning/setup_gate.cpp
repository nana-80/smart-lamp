#include "setup_gate.h"
namespace euphoria {
SetupGate::SetupGate():phase_(SetupPhase::Idle),started_(0),waitMs_(0),attempts_(0) {}
bool SetupGate::begin(bool secure,uint32_t now) { if(phase_!=SetupPhase::Idle || !secure) return false; phase_=SetupPhase::Authenticating; started_=now; attempts_=0; return true; }
bool SetupGate::authenticated(uint32_t now) { if(phase_!=SetupPhase::Authenticating || uint32_t(now-started_)>=60000) return false; phase_=SetupPhase::Ready; started_=now; return true; }
bool SetupGate::beginJoin(uint32_t now) { if(phase_!=SetupPhase::Ready || uint32_t(now-started_)>=120000) return false; phase_=SetupPhase::Joining; started_=now; ++attempts_; return true; }
bool SetupGate::joined(uint32_t now) { if(phase_!=SetupPhase::Joining || uint32_t(now-started_)>=30000) return false; phase_=SetupPhase::Online; return true; }
bool SetupGate::joinFailed(uint32_t now) { if(phase_!=SetupPhase::Joining) return false; if(attempts_>=4) { phase_=SetupPhase::Failed; return true; } waitMs_=1000u << (attempts_-1); started_=now; phase_=SetupPhase::RetryWait; return true; }
bool SetupGate::retry(uint32_t now) { if(phase_!=SetupPhase::RetryWait || uint32_t(now-started_)<waitMs_) return false; phase_=SetupPhase::Ready; started_=now; return true; }
void SetupGate::cancel() { phase_=SetupPhase::Idle; attempts_=0; started_=0; waitMs_=0; }
void SetupGate::tick(uint32_t now) { if((phase_==SetupPhase::Authenticating && uint32_t(now-started_)>=60000) || (phase_==SetupPhase::Ready && uint32_t(now-started_)>=120000)) phase_=SetupPhase::Failed; else if(phase_==SetupPhase::Joining && uint32_t(now-started_)>=30000) joinFailed(now); }
bool stableIdFromMac(const uint8_t mac[6],char out[13]) {
  if(!mac || !out || (mac[0]&1)) return false;
  bool zero=true,ones=true; for(int i=0;i<6;i++) { zero &= mac[i]==0; ones &= mac[i]==255; } if(zero || ones) return false;
  const char* hex="0123456789ABCDEF"; for(int i=0;i<6;i++) { out[2*i]=hex[mac[i]>>4]; out[2*i+1]=hex[mac[i]&15]; } out[12]='\0'; return true;
}
}
