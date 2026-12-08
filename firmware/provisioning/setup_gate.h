#pragma once
#include <stdint.h>
namespace euphoria {
enum class ProductType : uint8_t { Lamp=1, Strip=2 };
enum class SetupPhase : uint8_t { Idle, Authenticating, Ready, Joining, Online, RetryWait, Failed };
// Gate only. Authentication is the responsibility of a secure transport adapter.
class SetupGate {
public:
  SetupGate();
  bool begin(bool secureTransportAvailable,uint32_t now);
  bool authenticated(uint32_t now);
  bool beginJoin(uint32_t now);
  bool joined(uint32_t now);
  bool joinFailed(uint32_t now);
  bool retry(uint32_t now);
  void cancel();
  void tick(uint32_t now);
  SetupPhase phase() const { return phase_; }
  uint8_t attempts() const { return attempts_; }
private: SetupPhase phase_; uint32_t started_,waitMs_; uint8_t attempts_;
};
bool stableIdFromMac(const uint8_t mac[6],char out[13]);
}
