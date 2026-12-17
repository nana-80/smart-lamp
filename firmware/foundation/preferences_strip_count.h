#pragma once

#include "strip_config.h"
#include <Preferences.h>

namespace euphoria {
// Kept in the existing settings namespace so the established factory reset
// erases it while preserving the board identity according to existing policy.
class PreferencesStripCount final : public StripCountStore {
public:
  bool read(uint32_t& count) override {
    Preferences preferences;
    if (!preferences.begin("euph-settings", true)) return false;
    const uint32_t stored = preferences.getUInt("strip-count-v1", 0);
    preferences.end();
    if (!stored) return false;
    count = stored;
    return true;
  }
  bool write(uint32_t count) override {
    Preferences preferences;
    if (!preferences.begin("euph-settings", false)) return false;
    const bool ok = preferences.putUInt("strip-count-v1", count) == sizeof(uint32_t);
    preferences.end();
    return ok;
  }
};
}
