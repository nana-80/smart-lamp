#pragma once

#include <stdint.h>

namespace euphoria {

// The hardware profile supplies a measured capacity. This helper deliberately
// does not select a limit or touch the LED driver on its own.
struct StripCountBounds {
  uint32_t min;
  uint32_t max;
};

inline bool validStripCount(uint32_t count, StripCountBounds bounds) {
  return bounds.min >= 1 && bounds.max >= bounds.min &&
    count >= bounds.min && count <= bounds.max;
}

class StripCountStore {
public:
  virtual ~StripCountStore() = default;
  virtual bool read(uint32_t& count) = 0;
  virtual bool write(uint32_t count) = 0;
};

// A successful commit is confirmed with a readback; no cached value is changed
// on validation, storage or readback failure. Applying it to hardware is a
// separate operation that must be acknowledged before onboarding completes.
class StripConfig {
public:
  StripConfig(StripCountStore& store, StripCountBounds bounds): store_(store), bounds_(bounds) {}
  bool load() {
    uint32_t stored;
    if (!store_.read(stored) || !validStripCount(stored, bounds_)) return false;
    count_ = stored;
    return true;
  }
  bool save(uint32_t count) {
    if (!validStripCount(count, bounds_) || !store_.write(count)) return false;
    uint32_t confirmed;
    if (!store_.read(confirmed) || confirmed != count) return false;
    count_ = confirmed;
    return true;
  }
  uint32_t count() const { return count_; }
private:
  StripCountStore& store_;
  StripCountBounds bounds_;
  uint32_t count_ = 0;
};
}
