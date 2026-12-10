#include "secure_enrollment_session.h"
namespace euphoria {
bool SecureEnrollmentSession::begin(bool windowOpen,bool alreadyOwned,const char deviceId[12],
 const uint8_t phoneNonce[32],const uint8_t phonePublicKey[32],EnrollmentHello& hello) {
  if(active_ || !windowOpen || alreadyOwned || !factory_.ready())return false;
  active_=createEnrollmentHello(factory_,deviceId,phoneNonce,phonePublicKey,hello,channel_);
  return active_;
}
bool SecureEnrollmentSession::openFrame(bool windowOpen,const uint8_t* frame,size_t size,
 uint8_t* output,size_t capacity,size_t* written) {
  if(!active_ || !windowOpen){close();return false;}
  // Close on authentication, sequencing or framing failure: no downgrade or retry
  // on the same nonce stream after malformed or replayed traffic.
  if(!channel_.open(frame,size,output,capacity,written)){close();return false;}return true;
}
bool SecureEnrollmentSession::sealFrame(bool windowOpen,const uint8_t* plain,size_t size,
 uint8_t* output,size_t capacity,size_t* written) {
  if(!active_ || !windowOpen){close();return false;}
  if(!channel_.seal(plain,size,output,capacity,written)){close();return false;}return true;
}
void SecureEnrollmentSession::close(){channel_.close();active_=false;}
}
