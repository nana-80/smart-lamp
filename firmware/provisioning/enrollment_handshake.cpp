#include "enrollment_handshake.h"
#include <esp_system.h>
#include <mbedtls/ecdh.h>
#include <mbedtls/platform_util.h>
#include <string.h>
namespace euphoria {
static int randomBytes(void*,unsigned char* output,size_t size) { esp_fill_random(output,size); return 0; }
bool createEnrollmentHello(FactoryIdentity& identity,const char deviceId[12],
  const uint8_t phoneNonce[32],const uint8_t phonePublicKey[32],
  EnrollmentHello& response,EnrollmentChannel& channel) {
  channel.close(); memset(&response,0,sizeof(response));
  if(!identity.ready() || !deviceId || !phoneNonce || !phonePublicKey) return false;
  uint8_t nonceBits=0,keyBits=0;
  for(size_t i=0;i<32;i++){nonceBits|=phoneNonce[i];keyBits|=phonePublicKey[i];}
  if(!nonceBits || !keyBits) return false;
  for(size_t i=0;i<12;i++) if(!((deviceId[i]>='0' && deviceId[i]<='9')||(deviceId[i]>='a' && deviceId[i]<='f'))) return false;
  mbedtls_ecdh_context ecdh; mbedtls_ecdh_init(&ecdh);
  uint8_t encodedPublic[33]={},peerPublic[33]={},shared[32]={},transcript[162]={};
  size_t publicLength=0,sharedLength=0;peerPublic[0]=32;memcpy(peerPublic+1,phonePublicKey,32);
  int rc=mbedtls_ecdh_setup(&ecdh,MBEDTLS_ECP_DP_CURVE25519);
  if(!rc) rc=mbedtls_ecdh_make_public(&ecdh,&publicLength,encodedPublic,sizeof(encodedPublic),randomBytes,nullptr);
  if(!rc && (publicLength!=33 || encodedPublic[0]!=32))rc=-1;
  if(!rc) rc=mbedtls_ecdh_read_public(&ecdh,peerPublic,sizeof(peerPublic));
  if(!rc) rc=mbedtls_ecdh_calc_secret(&ecdh,&sharedLength,shared,sizeof(shared),randomBytes,nullptr);
  if(!rc && sharedLength!=32)rc=-1;
  if(!rc) {
    esp_fill_random(response.nonce,sizeof(response.nonce)); memcpy(response.publicKey,encodedPublic+1,32);
    static const char domain[]="euphoria-enrollment-v2";
    size_t pos=0;memcpy(transcript+pos,domain,22);pos+=22;memcpy(transcript+pos,deviceId,12);pos+=12;
    memcpy(transcript+pos,phoneNonce,32);pos+=32;memcpy(transcript+pos,response.nonce,32);pos+=32;
    memcpy(transcript+pos,phonePublicKey,32);pos+=32;memcpy(transcript+pos,response.publicKey,32);
    if(!identity.signTranscript(transcript,sizeof(transcript),response.signature,sizeof(response.signature),&response.signatureLength) ||
       !channel.begin(shared,transcript,sizeof(transcript)))rc=-1;
  }
  mbedtls_platform_zeroize(shared,sizeof(shared));mbedtls_platform_zeroize(transcript,sizeof(transcript));mbedtls_ecdh_free(&ecdh);
  if(rc){channel.close();memset(&response,0,sizeof(response));return false;}return true;
}
}
