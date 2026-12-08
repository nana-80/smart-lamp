#pragma once
#include "scenes.h"
#include "state_service.h"
#include <stddef.h>
namespace euphoria {
struct SceneApiResult { int status; size_t length; bool stateChanged; StateSnapshot snapshot; };
// Call only after authenticating a TLS request. Single server-task access required.
class SceneApi {
public:
  SceneApi(SceneRepository& scenes,StateService& state):scenes_(scenes),state_(state),next_(0),count_(0) {}
  SceneApiResult execute(const char* method,const char* path,const char* commandId,const char* body,size_t bodyLength,uint32_t now,const char* bootId,char* out,size_t capacity);
  bool hasCommandId(const char* id) const;
private:
  struct Entry { char id[37]; uint8_t fingerprint[32]; int status; size_t length; char body[1024]; StateSnapshot snapshot; };
  SceneRepository& scenes_; StateService& state_; Entry cache_[8]; size_t next_,count_;
};
}
