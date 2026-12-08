#pragma once
#include <stddef.h>

namespace euphoria {
class DeviceIdentity;
// BLE service UUID e7f10001-7d8b-4f45-9b42-236837c40100.
// A service UUID is a discovery filter, never proof of device identity.
extern const char* const PROVISIONING_SERVICE_UUID;
// The caller must supply a unique, randomly generated 256-bit secret for each
// device through an authenticated out-of-band channel. Format alone does not
// establish entropy or ownership. This adapter does not enroll certificates.
// The service name and secret must remain valid until stop() completes.
bool validProvisioningSecret(const char* secret);

#if defined(EUPHORIA_ENABLE_BLE_PROVISIONING) && EUPHORIA_ENABLE_BLE_PROVISIONING
class SecureBleProvisioning {
public:
  bool begin(const char* serviceName, const char* secret, DeviceIdentity* identity = nullptr);
  void tick();
  void stop();
private:
  bool initialised_ = false;
};
#endif
}
