#pragma once
#include <stddef.h>
#include <stdint.h>
namespace euphoria {
// Primitive only: caller must enforce authenticated TLS and never derive the
// transportTrusted flag from the request. Not an HTTP server or pairing system.
class ControlVerifier {
public:
  ControlVerifier();
  bool configure(const uint8_t digest[32]);
  void clear();
  bool authorize(const char* token, size_t length, bool transportTrusted) const;
private: uint8_t digest_[32]; bool configured_;
};
}
