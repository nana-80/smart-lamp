#pragma once
#include <stddef.h>
#include <stdint.h>

namespace euphoria {
// Persistent per-device identity. Creation requires an active radio for the ESP
// hardware RNG. NVS flash encryption must be enabled for physical secrecy.
class DeviceIdentity {
public:
  explicit DeviceIdentity(const char* storageNamespace="euphoria-id"): storageNamespace_(storageNamespace) {}
  static bool protectedStorageAvailable();
  bool load();
  bool createIfMissing();
  const char* certificate() const { return data_.certificate; }
  const char* privateKey() const { return data_.privateKey; }
  const char* token() const { return data_.token; }
  const char* hostname() const { return data_.hostname; }
  bool configured() const { return ready_; }
private:
  struct Record { uint32_t version; char hostname[40]; char certificate[1536]; char privateKey[512]; char token[65]; uint8_t digest[32]; } data_ = {};
  bool ready_ = false;
  const char* storageNamespace_;
  bool valid() const;
  bool createNow();
};
}
