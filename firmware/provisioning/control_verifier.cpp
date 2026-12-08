#include "control_verifier.h"
#include <mbedtls/sha256.h>
#include <string.h>
namespace euphoria {
ControlVerifier::ControlVerifier():digest_{0},configured_(false) {}
bool ControlVerifier::configure(const uint8_t digest[32]) {
  clear(); if(!digest) return false; uint8_t combined=0; for(size_t i=0;i<32;i++) combined|=digest[i];
  if(!combined) return false; memcpy(digest_,digest,32); configured_=true; return true;
}
void ControlVerifier::clear() { volatile uint8_t* p=digest_; for(size_t i=0;i<32;i++) p[i]=0; configured_=false; }
bool ControlVerifier::authorize(const char* token,size_t length,bool transportTrusted) const {
  if(!configured_ || !transportTrusted || !token || length!=64) return false;
  for(size_t i=0;i<length;i++) { char c=token[i]; if(!((c>='0' && c<='9') || (c>='a' && c<='f'))) return false; }
  uint8_t actual[32]; if(mbedtls_sha256_ret(reinterpret_cast<const unsigned char*>(token),length,actual,0)!=0) return false;
  uint8_t diff=0; for(size_t i=0;i<32;i++) diff|=uint8_t(actual[i]^digest_[i]);
  volatile uint8_t* wipe=actual; for(size_t i=0;i<32;i++) wipe[i]=0; return diff==0;
}
}
