#include "preferences_scenes.h"
#include <Preferences.h>
namespace euphoria {
SceneReadResult PreferencesSceneStore::read(uint8_t* out,size_t capacity,size_t& length) {
  Preferences prefs; if(!prefs.begin(name_,false)) return SceneReadResult::Error;
  if(!prefs.isKey("scenes-v1")) { prefs.end(); return SceneReadResult::Missing; }
  size_t n=prefs.getBytesLength("scenes-v1"); if(n<9 || n>capacity) { prefs.end(); return SceneReadResult::Error; }
  length=prefs.getBytes("scenes-v1",out,n); prefs.end(); return length==n ? SceneReadResult::Ok : SceneReadResult::Error;
}
bool PreferencesSceneStore::write(const uint8_t* data,size_t length) { if(length<9 || length>SCENE_STORAGE_BYTES) return false; Preferences prefs; if(!prefs.begin(name_,false)) return false; size_t written=prefs.putBytes("scenes-v1",data,length); prefs.end(); return written==length; }
}
