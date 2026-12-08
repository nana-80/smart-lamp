#pragma once
#include "persistence.h"
#include <Preferences.h>
namespace euphoria {
class PreferencesStore final : public StateStore {
public:
  explicit PreferencesStore(const char* name="euphoria"): name_(name) {}
  bool read(uint8_t* out,size_t capacity,size_t& length) override;
  bool write(const uint8_t* data,size_t length) override;
private: const char* name_;
};
}
