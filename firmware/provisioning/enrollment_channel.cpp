#include "enrollment_channel.h"
#include <mbedtls/gcm.h>
#include <mbedtls/md.h>
#include <mbedtls/platform_util.h>
#include <mbedtls/sha256.h>
#include <string.h>
#include <limits.h>
namespace euphoria {
static void put64(uint8_t* out,uint64_t value) { for(int i=7;i>=0;--i){out[i]=uint8_t(value);value>>=8;} }
static uint64_t get64(const uint8_t* in) { uint64_t value=0;for(int i=0;i<8;++i)value=(value<<8)|in[i];return value; }
static int hmac(const uint8_t* key,size_t keyLen,const uint8_t* data,size_t len,uint8_t out[32]) {
  return mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),key,keyLen,data,len,out);
}
static bool expand(const uint8_t prk[32],const char* label,uint8_t key[32]) {
  uint8_t info[64]; size_t n=strlen(label); if(n+1>sizeof(info))return false;
  memcpy(info,label,n);info[n]=1;return hmac(prk,32,info,n+1,key)==0;
}
void EnrollmentChannel::close() {
  mbedtls_platform_zeroize(rx_,sizeof(rx_));mbedtls_platform_zeroize(tx_,sizeof(tx_));
  mbedtls_platform_zeroize(hash_,sizeof(hash_));rxSequence_=txSequence_=0;ready_=false;
}
bool EnrollmentChannel::begin(const uint8_t shared[32],const uint8_t* transcript,size_t length) {
  close();if(!shared||!transcript||length!=162)return false;
  uint8_t nonzero=0;for(size_t i=0;i<32;i++)nonzero|=shared[i];if(!nonzero)return false;
  uint8_t prk[32];int rc=mbedtls_sha256_ret(transcript,length,hash_,0);
  if(!rc)rc=hmac(hash_,32,shared,32,prk);
  if(!rc && (!expand(prk,"euphoria-v2-phone-to-lamp",rx_) || !expand(prk,"euphoria-v2-lamp-to-phone",tx_)))rc=-1;
  mbedtls_platform_zeroize(prk,sizeof(prk));if(rc){close();return false;}ready_=true;return true;
}
static void metadata(const uint8_t hash[32],uint8_t direction,uint64_t seq,uint8_t nonce[12],uint8_t aad[41]) {
  memset(nonce,0,12);nonce[3]=direction;put64(nonce+4,seq);
  memcpy(aad,hash,32);aad[32]=direction;put64(aad+33,seq);
}
bool EnrollmentChannel::open(const uint8_t* frame,size_t length,uint8_t* plain,size_t capacity,size_t* written) {
  if(!ready_||!frame||length<24||length>4120||!plain||!written||capacity<length-24||rxSequence_>=INT64_MAX)return false;
  *written=0;const uint64_t seq=get64(frame);if(seq!=rxSequence_)return false;
  uint8_t nonce[12],aad[41];metadata(hash_,1,seq,nonce,aad);
  mbedtls_gcm_context gcm;mbedtls_gcm_init(&gcm);
  int rc=mbedtls_gcm_setkey(&gcm,MBEDTLS_CIPHER_ID_AES,rx_,256);
  if(!rc)rc=mbedtls_gcm_auth_decrypt(&gcm,length-24,nonce,sizeof(nonce),aad,sizeof(aad),frame+length-16,16,frame+8,plain);
  mbedtls_gcm_free(&gcm);
  if(rc){mbedtls_platform_zeroize(plain,length-24);return false;}++rxSequence_;*written=length-24;return true;
}
bool EnrollmentChannel::seal(const uint8_t* plain,size_t length,uint8_t* frame,size_t capacity,size_t* written) {
  if(!ready_||(!plain&&length)||length>4096||!frame||!written||capacity<length+24||txSequence_>=INT64_MAX)return false;
  *written=0;const uint64_t seq=txSequence_++;uint8_t nonce[12],aad[41];metadata(hash_,2,seq,nonce,aad);put64(frame,seq);
  mbedtls_gcm_context gcm;mbedtls_gcm_init(&gcm);int rc=mbedtls_gcm_setkey(&gcm,MBEDTLS_CIPHER_ID_AES,tx_,256);
  if(!rc)rc=mbedtls_gcm_crypt_and_tag(&gcm,MBEDTLS_GCM_ENCRYPT,length,nonce,sizeof(nonce),aad,sizeof(aad),plain,frame+8,16,frame+8+length);
  mbedtls_gcm_free(&gcm);if(rc)return false;*written=length+24;return true;
}
}
