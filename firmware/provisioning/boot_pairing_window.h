#pragma once
#include <stdint.h>

namespace euphoria {
// Button/window sequencing only. A window is NOT device authentication.
// Feed raw active-low GPIO0 state only after the board wiring is verified.
class BootPairingWindow {
public:
  enum class Event : uint8_t { None, Opened, Expired, FactoryReset };
  static constexpr uint32_t debounceMs = 50;
  static constexpr uint32_t holdMs = 3000;
  static constexpr uint32_t resetHoldMs = 10000;
  static constexpr uint32_t windowMs = 120000;

  // An already-held button at startup cannot arm pairing.
  explicit BootPairingWindow(uint32_t now, bool rawPressed)
    : lastRaw_(rawPressed), stablePressed_(rawPressed), rawChanged_(now),
      pressStart_(now), openedAt_(0), armed_(false), resetArmed_(false), active_(false) {}

  Event update(uint32_t now, bool rawPressed, bool owned, bool secureReady) {
    if (rawPressed != lastRaw_) {
      lastRaw_ = rawPressed;
      rawChanged_ = now;
      // Any interruption restarts the continuous-hold timer, even if it bounces.
      if (rawPressed) pressStart_ = now;
    }
    if (uint32_t(now - rawChanged_) >= debounceMs) {
      if (stablePressed_ != lastRaw_) {
        stablePressed_ = lastRaw_;
        if (!stablePressed_) { armed_ = true; resetArmed_ = true; }
        else pressStart_ = now;
      } else if (!stablePressed_) {
        armed_ = true;
        resetArmed_ = true;
      }
    }
    if (resetArmed_ && stablePressed_ && rawPressed && uint32_t(now - pressStart_) >= resetHoldMs) {
      armed_ = false; resetArmed_ = false; active_ = false;
      return Event::FactoryReset;
    }
    if (active_ && uint32_t(now - openedAt_) >= windowMs) {
      active_ = false;
      return Event::Expired;
    }
    if (!active_ && armed_ && stablePressed_ && rawPressed && uint32_t(now - pressStart_) >= holdMs) {
      armed_ = false;
      if (!owned && secureReady) { active_ = true; openedAt_ = now; return Event::Opened; }
    }
    return Event::None;
  }
  void close() { active_ = false; armed_ = false; }
  bool isOpen() const { return active_; }
private:
  bool lastRaw_, stablePressed_;
  uint32_t rawChanged_, pressStart_, openedAt_;
  bool armed_, resetArmed_, active_;
};
}
