#pragma once
#include <stddef.h>

namespace euphoria {
class DeviceIdentity;
// BLE service UUID e7f10001-7d8b-4f45-9b42-236837c40100.
// A service UUID is a discovery filter, never proof of device identity.
extern const char* const PROVISIONING_SERVICE_UUID;
// Validation helper for the retired proof-of-possession diagnostics.
bool validProvisioningSecret(const char* secret);

#if defined(EUPHORIA_ENABLE_BLE_PROVISIONING) && EUPHORIA_ENABLE_BLE_PROVISIONING
class SecureBleProvisioning {
public:
  // Called by the runtime only after BOOT opens the pairing window.
  bool begin(const char* serviceName, const char* deviceId, DeviceIdentity* identity = nullptr);
  void tick();
  bool finished() const;
  void stop();
};
#endif
}
