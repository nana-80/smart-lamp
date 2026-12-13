#pragma once
#include <cstdint>
#include <map>
#include <string>

inline std::map<std::string,std::map<std::string,uint32_t>> flash;
inline std::string failedErase;
class Preferences {
public:
  bool begin(const char* name, bool) { section_=name; return true; }
  void end() {}
  bool clear() { if(section_==failedErase) return false; flash.erase(section_); return true; }
  uint32_t getUInt(const char* key, uint32_t fallback) const {
    auto section=flash.find(section_);
    if(section==flash.end()) return fallback;
    auto record=section->second.find(key);
    return record==section->second.end()?fallback:record->second;
  }
  bool getBool(const char* key, bool fallback) const { return getUInt(key,fallback)!=0; }
  size_t putUInt(const char* key, uint32_t value) { flash[section_][key]=value; return sizeof(value); }
  size_t putBool(const char* key, bool value) { flash[section_][key]=value; return 1; }
private:
  std::string section_;
};
