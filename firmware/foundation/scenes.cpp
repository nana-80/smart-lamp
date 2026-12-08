#include "scenes.h"
#include <string.h>
#include <memory>
#include <stdlib.h>
namespace euphoria {
static uint32_t hash(const uint8_t* p,size_t n) { uint32_t h=2166136261u; while(n--) { h^=*p++; h*=16777619u; } return h; }
static bool validText(const char* p) { return p && strnlen(p,65)>0 && strnlen(p,65)<65; }
static bool validScene(const Scene& s) { return validText(s.id) && validText(s.name) && validState(s.state); }
int SceneRepository::find(const char* id) const { if(!validText(id)) return -1; for(size_t i=0;i<count_;i++) if(strcmp(scenes_[i].id,id)==0) return int(i); return -1; }
bool SceneRepository::save() {
  std::unique_ptr<uint8_t,decltype(&free)> buffer(static_cast<uint8_t*>(calloc(SCENE_STORAGE_BYTES,1)),&free);
  if(!buffer) return false; uint8_t* data=buffer.get(); data[0]='E'; data[1]='S'; data[2]=1; data[3]=uint8_t(count_); data[4]=0;
  size_t pos=5;
  for(size_t i=0;i<count_;i++) {
    if(!validScene(scenes_[i])) return false;
    memcpy(data+pos,scenes_[i].id,strlen(scenes_[i].id)); pos+=65;
    memcpy(data+pos,scenes_[i].name,strlen(scenes_[i].name)); pos+=65;
    if(!encodeState(scenes_[i].state,data+pos)) return false; pos+=RECORD_SIZE;
  }
  uint32_t h=hash(data,pos); for(int i=0;i<4;i++) data[pos++]=uint8_t(h>>(8*i)); return store_.write(data,pos);
}
bool SceneRepository::load() {
  std::unique_ptr<uint8_t,decltype(&free)> buffer(static_cast<uint8_t*>(malloc(SCENE_STORAGE_BYTES)),&free);
  ready_=false; if(!buffer) return false; uint8_t* data=buffer.get(); size_t n=0;
  SceneReadResult result=store_.read(data,SCENE_STORAGE_BYTES,n);
  if(result==SceneReadResult::Missing) { count_=0; ready_=true; return true; }
  if(result!=SceneReadResult::Ok) return false;
  if(n<9 || data[0]!='E' || data[1]!='S' || data[2]!=1 || data[4]!=0 || data[3]>MAX_SCENES || n!=size_t(5+data[3]*SCENE_BYTES+4)) return false;
  uint32_t expected=0; for(int i=0;i<4;i++) expected|=uint32_t(data[n-4+i])<<(8*i); if(expected!=hash(data,n-4)) return false;
  // Validate every record before replacing existing state.
  size_t pos=5;
  for(size_t i=0;i<data[3];i++) {
    if(!memchr(data+pos,0,65) || !validText(reinterpret_cast<char*>(data+pos))) return false;
    for(size_t j=0;j<i;j++) if(strcmp(reinterpret_cast<char*>(data+5+j*SCENE_BYTES),reinterpret_cast<char*>(data+pos))==0) return false;
    pos+=65; if(!memchr(data+pos,0,65) || !validText(reinterpret_cast<char*>(data+pos))) return false; pos+=65;
    State state; if(!decodeState(data+pos,RECORD_SIZE,state)) return false; pos+=RECORD_SIZE;
  }
  pos=5; count_=data[3];
  for(size_t i=0;i<count_;i++) { memcpy(scenes_[i].id,data+pos,65); pos+=65; memcpy(scenes_[i].name,data+pos,65); pos+=65; decodeState(data+pos,RECORD_SIZE,scenes_[i].state); pos+=RECORD_SIZE; }
  ready_=true; return true;
}
const Scene* SceneRepository::getById(const char* id) const { int i=find(id); return ready_ && i>=0 ? &scenes_[i] : nullptr; }
bool SceneRepository::create(const Scene& scene) { if(!ready_ || !validScene(scene) || find(scene.id)>=0 || count_==MAX_SCENES) return false; scenes_[count_++]=scene; if(save()) return true; --count_; return false; }
bool SceneRepository::update(const Scene& scene) { int i=find(scene.id); if(!ready_ || i<0 || !validScene(scene)) return false; Scene old=scenes_[i]; scenes_[i]=scene; if(save()) return true; scenes_[i]=old; return false; }
bool SceneRepository::remove(const char* id) { int index=find(id); if(!ready_ || index<0) return false; Scene old=scenes_[index]; for(size_t i=index;i+1<count_;i++) scenes_[i]=scenes_[i+1]; --count_; if(save()) return true; for(size_t i=count_;i>size_t(index);i--) scenes_[i]=scenes_[i-1]; scenes_[index]=old; ++count_; return false; }
bool SceneRepository::apply(const char* id,Controller& controller,uint32_t now) const { int i=find(id); return ready_ && i>=0 && controller.applyScene(scenes_[i].state,now); }
}
