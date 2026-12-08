#pragma once
#include "setup_gate.h"
#include <stdint.h>
namespace euphoria {
class MdnsAdvertiser {
public:
  MdnsAdvertiser():active_(false) {}
  // secureServerReady must reflect a running authenticated TLS server, never a client request.
  bool start(const char* stableId, ProductType product, uint16_t tlsPort, bool secureServerReady);
  void stop();
  bool active() const { return active_; }
private: bool active_;
};
}
