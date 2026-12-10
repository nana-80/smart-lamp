#pragma once
#include <stddef.h>
#include <stdint.h>
#include "factory_identity.h"
#include "enrollment_channel.h"
#include "enrollment_handshake.h"

namespace euphoria {
// This session does not own the BLE transport or the pairing-window lifecycle.
// The transport must prevent multiple clients and close this object on disconnect,
// cancellation, successful enrollment or window expiry.
class SecureEnrollmentSession {
public:
  explicit SecureEnrollmentSession(FactoryIdentity& factory):factory_(factory) {}
  ~SecureEnrollmentSession() { close(); }
  bool begin(bool windowOpen, bool alreadyOwned, const char deviceId[12],
    const uint8_t phoneNonce[32], const uint8_t phonePublicKey[32], EnrollmentHello& hello);
  bool openFrame(bool windowOpen, const uint8_t* frame, size_t size,
    uint8_t* output, size_t capacity, size_t* written);
  bool sealFrame(bool windowOpen, const uint8_t* plain, size_t size,
    uint8_t* output, size_t capacity, size_t* written);
  void close();
private:
  FactoryIdentity& factory_;
  EnrollmentChannel channel_;
  bool active_=false;
};
}
