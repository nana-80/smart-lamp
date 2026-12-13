#pragma once
#include "lighting.h"
#include <stddef.h>
namespace euphoria {
constexpr size_t RECORD_SIZE=16;
bool encodeState(const State&, uint8_t out[RECORD_SIZE]);
bool decodeState(const uint8_t*, size_t, State&);
class StateStore {
public: virtual ~StateStore() {};
  virtual bool read(uint8_t* out, size_t capacity, size_t& length)=0;
  virtual bool write(const uint8_t* data, size_t length)=0;
};
class Persistence {
public:
  explicit Persistence(StateStore& store): store_(store), dirty_(false), changed_(0) {}
  bool load(LightingEngine& engine, uint32_t now, uint8_t powerOn=0);
  bool flush(const State& state);
  void changed(uint32_t now) { dirty_=true; changed_=now; }
  bool tick(const State& state,uint32_t now);
  bool dirty() const { return dirty_; }
private: StateStore& store_; bool dirty_; uint32_t changed_;
};
}
