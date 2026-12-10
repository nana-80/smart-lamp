#pragma once
#include <stddef.h>
#include <stdint.h>
namespace euphoria {
// Authenticated v2 frames; instantiate only after signature verification.
class EnrollmentChannel {
public:
  EnrollmentChannel() = default;
  ~EnrollmentChannel() { close(); }
  EnrollmentChannel(const EnrollmentChannel&) = delete;
  EnrollmentChannel& operator=(const EnrollmentChannel&) = delete;
  bool begin(const uint8_t shared[32],const uint8_t* transcript,size_t length);
  bool open(const uint8_t* frame,size_t length,uint8_t* plain,size_t capacity,size_t* written);
  bool seal(const uint8_t* plain,size_t length,uint8_t* frame,size_t capacity,size_t* written);
  void close();
private:
  uint8_t rx_[32]={},tx_[32]={},hash_[32]={};
  uint64_t rxSequence_=0,txSequence_=0;
  bool ready_=false;
};
}
