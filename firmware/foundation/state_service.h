#pragma once
#include "controller.h"
#include <stdint.h>
namespace euphoria {
enum CommandFields : uint8_t { SetPower=1, SetBrightness=2, SetColor=4, SetEffect=8 };
struct StateCommand {
  char id[37]; uint8_t fields; bool power; int brightness; Rgb color; Effect effect; int periodMs; bool sceneTransition;
  char expectedBoot[65];
  uint32_t expectedRevision;
};
struct StateSnapshot { State state; uint32_t revision; };
enum class CommandResult : uint8_t { Applied, Duplicate, Conflict, Invalid, RevisionExhausted, StaleState };
// Not a network endpoint. Caller must authenticate and serialise access before invoking.
bool validCommandId(const char* id);
class StateService {
public:
  explicit StateService(Controller& controller):controller_(controller),revision_(0),next_(0),count_(0) {}
  bool hasCommandId(const char* id) const;
  StateSnapshot snapshot() const { return {controller_.state(),revision_}; }
  CommandResult apply(const StateCommand& command,uint32_t now,StateSnapshot& response,const char* bootId=nullptr);
  bool applySchedule(bool on,bool warm,uint32_t now,uint32_t duration,StateSnapshot& response);
private:
  struct Entry { StateCommand command; StateSnapshot response; };
  Controller& controller_; uint32_t revision_; Entry history_[8]; size_t next_,count_;
};
}
