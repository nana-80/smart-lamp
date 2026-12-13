#include "factory_identity.h"
#include "device_identity.h"
#include <Preferences.h>
#include <esp_flash_encrypt.h>
#include <mbedtls/ctr_drbg.h>
#include <mbedtls/entropy.h>
#include <mbedtls/pk.h>
#include <mbedtls/platform_util.h>
#include <mbedtls/sha256.h>
#include <mbedtls/x509_crt.h>
#include <sdkconfig.h>
#include <string.h>

namespace euphoria {
static constexpr size_t kTranscriptLength=22+12+4*32;
static const char kDomain[]="euphoria-enrollment-v2";
void FactoryIdentity::clear() {
  mbedtls_platform_zeroize(privateKey_,sizeof(privateKey_));
  memset(certificate_,0,sizeof(certificate_)); ready_=false;
}
bool FactoryIdentity::loadLocal(DeviceIdentity& identity) {
  clear();
  if (!identity.createIfMissing()) return false;
  const size_t certLength=strlen(identity.certificate()), keyLength=strlen(identity.privateKey());
  if (!certLength || certLength>=sizeof(certificate_) || !keyLength || keyLength>=sizeof(privateKey_)) return false;
  memcpy(certificate_,identity.certificate(),certLength+1);
  memcpy(privateKey_,identity.privateKey(),keyLength+1);
  ready_=true;
  return true;
}
bool FactoryIdentity::load() {
  clear();
#if !defined(EUPHORIA_ALLOW_UNENCRYPTED_TEST_STORAGE) || !EUPHORIA_ALLOW_UNENCRYPTED_TEST_STORAGE
#if !defined(CONFIG_NVS_ENCRYPTION) || !CONFIG_NVS_ENCRYPTION
  return false;
#else
  if (!esp_flash_encryption_enabled()) return false;
#endif
#endif
  Preferences prefs;
  if (!prefs.begin("euph-factory",true)) return false;
  const size_t certLength=prefs.getString("certificate",certificate_,sizeof(certificate_));
  const size_t keyLength=prefs.getString("private-key",privateKey_,sizeof(privateKey_));
  prefs.end();
  if (!certLength || certLength>sizeof(certificate_) || !keyLength || keyLength>sizeof(privateKey_)) { clear(); return false; }
  mbedtls_x509_crt cert; mbedtls_pk_context key;
  mbedtls_x509_crt_init(&cert); mbedtls_pk_init(&key);
  int result=mbedtls_x509_crt_parse(&cert,reinterpret_cast<const unsigned char*>(certificate_),certLength);
  if(!result) result=mbedtls_pk_parse_key(&key,reinterpret_cast<const unsigned char*>(privateKey_),keyLength,nullptr,0);
  if(!result && (!mbedtls_pk_can_do(&key,MBEDTLS_PK_ECDSA) ||
                 mbedtls_pk_ec(key)->grp.id!=MBEDTLS_ECP_DP_SECP256R1)) result=-1;
  if(!result) result=mbedtls_pk_check_pair(&cert.pk,&key);
  mbedtls_pk_free(&key); mbedtls_x509_crt_free(&cert);
  ready_=result==0; if(!ready_) clear(); return ready_;
}
bool FactoryIdentity::signTranscript(const uint8_t* transcript,size_t length,uint8_t* signature,size_t capacity,size_t* signatureLength) {
  if(!ready_ || !transcript || length!=kTranscriptLength || memcmp(transcript,kDomain,sizeof(kDomain)-1) ||
     !signature || capacity<72 || !signatureLength) return false;
  *signatureLength=0;
  uint8_t digest[32]; mbedtls_pk_context key; mbedtls_entropy_context entropy; mbedtls_ctr_drbg_context rng;
  mbedtls_pk_init(&key); mbedtls_entropy_init(&entropy); mbedtls_ctr_drbg_init(&rng);
  int result=mbedtls_sha256_ret(transcript,length,digest,0);
  if(!result) result=mbedtls_pk_parse_key(&key,reinterpret_cast<const unsigned char*>(privateKey_),strlen(privateKey_)+1,nullptr,0);
  const char personal[]="euphoria-factory-sign-v2";
  if(!result) result=mbedtls_ctr_drbg_seed(&rng,mbedtls_entropy_func,&entropy,reinterpret_cast<const unsigned char*>(personal),sizeof(personal)-1);
  if(!result) result=mbedtls_pk_sign(&key,MBEDTLS_MD_SHA256,digest,sizeof(digest),signature,signatureLength,mbedtls_ctr_drbg_random,&rng);
  mbedtls_platform_zeroize(digest,sizeof(digest)); mbedtls_ctr_drbg_free(&rng); mbedtls_entropy_free(&entropy); mbedtls_pk_free(&key);
  if(result) { *signatureLength=0; return false; } return true;
}
}
