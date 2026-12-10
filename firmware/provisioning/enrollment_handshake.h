#pragma once
#include <stddef.h>
#include <stdint.h>
#include "factory_identity.h"
#include "enrollment_channel.h"
namespace euphoria {
// Called once per BLE connection while the physical pairing window is open.
// Caller must discard the result and close the channel on disconnect or timeout.
struct EnrollmentHello {
  uint8_t nonce[32];
  uint8_t publicKey[32];
  uint8_t signature[72];
  size_t signatureLength;
};
bool createEnrollmentHello(FactoryIdentity& identity,const char deviceId[12],
  const uint8_t phoneNonce[32],const uint8_t phonePublicKey[32],
  EnrollmentHello& response,EnrollmentChannel& channel);
}
