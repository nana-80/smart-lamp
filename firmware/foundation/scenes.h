#pragma once
#include "controller.h"
#include <stddef.h>
namespace euphoria {
constexpr size_t MAX_SCENES=16;
constexpr size_t SCENE_BYTES=146;
constexpr size_t SCENE_STORAGE_BYTES=5+MAX_SCENES*SCENE_BYTES+4;
struct Scene { char id[65]; char name[65]; State state; };
enum class SceneReadResult : uint8_t { Ok, Missing, Error };
class SceneStore {
public: virtual ~SceneStore() {};
  virtual SceneReadResult read(uint8_t* out,size_t capacity,size_t& length)=0;
  virtual bool write(const uint8_t* data,size_t length)=0;
};
class SceneRepository {
public:
  explicit SceneRepository(SceneStore& store):store_(store),count_(0),ready_(false) {}
  bool load();
  size_t count() const { return ready_ ? count_ : 0; }
  const Scene* get(size_t index) const { return ready_ && index<count_ ? &scenes_[index] : nullptr; }
  const Scene* getById(const char* id) const;
  bool ready() const { return ready_; }
  bool create(const Scene& scene);
  bool update(const Scene& scene);
  bool remove(const char* id);
  bool apply(const char* id,Controller& controller,uint32_t now) const;
private:
  SceneStore& store_; Scene scenes_[MAX_SCENES]; size_t count_; bool ready_;
  int find(const char* id) const;
  bool save();
};
}
