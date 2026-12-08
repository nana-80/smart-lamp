#include "preferences_store.h"
namespace euphoria {
bool PreferencesStore::read(uint8_t* out,size_t capacity,size_t& length) {
  Preferences prefs; if(!prefs.begin(name_,true)) return false;
  size_t n=prefs.getBytesLength("state-v1");
  if(n!=RECORD_SIZE || n>capacity) { prefs.end(); return false; }
  length=prefs.getBytes("state-v1",out,n); prefs.end(); return length==n;
}
bool PreferencesStore::write(const uint8_t* data,size_t length) {
  if(length!=RECORD_SIZE) return false; Preferences prefs; if(!prefs.begin(name_,false)) return false;
  size_t written=prefs.putBytes("state-v1",data,length); prefs.end(); return written==length;
}
}
