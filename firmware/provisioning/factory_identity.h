#pragma once
#include <stddef.h>
#include <stdint.h>

namespace euphoria {
class DeviceIdentity;
// Holds the key and certificate used to authenticate an enrollment transcript.
class FactoryIdentity {
public:
  bool load();
  bool loadLocal(DeviceIdentity& identity);
  bool ready() const { return ready_; }
  const char* certificate() const { return ready_ ? certificate_ : nullptr; }
  // Sign the exact 162-byte v2 transcript constructed from the live session.
  // Signature is DER-encoded ECDSA P-256 with SHA-256.
  bool signTranscript(const uint8_t* transcript, size_t transcriptLength,
                      uint8_t* signature, size_t capacity, size_t* signatureLength);
  void clear();
private:
  char certificate_[1536]={};
  char privateKey_[512]={};
  bool ready_=false;
};
}
