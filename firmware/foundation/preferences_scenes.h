#pragma once
#include "scenes.h"
namespace euphoria {
class PreferencesSceneStore final : public SceneStore {
public:
  explicit PreferencesSceneStore(const char* name="euphoria"):name_(name) {}
  SceneReadResult read(uint8_t* out,size_t capacity,size_t& length) override;
  bool write(const uint8_t* data,size_t length) override;
private: const char* name_;
};
}
