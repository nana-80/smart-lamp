#include "device_identity.h"
#include <Preferences.h>
#include <esp_system.h>
#include <esp_flash_encrypt.h>
#include <sdkconfig.h>
#include <mbedtls/ecdsa.h>
#include <mbedtls/entropy.h>
#include <mbedtls/ctr_drbg.h>
#include <mbedtls/pk.h>
#include <mbedtls/x509_crt.h>
#include <mbedtls/oid.h>
#include <mbedtls/sha256.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include <freertos/semphr.h>

namespace euphoria {
bool DeviceIdentity::protectedStorageAvailable() {
#if defined(EUPHORIA_ALLOW_UNENCRYPTED_TEST_STORAGE) && EUPHORIA_ALLOW_UNENCRYPTED_TEST_STORAGE
  return true; // Test-only firmware, never a release configuration.
#elif defined(CONFIG_NVS_ENCRYPTION) && CONFIG_NVS_ENCRYPTION
  return esp_flash_encryption_enabled();
#else
  return false;
#endif
}
bool DeviceIdentity::valid() const {
  if (data_.version != 1 || strnlen(data_.hostname,sizeof(data_.hostname)) >= sizeof(data_.hostname) ||
      strnlen(data_.certificate,sizeof(data_.certificate)) >= sizeof(data_.certificate) ||
      strnlen(data_.privateKey,sizeof(data_.privateKey)) >= sizeof(data_.privateKey) ||
      strnlen(data_.token,sizeof(data_.token)) != 64 || !data_.hostname[0] || !data_.certificate[0] || !data_.privateKey[0]) return false;
  uint8_t digest[32]; if (mbedtls_sha256_ret(reinterpret_cast<const uint8_t*>(&data_),offsetof(Record,digest),digest,0)) return false;
  uint8_t difference=0; for(size_t i=0;i<sizeof(digest);i++) difference |= digest[i]^data_.digest[i];
  return difference==0;
}
bool DeviceIdentity::load() {
  ready_=false; if(!protectedStorageAvailable()) return false; Preferences prefs;
  if (!prefs.begin(storageNamespace_,true)) return false;
  size_t size=prefs.getBytesLength("identity");
  size_t read=size==sizeof(data_) ? prefs.getBytes("identity",&data_,sizeof(data_)) : 0;
  prefs.end(); ready_=read==sizeof(data_) && valid(); return ready_;
}
bool DeviceIdentity::createIfMissing() {
  if(!protectedStorageAvailable()) return false;
  if(load()) return true;
  struct Work { DeviceIdentity* identity; SemaphoreHandle_t done; bool result; } work={this,xSemaphoreCreateBinary(),false};
  if(!work.done) return false;
  auto run=[](void* context) { Work* item=static_cast<Work*>(context); item->result=item->identity->createNow(); xSemaphoreGive(item->done); vTaskDelete(nullptr); };
  if(xTaskCreate(run,"lamp-identity",16384,&work,1,nullptr)!=pdPASS) { vSemaphoreDelete(work.done); return false; }
  xSemaphoreTake(work.done,portMAX_DELAY); vSemaphoreDelete(work.done); return work.result;
}
bool DeviceIdentity::createNow() {
  if (load()) return true;
  // A damaged or unknown record must never silently rotate an existing identity.
  Preferences existing; if(!existing.begin(storageNamespace_,false)) return false;
  bool exists=existing.isKey("identity"); existing.end(); if(exists) return false;
  memset(&data_,0,sizeof(data_)); data_.version=1;
  uint8_t mac[6], random[32]; if(esp_read_mac(mac,ESP_MAC_WIFI_STA)!=ESP_OK) return false;
  snprintf(data_.hostname,sizeof(data_.hostname),"euphoria-%02x%02x%02x%02x%02x%02x.local",mac[0],mac[1],mac[2],mac[3],mac[4],mac[5]);
  esp_fill_random(random,sizeof(random)); const char* hex="0123456789abcdef";
  for(size_t i=0;i<sizeof(random);i++){data_.token[2*i]=hex[random[i]>>4]; data_.token[2*i+1]=hex[random[i]&15];} memset(random,0,sizeof(random));
  mbedtls_entropy_context entropy; mbedtls_ctr_drbg_context rng; mbedtls_pk_context key; mbedtls_x509write_cert cert; mbedtls_mpi serial;
  mbedtls_entropy_init(&entropy); mbedtls_ctr_drbg_init(&rng); mbedtls_pk_init(&key); mbedtls_x509write_crt_init(&cert); mbedtls_mpi_init(&serial);
  const char* personalization="euphoria-device-identity-v1"; int rc=mbedtls_ctr_drbg_seed(&rng,mbedtls_entropy_func,&entropy,reinterpret_cast<const uint8_t*>(personalization),strlen(personalization));
  if(!rc) rc=mbedtls_pk_setup(&key,mbedtls_pk_info_from_type(MBEDTLS_PK_ECKEY));
  if(!rc) rc=mbedtls_ecp_gen_key(MBEDTLS_ECP_DP_SECP256R1,mbedtls_pk_ec(key),mbedtls_ctr_drbg_random,&rng);
  if(!rc) rc=mbedtls_pk_write_key_pem(&key,reinterpret_cast<unsigned char*>(data_.privateKey),sizeof(data_.privateKey));
  char subject[80]; snprintf(subject,sizeof(subject),"CN=%s",data_.hostname);
  mbedtls_x509write_crt_set_subject_key(&cert,&key); mbedtls_x509write_crt_set_issuer_key(&cert,&key);
  mbedtls_x509write_crt_set_md_alg(&cert,MBEDTLS_MD_SHA256);
  if(!rc) rc=mbedtls_x509write_crt_set_subject_name(&cert,subject);
  if(!rc) rc=mbedtls_x509write_crt_set_issuer_name(&cert,subject);
  if(!rc) rc=mbedtls_mpi_fill_random(&serial,16,mbedtls_ctr_drbg_random,&rng);
  if(!rc) rc=mbedtls_x509write_crt_set_serial(&cert,&serial);
  if(!rc) rc=mbedtls_x509write_crt_set_validity(&cert,"20250101000000","20450101000000");
  // DER GeneralNames: sequence containing one DNS name (context tag 2).
  unsigned char san[64]; size_t hostLength=strlen(data_.hostname); san[0]=0x30; san[1]=hostLength+2; san[2]=0x82; san[3]=hostLength; memcpy(san+4,data_.hostname,hostLength);
  if(!rc) rc=mbedtls_x509write_crt_set_extension(&cert,MBEDTLS_OID_SUBJECT_ALT_NAME,MBEDTLS_OID_SIZE(MBEDTLS_OID_SUBJECT_ALT_NAME),0,san,hostLength+4);
  if(!rc) rc=mbedtls_x509write_crt_pem(&cert,reinterpret_cast<unsigned char*>(data_.certificate),sizeof(data_.certificate),mbedtls_ctr_drbg_random,&rng);
  mbedtls_mpi_free(&serial); mbedtls_x509write_crt_free(&cert); mbedtls_pk_free(&key); mbedtls_ctr_drbg_free(&rng); mbedtls_entropy_free(&entropy);
  if(rc || mbedtls_sha256_ret(reinterpret_cast<const uint8_t*>(&data_),offsetof(Record,digest),data_.digest,0)) { memset(&data_,0,sizeof(data_)); return false; }
  Preferences prefs; if(!prefs.begin(storageNamespace_,false)) { memset(&data_,0,sizeof(data_)); return false; }
  size_t written=prefs.putBytes("identity",&data_,sizeof(data_)); prefs.end();
  if(written!=sizeof(data_)) { memset(&data_,0,sizeof(data_)); return false; }
  return load();
}
}
